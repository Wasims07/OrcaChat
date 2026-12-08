import { NextRequest, NextResponse } from "next/server";
import { getClientToken } from "@/lib/security";
import { RedisSlidingWindowRateLimiter } from "@/lib/redisRateLimiter";
import type { SportsMatch, SportsStatus } from "@/lib/sports";

// SportScore live-score API. Free tier: no key, ~10k req/day/IP, responses are
// edge-cached 60s. Server-side proxying means the per-IP quota is the app's IP,
// not each user's, and the 60s cache is shared across everyone.
const BASE = process.env.SPORTSCORE_BASE || "https://sportscore.com";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const limiter = new RedisSlidingWindowRateLimiter(40, 60_000, "sports");

type RawMatch = {
  home: string | null;
  away: string | null;
  home_logo: string | null;
  away_logo: string | null;
  home_score: string | null;
  away_score: string | null;
  status: string;
  status_text: string | null;
  time: string;
  competition: string | null;
  competition_logo: string | null;
  url: string;
};

// Short-lived local cache. The upstream API already edge-caches ~60s; adding
// one more 60s layer here stops concurrent users from duplicating the same
// fetch, while keeping scores fresh (unlike the 5-min shared chat cache).
const localCache = new Map<string, { at: number; value: unknown }>();
const LOCAL_TTL_MS = 60_000;

async function getCached<T>(key: string, make: () => Promise<T>): Promise<T> {
  const hit = localCache.get(key);
  if (hit && Date.now() - hit.at < LOCAL_TTL_MS) return hit.value as T;
  const value = await make();
  localCache.set(key, { at: Date.now(), value });
  return value;
}

// Keyword hints per sport. Queries like "season" or "today" are intentionally
// NOT enough on their own — a team slug still has to match below.
const SPORT_HINTS: Array<[string, RegExp]> = [
  ["football", /\b(premier league|la ?liga|champions league|serie a|bundesliga|ligue ?1|copa del rey|world cup|europa league|copa am(?:erica|érica)|football|soccer)\b/i],
  ["basketball", /\b(nba|wnba|euroleague|basketball|nbl)\b/i],
  ["cricket", /\b(cricket|ipl|ashes|big bash)\b/i],
  ["tennis", /\b(tennis|atp|wta|wimbledon|us open|australian open|roland garros)\b/i],
];

function detectSports(q: string): string[] {
  const hits: string[] = [];
  for (const [sport, re] of SPORT_HINTS) {
    if (re.test(q)) hits.push(sport);
  }
  return hits.length > 0 ? hits : ["football", "basketball"];
}

async function fetchMatches(sport: string): Promise<RawMatch[]> {
  return getCached(`sportscore:matches:${sport}`, async () => {
    const res = await fetch(
      `${BASE}/api/widget/matches/?sport=${sport}&limit=50`,
      { signal: AbortSignal.timeout(12000) }
    );
    if (!res.ok) return [];
    const data: { matches?: RawMatch[] } = await res.json();
    return Array.isArray(data?.matches) ? data.matches : [];
  });
}

const STATUS_RANK: Record<string, number> = { live: 2, upcoming: 1, finished: 0 };

// Normalize names: lowercase, strip accents, drop punctuation.
function norm(s: string): string {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Team-name words too generic to anchor a match on their own (e.g. "united" or
// "city" appears in hundreds of teams). They still count as evidence inside a
// longer name run ("manchester united") but never as sole proof a team matched.
const GENERIC_WORDS = new Set([
  "real", "united", "city", "fc", "club", "ac", "sc", "sa", "cf",
  "sports", "stars", "athletic", "olympic", "national", "federal",
  "de", "el", "la", "los", "las",
]);

// Abbreviated/reduced query tokens match full name words ("man" -> "manchester",
// "barca" -> "barcelona").
function tMatches(nameToken: string, qToken: string): boolean {
  return nameToken === qToken || nameToken.startsWith(qToken);
}

// Longest contiguous run of query tokens found, in order, inside a team name.
function longestRun(nameTokens: string[], qtokens: string[]): number {
  let best = 0;
  for (let start = 0; start < nameTokens.length; start++) {
    let k = 0;
    while (
      start + k < nameTokens.length &&
      k < qtokens.length &&
      tMatches(nameTokens[start + k], qtokens[k])
    ) {
      k++;
    }
    if (k > best) best = k;
    if (best >= qtokens.length) break;
  }
  return best;
}

function sideEvidence(qtokens: string[], name: string) {
  const nameTokens = name.split(" ").filter(Boolean);
  const run = longestRun(nameTokens, qtokens);

  let strong = run >= 2;
  let weight = 0;
  for (const t of qtokens) {
    if (t.length < 3) continue;
    const hit = name.includes(t) || nameTokens.some((n) => tMatches(n, t));
    if (!hit) continue;
    weight += t.length >= 4 ? 2 : 1;
    // A single distinctive word anchors a team ("barcelona", "lakers") — but a
    // generic club word alone ("united") is not proof.
    if (
      !strong &&
      t.length >= 4 &&
      !GENERIC_WORDS.has(t) &&
      nameTokens.some((n) => tMatches(n, t))
    ) {
      strong = true;
    }
  }
  return { strong, weight };
}

// "A vs B": both sides need a real anchor. Otherwise "united" shared by two
// distant clubs ("manchester united vs liverpool" -> "Adamas United SA vs
// Rajasthan United FC") would produce a misleading card.
function analyze(tokens: string[], m: RawMatch, isVsQuery: boolean) {
  const homeName = norm(m.home ?? "");
  const awayName = norm(m.away ?? "");
  const home = sideEvidence(tokens, homeName);
  const away = sideEvidence(tokens, awayName);
  const candidate = isVsQuery ? home.strong && away.strong : home.strong || away.strong;
  const weight = home.weight + away.weight;
  // A vs-query needs real weight on both sides; a single-team query needs one
  // distinctive anchor worth at least a couple of strong tokens.
  const passes = candidate && weight >= (isVsQuery ? 4 : 2);
  return { passes, weight };
}

const STOP_WORDS = new Set([
  "vs", "v", "versus", "today", "yesterday", "match", "game", "score",
  "live", "result", "results", "who", "won", "win", "what", "the", "and",
  "between", "latest", "scores", "fixture", "kickoff", "whats", "what's",
]);

export async function GET(req: NextRequest) {
  const rl = await limiter.check(getClientToken(req));
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } }
    );
  }

  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  if (!q) {
    return NextResponse.json({ error: "Missing query" }, { status: 400 });
  }

  const tokens = norm(q)
    .split(" ")
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));

  const isVsQuery = /\bvs\b|v\. ?s\./i.test(q);

  if (tokens.length === 0) {
    return NextResponse.json({ found: false });
  }

  try {
    const sports = detectSports(q);
    const groups = await Promise.all(
      sports.map(async (sport) => ({ sport, matches: await fetchMatches(sport) }))
    );

    let best: { sport: string; match: RawMatch; weight: number } | null = null;
    for (const { sport, matches } of groups) {
      for (const m of matches) {
        const { passes, weight } = analyze(tokens, m, isVsQuery);
        if (!passes) continue;
        // Prefer live > this week's > older, then raw token weight.
        const rank = weight * 10 + (STATUS_RANK[m.status] ?? 0);
        if (!best || rank > best.weight) {
          best = { sport, match: m, weight: rank };
        }
      }
    }

    if (!best) {
      return NextResponse.json({ found: false });
    }

    const { sport, match } = best;

    // Live matches carry the live minute in the detail endpoint.
    let liveMinute: string | null = null;
    if (match.status === "live") {
      const slug = match.url.split("/").filter(Boolean).pop() || "";
      if (slug) {
        try {
          const detail = await getCached(`sportscore:detail:${slug}`, async () => {
            const res = await fetch(
              `${BASE}/api/widget/match/?sport=${sport}&slug=${encodeURIComponent(slug)}`,
              { signal: AbortSignal.timeout(12000) }
            );
            return res.ok ? res.json() : null;
          }) as { match?: { live_minute?: string | null } } | null;
          liveMinute = detail?.match?.live_minute ?? null;
        } catch {
          // Non-fatal — the card renders fine without the minute.
        }
      }
    }

    const status: SportsStatus = match.status === "live" || match.status === "upcoming" ? match.status : "finished";
    const result: SportsMatch = {
      sport,
      home: match.home ?? "",
      away: match.away ?? "",
      homeLogo: match.home_logo,
      awayLogo: match.away_logo,
      homeScore: match.home_score,
      awayScore: match.away_score,
      status,
      statusText: match.status_text,
      liveMinute,
      time: match.time,
      competition: match.competition,
      competitionLogo: match.competition_logo,
      url: `${BASE}${match.url}`,
    };

    return NextResponse.json({ found: true, match: result });
  } catch (error) {
    console.error("❌ Sports lookup error:", error);
    return NextResponse.json({ error: "Failed to look up the match" }, { status: 502 });
  }
}
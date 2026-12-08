/**
 * Live news via the GDELT DOC 2.0 API.
 *
 * Chosen because it needs no key and no signup, covers ~100k outlets in 65+
 * languages, and — critically for a chat app — returns a PUBLISH DATE with
 * `sort=datedesc`. Every general search engine available to this app returns
 * undated snippets, which is why a "what happened today" answer could previously
 * be sourced from a five-year-old blog post with nothing to flag it.
 *
 * Three upstream behaviours drive most of the design here, all verified by
 * calling the live API rather than assumed:
 *
 *   1. It THROTTLES hard (roughly one request per 5s, and a burst gets a real
 *      HTTP 429). So: a TTL cache, a min-interval gate, and single-flight so
 *      concurrent callers share one request instead of racing to be 429'd.
 *   2. It reports some errors as HTTP 200 with a `text/html` body — e.g. a query
 *      that is too short returns 200 and the sentence "Your query was too short
 *      or too long." A client that only checks `res.ok` and then parses JSON
 *      throws here, and a client that swallows the parse error silently reports
 *      "no news found". Both are handled explicitly below.
 *   3. It returns HEADLINES ONLY — there is no summary or body field. So a news
 *      ref contributes a dated title, and the model is told not to invent
 *      detail beyond what the headline supports.
 */

import type { RefItem } from "@/lib/webSearch";
import {
  fetchBraveNews,
  fetchGoogleNews,
  fetchPublisherNews,
} from "@/lib/newsSources";
// Re-exported so server callers have one import for "is this a news question",
// while the browser imports the same function from newsIntent directly and never
// pulls this module (and its network/env access) into the client bundle.
export { looksLikeNewsQuery } from "@/lib/newsIntent";
import {
  defaultNewsWindow,
  filterByWindow,
  gdeltDateParams,
  parseTargetDate,
  type NewsWindow,
} from "@/lib/newsDate";

const GDELT_BASE =
  process.env.GDELT_DOC_BASE || "https://api.gdeltproject.org/api/v2/doc/doc";

/** How long a fetched set stays fresh. GDELT itself lags ~15 minutes. */
const CACHE_TTL_MS = 15 * 60 * 1000;
/**
 * How long a stale entry may still be served when GDELT is throttling us.
 * Yesterday's headlines beat no headlines and beat a model guessing.
 *
 * Generous because the upstream budget is genuinely tiny — measured, not
 * assumed: repeated calls minutes apart still returned HTTP 429.
 */
const STALE_TTL_MS = 6 * 60 * 60 * 1000;
/**
 * Minimum gap between two outbound GDELT calls.
 *
 * The docs imply ~5s. Measurement says otherwise: bursts were still being
 * 429'd after 45s of quiet. Erring long here costs one cache entry; asking too
 * eagerly burns the hourly budget and gets the whole feature switched off.
 */
const MIN_INTERVAL_MS = 15_000;
/** How long to stop asking after an explicit 429. */
const THROTTLE_BACKOFF_MS = 10 * 60 * 1000;
/** Headlines are short; more than this crowds out the prompt budget. */
const MAX_RECORDS = 12;
/** GDELT rejects queries outside a length band; stay well inside it. */
const MAX_QUERY_CHARS = 120;

// =========================================
// Intent helpers
// =========================================

/** A bare year means the user is asking about a specific past period. */
function isHistorical(query: string): boolean {
  return /\b(19|20)\d{2}\b/.test(query);
}

/** "latest"/"today" wants a tight window; background questions do not. */
function wantsTightWindow(query: string): boolean {
  return /\b(latest|breaking|today|tonight|just\s+now|right\s+now|this\s+(?:hour|morning))\b/i.test(
    query
  );
}

// =========================================
// Query construction
// =========================================

/**
 * GDELT query operators, which must never reach the upstream from user text.
 *
 * This is not only an injection concern: `sourcelang:`, `sourcecountry:` and
 * `format:` change what the endpoint returns, and an unbounded operator lets a
 * caller ask for a response shape the parser does not expect. The sanitiser
 * below drops every non-alphanumeric character, which removes all of them by
 * construction rather than by blocklist.
 */
const GDELT_OPERATOR_RE = /\b[a-z]+:/gi;

/** Strip chat phrasing, the same way the main search pipeline does. */
function baseTerms(query: string): string {
  let q = query.trim();
  const FILLER =
    /^(give me|tell me|show me|i want to know|i want to|i need to know|what'?s|what is|what are|can you|could you|please|any (?:news|update)s? (?:on|about)|latest (?:news|update)s? (?:on|about)|news about|updates? on|current (?:news|status|update)s? (?:on|about))\s+/i;
  for (let i = 0; i < 4; i++) {
    const next = q.replace(FILLER, "");
    if (next === q) break;
    q = next;
  }
  return q.replace(/\s+/g, " ").trim();
}

/**
 * The `timespan` URL parameter for this question, or null for the default
 * (GDELT searches its last 3 months).
 *
 * TIMESPAN is a URL PARAMETER, not a query operator — the official docs are
 * explicit that operators go inside `query` while this one goes on its own as
 * `&timespan=1d`. Sending `timespan:1d` inside the query makes GDELT search for
 * those literal words instead of narrowing the window, which silently returns
 * nothing useful. Getting this wrong is invisible: the call succeeds.
 *
 * Superseded by the absolute `startdatetime`/`enddatetime` bounds, which can
 * express a specific calendar day. Kept for the relative-only fallback path and
 * for callers that want GDELT's default window.
 */
export function gdeltTimespan(query: string): string | null {
  if (isHistorical(query)) return null;
  if (!wantsTightWindow(query)) return null;
  return "1d";
}

/**
 * Build a safe GDELT `query` value, or null when nothing usable remains.
 *
 * Returns null rather than a best-effort guess for short or symbol-only input,
 * because GDELT answers those with HTTP 200 + an HTML error sentence.
 */
export function buildGdeltQuery(
  query: string,
  { englishOnly = false }: { englishOnly?: boolean } = {}
): string | null {
  const cleaned = baseTerms(query)
    // Drop any operator a user typed, then keep only letters/digits/spaces so no
    // operator, quote, or parenthesis can survive.
    .replace(GDELT_OPERATOR_RE, " ")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_QUERY_CHARS)
    .trim();

  // GDELT's own error text is "too short or too long"; measured against it, a
  // handful of characters is the floor. Require at least two real terms so a
  // single ambiguous word cannot spend the quota.
  const words = cleaned
    .split(" ")
    .filter((w) => w.length > 1)
    // Boolean words would silently flip GDELT from AND to OR/NOT semantics.
    .filter((w) => !/^(or|and|not)$/i.test(w));
  if (words.length < 2 || cleaned.length < 6) return null;

  const operators: string[] = [];
  // Headlines come back in whatever language the outlet published in. An
  // English-language conversation is far better served by English headlines, and
  // this is applied inside the SAME request — never as a second call, because
  // the quota cannot afford a retry.
  if (englishOnly) operators.push("sourcelang:english");
  // No parentheses: GDELT rejects them with "Parentheses may only be used around
  // OR'd statements", and space-separated terms already AND together — which is
  // the semantics we want.
  return [...operators, ...words].join(" ").replace(/\s+/g, " ").trim();
}

// =========================================
// Dates
// =========================================

/**
 * GDELT stamps articles as `YYYYMMDDTHHMMSSZ`. Return an ISO string, or null if
 * the value is absent or unparseable — a ref with a bad date must not claim to
 * be fresh.
 */
export function parseGdeltDate(seendate: string | null | undefined): string | null {
  if (!seendate || typeof seendate !== "string") return null;
  const m = seendate.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z?$/);
  if (!m) return null;
  const year = +m[1];
  const month = +m[2];
  const day = +m[3];
  const hour = +m[4];
  const minute = +m[5];
  const second = +m[6];
  // Date.UTC silently rolls out-of-range parts into the next month/year — a
  // month of 13 becomes January, which would date a story to the future and
  // make stale coverage look breaking. Validate instead of trusting the shape.
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  const ms = Date.UTC(year, month - 1, day, hour, minute, second);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

// Rendering dates from a `publishedAt` belongs with the ref type in
// lib/webSearch, not here: this module's job is the GDELT wire format, and
// webSearch must not have to import news to draw a source's date.

// =========================================
// Cache + throttle
// =========================================

type CacheEntry = { at: number; refs: RefItem[] };
const cache = new Map<string, CacheEntry>();
/**
 * Single-flight maps. Two, not one, because the ladder resolves to a
 * FetchNewsResult (it reports which provider answered) while the GDELT step is
 * one provider inside that ladder and resolves to a plain list. Sharing one map
 * would mean casting, which is exactly how a chain ends up handing a caller the
 * wrong shape.
 */
const inflight = new Map<string, Promise<RefItem[]>>();
const chainInflight = new Map<string, Promise<FetchNewsResult>>();
let lastCallAt = 0;
/** Set when GDELT throttles us, so we stop knocking for a while. */
let throttledUntil = 0;

/** Test seam: drops cached articles and throttle state. */
export function resetNewsCache(): void {
  cache.clear();
  inflight.clear();
  chainInflight.clear();
  lastCallAt = 0;
  throttledUntil = 0;
}

function cacheGet(key: string): RefItem[] | null {
  const hit = cache.get(key);
  if (!hit) return null;
  const age = Date.now() - hit.at;
  if (age <= CACHE_TTL_MS) return hit.refs;
  if (age <= STALE_TTL_MS) return hit.refs; // stale-while-revalidate
  return null;
}

function cacheSet(key: string, refs: RefItem[]): void {
  cache.clear();
  cache.set(key, { at: Date.now(), refs });
}

/** Keep the cache from growing without bound on a long-lived server process. */
function trimCache(): void {
  if (cache.size <= 50) return;
  const cutoff = Date.now() - STALE_TTL_MS;
  for (const [key, entry] of cache) {
    if (entry.at < cutoff) cache.delete(key);
  }
  if (cache.size > 50) {
    const sorted = [...cache.entries()].sort((a, b) => b[1].at - a[1].at);
    for (const [key] of sorted.slice(50)) cache.delete(key);
  }
}

// =========================================
// Upstream
// =========================================

type GdeltArticle = {
  url?: unknown;
  title?: unknown;
  seendate?: unknown;
  domain?: unknown;
  language?: unknown;
};

function toRef(a: GdeltArticle): RefItem | null {
  if (typeof a?.url !== "string" || !/^https?:\/\//i.test(a.url)) return null;
  if (typeof a.title !== "string" || !a.title.trim()) return null;
  let domain = typeof a.domain === "string" && a.domain ? a.domain : "";
  if (!domain) {
    try {
      domain = new URL(a.url).hostname.replace(/^www\./, "");
    } catch {
      return null;
    }
  }
  const ref: RefItem = {
    title: a.title.trim().slice(0, 300),
    url: a.url,
    domain,
  };
  const publishedAt = parseGdeltDate(typeof a.seendate === "string" ? a.seendate : null);
  if (publishedAt) ref.publishedAt = publishedAt;
  // GDELT has no summary field. Saying so explicitly beats leaving `snippet`
  // undefined, where the model would be tempted to infer one from the title.
  ref.snippet = "Headline only — no article text available.";
  ref.isNews = true;
  if (typeof a.language === "string" && a.language) ref.publisherLanguage = a.language;
  return ref;
}

async function requestGdelt(
  query: string,
  window: NewsWindow,
  timeoutMs: number
): Promise<RefItem[]> {
  const params = new URLSearchParams({
    query,
    mode: "artlist",
    format: "json",
    maxrecords: String(MAX_RECORDS),
    sort: "datedesc",
  });
  // GDELT takes absolute bounds as startdatetime/enddatetime (YYYYMMDDHHMMSS),
  // so a named past day is honoured at the source rather than filtered after.
  const bounds = gdeltDateParams(window);
  if (bounds.startdatetime) params.set("startdatetime", bounds.startdatetime);
  if (bounds.enddatetime) params.set("enddatetime", bounds.enddatetime);

  const res = await fetch(`${GDELT_BASE}?${params}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(Math.max(500, timeoutMs)),
    // Never let a CDN hand us a stale index page.
    cache: "no-store",
  });

  // (2) Real throttle status. Not an error — it means "ask again later", which
  // the caller handles by serving cache or skipping. The budget is small enough
  // that backing off hard is cheaper than retrying into another 429.
  if (res.status === 429) {
    throttledUntil = Date.now() + THROTTLE_BACKOFF_MS;
    console.warn("⚠️ GDELT throttled (429); skipping news for the next 10 minutes");
    return [];
  }
  if (!res.ok) {
    console.warn(`⚠️ GDELT returned ${res.status}`);
    return [];
  }

  const contentType = res.headers.get("content-type") || "";
  const body = await res.text();
  if (!/json/i.test(contentType)) {
    // (2) The HTTP-200-with-prose failure. Log the sentence — it is the only
    // signal that distinguishes "query rejected" from "genuinely no articles",
    // and silently returning [] here is what made the old pipeline lie.
    console.warn(`⚠️ GDELT non-JSON response (${contentType}): ${body.slice(0, 160)}`);
    return [];
  }

  let parsed: { articles?: GdeltArticle[] };
  try {
    parsed = JSON.parse(body) as { articles?: GdeltArticle[] };
  } catch {
    console.warn(`⚠️ GDELT JSON parse failed: ${body.slice(0, 160)}`);
    return [];
  }

  if (!Array.isArray(parsed?.articles)) return [];
  return parsed.articles
    .map(toRef)
    .filter((r): r is RefItem => r !== null);
}

/**
 * Fetch dated headlines for a news-shaped question.
 *
 * Never throws and never blocks the reply: every failure path degrades to an
 * empty list, which leaves the existing web-search results (and then the model)
 * to handle the question.
 */
/**
 * Which provider actually answered. Surfaced so the logs say where a reply's
 * headlines came from, and so a test can assert the fallback order without
 * stubbing three different modules.
 */
export type NewsSourceName = "cache" | "brave" | "google-news" | "publisher" | "gdelt" | "none";

export type FetchNewsResult = { refs: RefItem[]; source: NewsSourceName };
/**
 * The GDELT step of the ladder — keyless, global, 65 languages, but measured at
 * over 8 seconds per call and 429-prone, so it runs last with its own throttle
 * and cache. It is also the only rung that can honour an ABSOLUTE date range at
 * the source, via `startdatetime`/`enddatetime`.
 */
export async function fetchGdeltNews(
  query: string,
  deadlineMs = 2500,
  englishOnly = false,
  opts: { window?: NewsWindow; timezone?: string } = {}
): Promise<RefItem[]> {
  const gdeltQuery = buildGdeltQuery(query, { englishOnly });
  if (!gdeltQuery) return [];
  const timezone = opts.timezone ?? "UTC";
  const window =
    opts.window ?? parseTargetDate(query, { timezone }) ?? defaultNewsWindow(timezone);

  // Concurrency: one upstream call per query no matter how many callers ask.
  const existing = inflight.get(gdeltQuery.toLowerCase());
  if (existing) return existing;

  // Throttle gate. We deliberately do NOT queue and wait: by the time a slot
  // frees, the reply deadline has passed, and a late answer is worth nothing.
  const sinceLast = Date.now() - lastCallAt;
  if (Date.now() < throttledUntil || sinceLast < MIN_INTERVAL_MS) {
    return [];
  }

  const request = (async () => {
    lastCallAt = Date.now();
    try {
      const refs = filterByWindow(
        await requestGdelt(gdeltQuery, window, deadlineMs),
        window,
        timezone
      );
      if (refs.length > 0) {
        console.log(`📰 GDELT news: ${refs.length} dated headlines`);
      }
      return refs;
    } catch (error) {
      console.warn("⚠️ GDELT news fetch failed", error);
      return [];
    } finally {
      inflight.delete(gdeltQuery.toLowerCase());
    }
  })();

  inflight.set(gdeltQuery.toLowerCase(), request);
  return request;
}

/**
 * Try each provider in order of trustworthiness and return the first non-empty
 * result.
 *
 * Ordering rationale:
 *   Brave News     the only supported KEYED provider. Documented REST API, real
 *                  article URLs, ISO publish dates, and server-side `freshness`
 *                  filtering. (Bing News used to sit here and no longer can —
 *                  Microsoft retired the Bing Search APIs on 11 Aug 2025. See
 *                  the removed-provider note in lib/newsSources.ts.)
 *   Google News    keyless and generous, but UNDOCUMENTED and returns redirect
 *                  URLs — a real risk that it breaks or starts blocking server
 *                  IPs without notice.
 *   Publisher RSS  keyless and genuinely unlimited with REAL urls across 10
 *                  outlets, but there is no search, so it only matches when the
 *                  topic is in a feed.
 *   GDELT          keyless and 65-language, but measured at >8s and 429-prone.
 *
 * A keyed provider that is configured but failing does NOT block the keyless
 * ones — every step is tried independently, so an expired card or a wrong key
 * degrades the answer rather than the feature.
 */
/** A provider that can answer a news question, or nothing if misconfigured. */
type NewsProvider = {
  name: NewsSourceName;
  /** Skip entirely when false (e.g. no API key configured). */
  available: () => boolean;
  fetch: (query: string, budgetMs: number, w: NewsWindow, timezone: string) => Promise<RefItem[]>;
};

function hasBraveKey(): boolean {
  return Boolean((process.env.BRAVE_API_KEY || "").trim());
}

/**
 * The default ladder. Built per call because each entry closes over the query.
 *
 * Four rungs, and the first is the only one that needs a key:
 *
 *   1. Brave News    keyed. Skipped entirely unless BRAVE_API_KEY is set, so a
 *                    deployment without one simply starts at rung 2.
 *   2. Google News   keyless, undocumented, redirect URLs.
 *   3. Publisher RSS keyless, real URLs, 10 outlets, no search.
 *   4. GDELT         keyless, 65 languages, slow and 429-prone.
 *
 * (Bing News was rung 2 until 9 Oct 2026 and is gone — see lib/newsSources.ts.)
 * Everything from rung 2 down is free and unlimited, which is what keeps the
 * news tier viable at scale.
 */
function buildDefaultProviders(englishOnly: boolean): NewsProvider[] {
  return [
    {
      name: "brave",
      available: hasBraveKey,
      fetch: (q, budget, w, tz) => fetchBraveNews(q, { window: w, timezone: tz, timeoutMs: budget }),
    },
    {
      name: "google-news",
      available: () => true,
      fetch: (q, budget, w, tz) => fetchGoogleNews(q, { window: w, timezone: tz, timeoutMs: budget }),
    },
    {
      name: "publisher",
      available: () => true,
      fetch: (q, budget, w, tz) => fetchPublisherNews(q, { window: w, timezone: tz, timeoutMs: budget }),
    },
    {
      name: "gdelt",
      available: () => true,
      fetch: (q, budget, w, tz) => fetchGdeltNews(q, budget, englishOnly, { window: w, timezone: tz }),
    },
  ];
}

export async function fetchNewsRefs(
  query: string,
  {
    deadlineMs = 2500,
    englishOnly = false,
    providers,
    timezone = "UTC",
    window: windowOverride,
    now,
  }: {
    deadlineMs?: number;
    englishOnly?: boolean;
    providers?: NewsProvider[];
    timezone?: string;
    window?: NewsWindow | null;
    now?: number;
  } = {}
): Promise<RefItem[]> {
  const { refs } = await fetchNewsRefsWithSource(query, {
    deadlineMs,
    englishOnly,
    providers,
    timezone,
    window: windowOverride,
    now,
  });
  return refs;
}

export async function fetchNewsRefsWithSource(
  query: string,
  {
    deadlineMs = 2500,
    englishOnly = false,
    providers,
    timezone = "UTC",
    window: windowOverride,
    now,
  }: {
    deadlineMs?: number;
    englishOnly?: boolean;
    providers?: NewsProvider[];
    timezone?: string;
    /** Skip date detection and use this window verbatim. */
    window?: NewsWindow | null;
    now?: number;
  } = {}
): Promise<FetchNewsResult> {
  const ladder = providers ?? buildDefaultProviders(englishOnly);
  /**
   * The window is decided ONCE, here, and handed to every rung.
   *
   * Two things fall out of that. First, a question naming a date ("news on 3
   * October") gets that day, while a bare news question gets TODAY rather than
   * the 7-day window this used to use — which is what surfaced four-day-old
   * stories for a "current news" search. Second, because it is one decision in
   * one module, the adapters cannot disagree with each other about what day is
   * being asked for.
   */
  const window: NewsWindow =
    windowOverride ??
    parseTargetDate(query, { timezone, now }) ??
    defaultNewsWindow(timezone, now);
  // The window is part of the cache key. "Latest news" and "news on 3 October"
  // are different questions, and today must not be served from yesterday's
  // entry either — so the day itself is in the key.
  const key = `${query.trim().toLowerCase().slice(0, 80) || "?"}|${window.from}|${window.to}`;
  const cached = cacheGet(key);
  if (cached) return { refs: cached, source: "cache" };

  const existing = chainInflight.get(key);
  if (existing) return existing;

  const started = Date.now();
  const request = (async (): Promise<FetchNewsResult> => {
    try {
      for (const provider of ladder) {
        let enabled = false;
        try {
          enabled = provider.available();
        } catch {
          enabled = false;
        }
        if (!enabled) continue;

        const remaining = deadlineMs - (Date.now() - started);
        if (remaining < 250) break; // no provider left can fit in what's left
        const budget = Math.max(300, Math.min(deadlineMs, remaining));

        let refs: RefItem[] = [];
        try {
          refs = await provider.fetch(query, budget, window, timezone);
        } catch (error) {
          console.warn(`⚠️ News provider "${provider.name}" failed`, error);
          refs = [];
        }
        // Belt and braces: adapters already filter, but a custom provider
        // injected by a caller must not be able to leak off-day articles into a
        // "today" answer either.
        refs = filterByWindow(refs, window, timezone);
        if (refs.length > 0) {
          cacheSet(key, refs);
          trimCache();
          return { refs, source: provider.name };
        }
      }
      return { refs: [], source: "none" };
    } finally {
      chainInflight.delete(key);
    }
  })();

  chainInflight.set(key, request);
  return request;
}

/** Test seam: how long until an outbound call is allowed. */
export function newsThrottleRemainingMs(now = Date.now()): number {
  if (now < throttledUntil) return throttledUntil - now;
  return Math.max(0, MIN_INTERVAL_MS - (now - lastCallAt));
}

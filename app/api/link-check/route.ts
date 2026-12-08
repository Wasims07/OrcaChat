import { NextRequest, NextResponse } from "next/server";
import { getClientIp, getClientToken } from "@/lib/security";
import { RedisSlidingWindowRateLimiter } from "@/lib/redisRateLimiter";
import {
  classifyThreatFox,
  classifyUrlhausHost,
  classifyUrlhausUrl,
  combineVerdict,
  normalizeUrl,
  readCache,
  writeCache,
  type SourceOutcome,
  type ThreatSignal,
} from "@/lib/linkSafety";

export const runtime = "nodejs";
export const maxDuration = 15;

// One abuse.ch Auth-Key covers both the ThreatFox community API and the URLhaus
// bulk API. Requests are per-user-initiated (a click on the shield), so the
// ceiling is generous, but it is bounded because this route is unauthenticated
// and every miss spends the operator's quota.
const limiter = new RedisSlidingWindowRateLimiter(30, 60_000, "linkcheck");

const THREATFOX_ENDPOINT = "https://threatfox-api.abuse.ch/api/v1/";
const URLHAUS_HOST_ENDPOINT = "https://urlhaus-api.abuse.ch/v1/host/";
const URLHAUS_URL_ENDPOINT = "https://urlhaus-api.abuse.ch/v1/url/";

const UPSTREAM_TIMEOUT_MS = 8000;

function authKey(): string | null {
  return process.env.THREATFOX_AUTH_KEY || null;
}

async function fetchJson(
  url: string,
  init: RequestInit,
  key: string,
  timeoutMs: number
): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: { ...(init.headers as Record<string, string>), "Auth-Key": key },
    });
    if (!res.ok) throw new Error(`upstream ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET(request: NextRequest) {
  const rl = await limiter.check(`${getClientToken(request)}:${getClientIp(request)}`);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many link checks. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } }
    );
  }

  const raw = request.nextUrl.searchParams.get("url");
  if (!raw) {
    return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });
  }

  const target = normalizeUrl(raw.startsWith("http") ? raw : `https://${raw}`);
  if (!target) {
    return NextResponse.json({ error: "Invalid url parameter" }, { status: 400 });
  }

  const cached = readCache(target);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true });
  }

  const key = authKey();
  if (!key) {
    return NextResponse.json(
      { error: "Link safety check is not configured" },
      { status: 503 }
    );
  }

  const host = new URL(target).hostname;

  const [threatFox, urlhausHost, urlhausUrl] = await Promise.allSettled([
    fetchJson(
      THREATFOX_ENDPOINT,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: "search_ioc", search_term: host }),
      },
      key,
      UPSTREAM_TIMEOUT_MS
    ),
    fetchJson(
      URLHAUS_HOST_ENDPOINT,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ host }).toString(),
      },
      key,
      UPSTREAM_TIMEOUT_MS
    ),
    fetchJson(
      URLHAUS_URL_ENDPOINT,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ url: target }).toString(),
      },
      key,
      UPSTREAM_TIMEOUT_MS
    ),
  ]);

  const outcomes: SourceOutcome[] = [
    toOutcome(threatFox, (body) => classifyThreatFox(body, target)),
    toOutcome(urlhausHost, classifyUrlhausHost),
    toOutcome(urlhausUrl, classifyUrlhausUrl),
  ];

  const verdict = combineVerdict(outcomes);

  // Never cache "unknown": it usually means abuse.ch was briefly unreachable or
  // the key was rejected, and that should clear up on the next attempt.
  if (verdict.verdict !== "unknown") {
    writeCache(target, verdict);
  }

  return NextResponse.json({ ...verdict, cached: false });
}

function toOutcome(
  settled: PromiseSettledResult<unknown>,
  classify: (body: unknown) => ThreatSignal[]
): SourceOutcome {
  if (settled.status === "rejected") {
    return { ok: false, reason: "upstream unavailable" };
  }
  return { ok: true, signals: classify(settled.value) };
}
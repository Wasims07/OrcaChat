import { NextRequest, NextResponse } from "next/server";
import { getClientToken } from "@/lib/security";
import { RedisSlidingWindowRateLimiter } from "@/lib/redisRateLimiter";
import {
  fetchNewsRefsWithSource,
  looksLikeNewsQuery,
  newsThrottleRemainingMs,
} from "@/lib/news";

/**
 * Warm the news cache for a question the user is ABOUT to ask.
 *
 * This exists because of a hard upstream constraint, not as an optimisation.
 * GDELT is a research endpoint: it is keyless and global, but measured response
 * times run past 8 seconds and its request budget is small enough that bursts
 * are still being 429'd after 30 seconds of quiet. The chat route has a 2.5s
 * search budget and must never block on it.
 *
 * So the two paths are deliberately asymmetric:
 *   - The CHAT request asks for news with a ~1.5s deadline. On a warm cache it
 *     gets dated headlines for free; on a cold one it silently proceeds without
 *     them and the reply is still correct (just uncited on recency).
 *   - This route is called on a debounce while the user is TYPING. By the time
 *     they press send the cache is normally already populated, so the slow call
 *     has happened outside the reply path entirely.
 *
 * The cache in lib/news is module-level and shared, so the work done here is
 * also used by every later question on the same topic.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const limiter = new RedisSlidingWindowRateLimiter(20, 60_000, "news");

export async function GET(request: NextRequest) {
  const rl = await limiter.check(getClientToken(request));
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, reason: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } }
    );
  }

  const q = (request.nextUrl.searchParams.get("q") || "").trim();
  if (!q || q.length > 200) {
    return NextResponse.json({ ok: false, reason: "bad_query" }, { status: 400 });
  }

  // Cheap gate so a prefetch cannot spend the quota on a question that was
  // never going to be treated as news. The client applies the same check.
  if (!looksLikeNewsQuery(q)) {
    return NextResponse.json({ ok: true, skipped: true, articles: [] });
  }

  // Generous deadline: this call is explicitly allowed to be slow, because it
  // runs while the user is still typing rather than while they are waiting.
  // The chain tries each provider in turn and stops at the first that answers.
  const { refs, source } = await fetchNewsRefsWithSource(q, { deadlineMs: 20_000 });

  return NextResponse.json(
    {
      ok: true,
      skipped: false,
      // Which provider answered, so a deployment can be checked at a glance.
      source,
      articles: refs.map((a) => ({
        title: a.title,
        url: a.url,
        domain: a.domain,
        publishedAt: a.publishedAt ?? null,
      })),
    },
    {
      headers: {
        "Cache-Control": "public, max-age=300",
        "X-News-Provider": source,
        // Lets the client skip a pointless refetch of a topic we know we have.
        "X-News-Throttled": newsThrottleRemainingMs() > 0 ? "1" : "0",
      },
    }
  );
}

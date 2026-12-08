// Is this question asking about events rather than facts?
//
// Deliberately a separate, dependency-free module. The detector needs to run in
// TWO places: on the server to decide whether to spend the GDELT quota, and in
// the browser to decide whether to prefetch while the user types. The fetching
// half of lib/news reads `process.env` and talks to the network, so importing it
// into a client component would drag all of that into the bundle.
//
// This mirrors the split already used for language detection, where `franc` is
// confined to the server-only module for exactly the same reason.

const NEWS_WORDS =
  /\b(news|newsflash|headlines?|breaking|bulletin|what'?s\s+happening|what\s+happened|latest\s+update|updates?\s+on|current\s+status|status\s+of|press\s+release|coverage\s+of|developments?\s+(?:in|on|with))\b/i;

/**
 * Recency words that imply news ONLY when they are not asking for software.
 * "latest news about X" is news; "latest version of X" is a docs question, and
 * spending the quota on it would be pure waste.
 */
const RECENCY_WORDS =
  /\b(latest|recent|recently|currently|current|today|tonight|this\s+(?:week|month|morning)|right\s+now|just\s+now)\b/i;

/** Suppressors: unmistakably evergreen / software questions. */
const NON_NEWS =
  /\b(version|v\d|release|releases|changelog|upgrade|install|installation|npm|pip|yarn|docs|documentation|api\s+key|sdk|error|exception|stack\s*trace|syntax|function|algorithm|recipe|lyrics|synopsis|plot\s+of|meaning\s+of|grammar)\b/i;

/**
 * True when the question is asking about events rather than facts.
 *
 * Deliberately conservative about the recency-only case: an unqualified
 * "latest ..." is treated as news unless it looks like a software question,
 * because the cost of a wasted fetch is one cache entry while the cost of
 * missing a news question is a confidently stale answer.
 */
export function looksLikeNewsQuery(query: string | null | undefined): boolean {
  const q = (query || "").trim();
  if (q.length < 4) return false;
  if (NEWS_WORDS.test(q)) return true;
  if (NON_NEWS.test(q)) return false;
  return RECENCY_WORDS.test(q);
}

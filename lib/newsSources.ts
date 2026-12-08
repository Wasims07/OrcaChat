/**
 * News providers, best-available-first.
 *
* WHY A CHAIN
 * Measured, not assumed. Each of these was called live while building this:
 *
 *   Brave News API   documented, supported, real ISO publish dates, real article
 *                    URLs, `freshness` filters down to the last 24h. Needs a key
 *                    — and the app ALREADY reads BRAVE_API_KEY for web search,
 *                    so this costs nothing extra to switch on. The only keyed
 *                    provider left: see the removed-provider note below for why
 *                    Bing News is no longer among them.
 *   Google News RSS  no key, no signup, 100+ dated headlines per query, and it
 *                    survived an 8-query burst with zero throttling. The catch is
 *                    that it is UNDOCUMENTED and hands back
 *                    news.google.com redirect URLs rather than article URLs.
 *   Publisher RSS    no key, genuinely unlimited, and gives REAL article URLs —
 *                    the one thing Google News cannot. No search though: you
 *                    fetch fixed feeds and filter locally. Widened from 3 to 10
 *                    feeds (BBC, NPR, Guardian, DW, Al Jazeera, CNA, SCMP,
 *                    France 24, Yahoo, Techmeme, Lobsters), all measured live.
 *   GDELT DOC 2.0    keyless and global, but measured at >8s per call and still
 *                    returning 429 after 30s of quiet. Kept only as a last
 *                    resort, because it is the only keyless source with a
 *                    65-language index.
 *
 * So: use a keyed provider when one exists, fall back to the keyless pair, and
 * treat GDELT as a bonus rather than a dependency.
 *
 * Every adapter returns the same `RefItem` shape, so nothing downstream — the
 * date rendering, the prompt rules, the citation numbering — knows or cares
 * which source produced a headline.
 */

import type { RefItem } from "@/lib/webSearch";
import {
  braveFreshness,
  filterByWindow,
  googleWhen,
  todayInTz,
  type NewsWindow,
} from "@/lib/newsDate";
export { looksLikeNewsQuery } from "@/lib/newsIntent";

const BRAVE_NEWS_URL = "https://api.search.brave.com/res/v1/news/search";

/** Google News RSS. Undocumented, keyless, and the most generous thing tested. */
const GOOGLE_NEWS_RSS = "https://news.google.com/rss/search";

/**
 * Publisher feeds, fetched only as a URL source — never as a search result.
 * These give real article URLs, which is the gap Google News leaves.
 *
 * WIDENED from 3 to 10 feeds, all re-measured live rather than assumed (see the
 * probe results recorded on each entry). The original three were UK + US only, so
 * a question about Asia, the Gulf, continental Europe or the Gulf states fell
 * through to GDELT — the rung that is slowest and 429-prone. Adding outlets from
 * those regions fixes the coverage gap without adding a single per-query cost,
 * which matters most at scale: this whole tier is free and unlimited.
 *
 * `topic` is a loose relevance gate, not a classifier. Each entry keeps only
 * headlines sharing a word with the user's query, which is what stops a
 * front-page feed from flooding the prompt with unrelated news.
 */
const PUBLISHER_FEEDS: { name: string; url: string; topic: RegExp }[] = [
  { name: "BBC", url: "https://feeds.bbci.co.uk/news/rss.xml", topic: /\b(bbc|brexit|uk|britain|england|london)\b/i },
  { name: "NPR", url: "https://feeds.npr.org/1001/rss.xml", topic: /\b(npr|us|u\.s\.|america|congress|white house)\b/i },
  { name: "The Guardian", url: "https://www.theguardian.com/world/rss", topic: /\b(guardian|world|global)\b/i },
  // Verified live 9 Oct 2026: HTTP 200, ~170KB, 25 items, pubDate on every item.
  { name: "DW", url: "https://rss.dw.com/rdf/rss-en-all", topic: /\b(germany|german|berlin|europe|european|eu\b|france|french)\b/i },
  // HTTP 200, ~29KB, 24 items, dated.
  { name: "Al Jazeera", url: "https://www.aljazeera.com/xml/rss/all.xml", topic: /\b(middle east|gulf|arab|israel|palestin|iran|qatar|saudi|egypt|lebanon|jordan)\b/i },
  // HTTP 200, ~17KB, 20 items, dated. English-language channel — the gap Baidu
  // would otherwise have filled, and it answers from here.
  { name: "CNA", url: "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml", topic: /\b(singapore|asia|asian|china|chinese|japan|korea|india|indonesia|vietnam|thailand|malaysia|australia)\b/i },
  // HTTP 200, ~83KB, 50 items, dated. Hong Kong outlet — China coverage that
  // GDELT's 65-language index only reaches indirectly.
  { name: "SCMP", url: "https://www.scmp.com/rss/91/feed", topic: /\b(hong kong|china|chinese|beijing|shanghai|shenzhen|taiwan)\b/i },
  // HTTP 200, ~129KB, 138 items, dated. French public broadcaster, English feed —
  // continental Europe beyond the BBC/Guardian overlap.
  { name: "France 24", url: "https://www.france24.com/en/rss", topic: /\b(france|french|paris|europe|european|africa|african)\b/i },
  // HTTP 200, ~259KB, 21 items, dated. General US wire aggregation.
  { name: "Yahoo News", url: "https://news.yahoo.com/rss/", topic: /\b(news|world|us|u\.s\.|america)\b/i },
  // HTTP 200, ~21KB, 15 items, dated. Aggregates tech headlines with links to
  // the primary sources, which is why it beats scraping a tech site directly.
  { name: "Techmeme", url: "https://www.techmeme.com/feed.xml", topic: /\b(tech|technology|ai|software|hardware|chip|semiconductor|startup|app|apple|google|microsoft|meta|openai|tesla|cyber|security)\b/i },
  // HTTP 200, ~17KB, 25 items, dated. Community-curated tech, high signal.
  { name: "Lobsters", url: "https://lobste.rs/rss", topic: /\b(tech|technology|programming|software|linux|rust|python|go\b|compiler|database|security|crypto)\b/i },
];

/**
 * Feeds measured and deliberately EXCLUDED, with the reason — so nobody spends
 * time re-adding them:
 *
 *   AP News (apnews.com/hub/ap-top-news/feed) — HTTP 403 to a server UA. AP
 *     blocks datacenter IPs on its feeds, so this would work from a laptop and
 *     fail silently in production, which is the worst possible combination.
 *   Hacker News (news.ycombinator.com/rss) — HTTP 419. Its own anti-scraping
 *     response; HN is widely mirrored through Lobsters and Techmeme anyway.
 */

/** Headlines are short; more than this crowds out the prompt budget. */
const MAX_ARTICLES = 12;

// =========================================
// Shared helpers
// =========================================

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function isoOrNull(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

function clip(value: unknown, max = 300): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t ? t.slice(0, max) : null;
}

function makeRef(opts: {
  title: string;
  url: string;
  publishedAt?: string | null;
  publisherName?: string | null;
  publisherUrl?: string | null;
}): RefItem | null {
  if (!/^https?:\/\//i.test(opts.url)) return null;
  const linkHost = hostOf(opts.url);
  if (!linkHost) return null;

  /**
   * Display identity vs. link target.
   *
   * Google News wraps every article in a `news.google.com/rss/articles/…`
   * redirect whose id is an opaque token — decoding it locally is impossible
   * (verified: no URL inside) and a plain GET returns a 582 KB JS interstitial
   * rather than redirecting, so the real article URL cannot be recovered
   * without Google's undocumented batchexecute RPC.
   *
   * The feed does, however, carry the publisher in `<source url="…">`. So the
   * LINK stays the Google redirect (it resolves correctly in a browser) while
   * the DISPLAY identity — domain, favicon, name — becomes the real news
   * outlet. That is what stops every source reading "news.google.com".
   */
  const publisherHost = opts.publisherUrl ? hostOf(opts.publisherUrl) : null;
  const displayHost = publisherHost || linkHost;

  const ref: RefItem = {
    title: opts.title.trim().slice(0, 300),
    url: opts.url,
    domain: displayHost,
    // Headline-only sources have nothing else to give; saying so stops the
    // model inventing a summary to fill the gap.
    snippet: "Headline only — no article text available.",
    isNews: true,
  };
  if (opts.publishedAt) ref.publishedAt = opts.publishedAt;
  if (opts.publisherName) ref.publisherName = opts.publisherName;
  if (publisherHost) {
    ref.publisherDomain = publisherHost;
    // True when the link is an aggregator redirect rather than the article.
    ref.isAggregatorLink = linkHost !== publisherHost;
  }
  return ref;
}

/**
 * Minimal RSS reader.
 *
 * Hand-rolled rather than pulled in as a dependency: the feed format here is a
 * flat list of <item> elements and regex-parsing XML is safe as long as we only
 * ever READ the text content of leaf tags — never the markup. Anything that
 * looks like markup inside a title is stripped.
 */
function stripCdata(s: string): string {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
}

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&"); // last, so &amp;lt; does not become <
}

/** Reads one leaf tag's text content. Returns "" when absent. */
function tagText(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"));
  if (!m) return "";
  const inner = stripCdata(m[1]);
  // Order matters, and getting it wrong is silent. Tags are stripped BEFORE
  // entities are decoded: a headline legitimately containing "<again>" arrives
  // as `&lt;again&gt;`, and decoding first would turn it into something that
  // looks like markup and get deleted as if it were.
  const textOnly = inner.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  return decodeEntities(textOnly).trim();
}

/** Every <item>…</item> block in an RSS 2.0 or Atom feed. */
function feedItems(xml: string): string[] {
  const items = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi);
  if (items && items.length > 0) return items;
  const entries = xml.match(/<entry(?:\s[^>]*)?>[\s\S]*?<\/entry>/gi);
  return entries ?? [];
}

/**
 * Atom puts the link in an attribute rather than in element text, and Google
 * News specifically uses <link href="…"/>.
 */
function linkOf(block: string): string {
  const text = tagText(block, "link");
  if (/^https?:\/\//i.test(text)) return text;
  const href = block.match(/<link[^>]*\shref=["']([^"']+)["']/i);
  if (href) return decodeEntities(href[1]).trim();
  const guid = tagText(block, "guid");
  return /^https?:\/\//i.test(guid) ? guid : "";
}

/**
 * Google News names the publisher twice: as the text of <source> and as its
 * `url` attribute (the outlet's own site, e.g. https://arstechnica.com). Only
 * the second one is useful — it is the real domain, which is what makes a source
 * read "Ars Technica" instead of "news.google.com".
 */
function sourceUrlOf(block: string): string {
  const href = block.match(/<source[^>]*\shref=["']([^"']+)["']/i) || block.match(/<source[^>]*\surl=["']([^"']+)["']/i);
  if (!href) return "";
  const decoded = decodeEntities(href[1]).trim();
  return /^https?:\/\//i.test(decoded) ? decoded : "";
}

function parseRssFeed(xml: string, limit: number): RefItem[] {
  const out: RefItem[] = [];
  for (const block of feedItems(xml)) {
    if (out.length >= limit) break;
    const title = tagText(block, "title");
    const url = linkOf(block);
    if (!title || !url) continue;
    const ref = makeRef({
      title,
      url,
      // pubDate is RFC-822 ("Fri, 02 Oct 2026 16:05:26 GMT"); Date.parse
      // handles it, and an unparseable one yields null rather than a fake date.
      publishedAt: isoOrNull(tagText(block, "pubDate") || tagText(block, "published") || tagText(block, "updated")),
      publisherName: tagText(block, "source") || null,
      publisherUrl: sourceUrlOf(block),
    });
    if (ref) out.push(ref);
  }
  return out;
}

// =========================================
// Query shaping
// =========================================

/** Strip chat phrasing; reuse the same intent terms as the GDELT path. */
function termsOf(query: string): string {
  return query
    .replace(/\s+/g, " ")
    .replace(
      /^(give me|tell me|show me|what'?s|what is|what are|can you|could you|please|any (?:news|update)s? (?:on|about)|latest (?:news|update)s? (?:on|about)|news about|updates? on|current (?:news|status|update)s? (?:on|about))\s+/i,
      ""
    )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

/**
 * Every adapter takes the resolved window rather than re-deriving recency from
 * the query text. Deriving it per-provider is how "latest news" ended up mapped
 * to a 7-day window in one place and 24 hours in another; deciding once, in one
 * module, is the only way they can agree.
 */
type NewsArgs = { window: NewsWindow; timezone: string; timeoutMs?: number };

function budgetOf(args: NewsArgs, fallback = 2500): number {
  return Math.max(400, args.timeoutMs ?? fallback);
}

// =========================================
// Provider 1: Brave News API (keyed, preferred)
// =========================================

type BraveNewsResult = {
  title?: unknown;
  url?: unknown;
  description?: unknown;
  age?: unknown;
  meta_url?: { host?: unknown };
};

export async function fetchBraveNews(query: string, args: NewsArgs): Promise<RefItem[]> {
  const key = (process.env.BRAVE_API_KEY || "").trim();
  if (!key) return [];
  const terms = termsOf(query);
  if (!terms) return [];

  // Brave supports a custom `YYYY-MM-DDtoYYYY-MM-DD` freshness range, so a named
  // past day is pushed down to the source instead of being filtered out locally.
  const params = new URLSearchParams({
    q: terms,
    count: String(MAX_ARTICLES),
    freshness: braveFreshness(args.window),
  });

  try {
    const res = await fetch(`${BRAVE_NEWS_URL}?${params}`, {
      headers: { "X-Subscription-Token": key, Accept: "application/json" },
      signal: AbortSignal.timeout(budgetOf(args)),
      cache: "no-store",
    });
    if (!res.ok) {
      console.warn(`⚠️ Brave News returned ${res.status}`);
      return [];
    }
    const data = (await res.json()) as { results?: BraveNewsResult[] };
    const out: RefItem[] = [];
    for (const r of data?.results ?? []) {
      if (out.length >= MAX_ARTICLES) break;
      const title = clip(r.title);
      const url = clip(r.url, 500);
      if (!title || !url) continue;
      const ref = makeRef({
        title,
        url,
        // Brave gives an ISO `age`, which is the whole reason this adapter is
        // first in the chain.
        publishedAt: isoOrNull(r.age),
      });
      if (ref) out.push(ref);
    }
    const kept = filterByWindow(out, args.window, args.timezone);
    if (kept.length) {
      console.log(`🦁 Brave News: ${kept.length}/${out.length} dated articles (${args.window.label})`);
    }
    return kept;
  } catch (error) {
    console.warn("⚠️ Brave News fetch failed", error);
    return [];
  }
}

// =========================================
// Provider 2 (removed): Bing News API
// =========================================
// DELETED 9 Oct 2026 — do not restore.
//
// Microsoft retired the Bing Search APIs on 11 Aug 2025: existing instances
// were decommissioned and new signup closed. `api.bing.microsoft.com/v7.0/
// news/search` no longer exists, so no `BING_SEARCH_API_KEY` can ever make this
// adapter fire — `hasBingKey()` in lib/news.ts would have been permanently
// false, leaving unreachable code behind a rung that looked configurable.
//
// The replacement, "Grounding with Bing Search", is NOT a swap: it has no
// public REST search endpoint, needs an Azure AI Foundry project connection in
// addition to a resource key, is callable only from inside Foundry Agent
// Service, and costs $14/1,000 transactions with no free tier. None of that
// fits a Next.js route handler.
//
// Brave News (provider 1) is the supported keyed path and already covers this
// rung: same ISO publish dates, documented REST API, 2,000 free queries/mo.
//
// This is distinct from `bingRssSearchKeyless` in lib/webSearch.ts, which hits
// the public www.bing.com/search RSS endpoint. That one is keyless, never
// decommissioned, and still works — it stays as the web-search safety net.

// =========================================
// Provider 3: Google News RSS (keyless)
// =========================================

export async function fetchGoogleNews(query: string, args: NewsArgs): Promise<RefItem[]> {
  const terms = termsOf(query);
  if (terms.length < 6) return [];

  // `when:` is part of Google News' QUERY syntax, not a URL parameter, and it
  // only understands RELATIVE windows — there is no absolute-date form. So for a
  // named past day we ask for the widest window and let the publish-date filter
  // do the narrowing.
  const when = googleWhen(args.window, todayInTz(args.timezone));
  const q = when ? `${terms} when:${when}` : terms;

  const params = new URLSearchParams({
    q,
    hl: "en-US",
    gl: "US",
    ceid: "US:en",
  });

  try {
    const res = await fetch(`${GOOGLE_NEWS_RSS}?${params}`, {
      headers: { Accept: "application/rss+xml, application/xml, text/xml" },
      signal: AbortSignal.timeout(budgetOf(args, 3000)),
      cache: "no-store",
    });
    if (!res.ok) {
      console.warn(`⚠️ Google News RSS returned ${res.status}`);
      return [];
    }
    const xml = await res.text();
    const all = parseRssFeed(xml, MAX_ARTICLES * 3);
    // This is the fix for "current news showed me 4-day-old stories": `when:1d`
    // is a rolling 24 hours, so even that can include yesterday evening. The
    // calendar-day filter below is what makes it actually today.
    const kept = filterByWindow(all, args.window, args.timezone).slice(0, MAX_ARTICLES);
    if (kept.length) {
      console.log(
        `📰 Google News RSS: ${kept.length}/${all.length} on ${args.window.label}`
      );
    }
    return kept;
  } catch (error) {
    console.warn("⚠️ Google News RSS fetch failed", error);
    return [];
  }
}

// =========================================
// Provider 4: publisher RSS (keyless, real URLs)
// =========================================

/**
 * Fetch the configured publisher feeds in parallel and keep whatever matches the
 * topic AND the requested day. There is no search here by design — this exists
 * purely to supply real article URLs and a second independent source when the
 * Google redirect URLs are not good enough.
 */
export async function fetchPublisherNews(
  query: string,
  args: NewsArgs
): Promise<RefItem[]> {
  // Content words only — NOT "words longer than 3 characters".
  //
  // The old rule `.filter((w) => w.length > 3)` looked like a stopword filter
  // but silently deleted every SHORT BUT MEANINGFUL term: "AI", "EU", "US",
  // "UN", "oil", "gas", "war", "3D". "latest news about AI" reduced to zero
  // terms, and the `terms.length ? filter : refs` branch below then returned
  // every feed's ENTIRE front page — so an AI question surfaced the Nobel peace
  // prize and a party leadership story. An explicit list is the only version of
  // this that doesn't throw away the terms a news query most often turns on.
  const NOISE = new Set([
    "about", "after", "again", "against", "along", "already", "also", "among",
    "and", "any", "are", "because", "been", "before", "being", "between",
    "both", "but", "can", "could", "did", "does", "doing", "done", "down",
    "during", "each", "even", "ever", "every", "from", "further", "had",
    "has", "have", "having", "here", "how", "into", "its", "itself", "just",
    "like", "make", "many", "more", "most", "much", "must", "news", "not",
    "now", "off", "once", "only", "onto", "other", "over", "own", "same",
    "should", "since", "some", "such", "than", "that", "the", "their",
    "them", "then", "there", "these", "they", "this", "those", "through",
    "under", "until", "very", "was", "were", "what", "when", "where",
    "which", "while", "who", "whom", "why", "will", "with", "would", "you",
    "your", "today", "yesterday", "latest", "update", "updates", "please",
    "tell", "give", "show", "want", "need", "current", "recent",
  ]);
  const terms = termsOf(query)
    .toLowerCase()
    .split(" ")
    .map((w) => w.replace(/[^a-z0-9]/g, ""))
    .filter((w) => w.length > 1 && !NOISE.has(w));

  // Gate the whole feed by its `topic` regex BEFORE fetching it. `feed.topic`
  // used to be declared on every entry and never read, which was harmless with
  // three same-scope feeds and is not with twelve: without this gate, Techmeme's
  // 15 tech headlines would fill the entire publisher budget for a question about
  // French elections, and the news actually about them would never be fetched.
  // A feed that cannot possibly match the query is not worth a request.
  const scoped = PUBLISHER_FEEDS.filter((f) => !terms.length || f.topic.test(query));
  const candidates = scoped.length > 0 ? scoped : PUBLISHER_FEEDS;

  const settled = await Promise.all(
    candidates.map(async (feed) => {
      try {
        const res = await fetch(feed.url, {
          headers: { Accept: "application/rss+xml, application/xml, text/xml" },
          signal: AbortSignal.timeout(budgetOf(args)),
          cache: "no-store",
        });
        if (!res.ok) return [] as RefItem[];
        const refs = parseRssFeed(await res.text(), 20);
        // Match on TITLE ONLY, and on whole words.
        //
        // Two bugs met here. Publisher refs carry a fixed placeholder snippet —
        // "Headline only — no article text available." — and "available" contains
        // "ai", so a substring match on `title + snippet` made the term "ai"
        // match EVERY article from EVERY feed. That is why an AI question
        // returned the Nobel peace prize. And plain `includes` let "ai" match
        // "said", "main", "campaign", "domain".
        //
        // A headline feed has no body text to search, so the title IS the text.
        const onTopic = terms.length
          ? refs.filter((r) => {
              const title = r.title.toLowerCase();
              return terms.some((t) =>
                new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(title)
              );
            })
          : refs;
        const onDay = filterByWindow(onTopic, args.window, args.timezone);
        return onDay.slice(0, 4);
      } catch {
        return [] as RefItem[];
      }
    })
  );

  // Round-robin the winners rather than concatenating them. Concatenating lets
  // whichever feed answered first take the whole budget, so a fast publisher
  // would crowd out a slower but more relevant one; taking one article from each
  // in turn keeps the result set spread across outlets and therefore across
  // viewpoints, which is what makes the "several outlets agree" corroboration
  // rule in the prompt meaningful.
  const queues = settled.filter((refs) => refs.length > 0);
  const out: RefItem[] = [];
  for (let i = 0; out.length < 8; i++) {
    let added = false;
    for (const q of queues) {
      if (i < q.length && out.length < 8) {
        out.push(q[i]);
        added = true;
      }
    }
    if (!added) break;
  }
  return out;
}

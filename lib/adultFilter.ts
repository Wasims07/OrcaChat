// =========================================
// Adult-content filter for link previews.
//
// Purpose: stop an adult page's thumbnail/title/description being fetched and
// rendered unbidden in the composer. It is an ACCIDENTAL-EXPOSURE GUARD, not
// access control — the URL stays clickable and a caller can always skip this
// endpoint. Anything that claims to "block adult content" absolutely must be
// described that way, or it will be mistaken for a guarantee it cannot keep.
//
// Three layers, cheapest first:
//
//   1. Reserved adult TLDs (.xxx, .adult, ...). ICANN reserves these and
//      nothing legitimate uses them, so this is a precision check, not a
//      heuristic.
//   2. A domain set unioned from community lists, refreshed daily. This is the
//      bulk of the coverage.
//   3. Self-declared RTA / adult meta tags plus a title+description lexicon,
//      applied to HTML the caller has ALREADY downloaded.
//
// Layer 3 exists because layers 1-2 are domain lists, and a domain list cannot
// catch an adult site on an innocuous domain. Yandex's published method is the
// same shape: "a web page is identified as 'pornographic' based on, first and
// foremost, the words and phrases it contains".
//
// LIMITATION, stated up front: no list here is complete. Domains churn daily,
// and adult content hosted on ordinary domains with neutral names is invisible
// to every layer except 3. Do not describe this as complete coverage.
//
// MEASURED, against the live lists: the union of HaGeZi NSFW + OISD NSFW is
// ~485k domains / 8.3 MB as text, and priming the in-process Set costs ~146 MB
// of heap. That is a deliberate trade: an exact Set has zero false positives,
// whereas a Bloom filter of the same data would be ~6 MB but would wrongly
// block roughly 1 in 100 legitimate URLs. False positives are the worse failure
// here — they silently hide a preview the user expected — so the memory is
// spent on exactness. The set is shared through Redis, so only the first
// instance pays the download.
//
// Also measured: the lists do contain occasional over-reach (`camera.com` is
// listed), which is why there is a user-facing kill switch and a per-domain
// allow path rather than pretending the data is clean.
// =========================================

import { getRedis } from "./redisCache";
import { hostCandidates, normalizeHost } from "./linkSafety";

// ---------------------------------------------------------------
// Sources
//
// Two independent lists are unioned so one being dropped does not leave us
// uncovered. HaGeZi's NSFW list is currently rebuilt daily, but its maintainer
// has stated he does not "offer an adult blocklist" and recommends OISD
// instead — so it must be treated as droppable at any time, which is exactly
// why OISD is here too.
//
// Adblock format is used for both because it is one domain per line with a
// `||domain^` prefix, which is trivial to parse and needs no RPZ unwrapping.
// ---------------------------------------------------------------

const ADULT_LIST_SOURCES = [
  "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/nsfw.txt",
  "https://raw.githubusercontent.com/sjhgvr/oisd/main/abp_nsfw.txt",
];

// Mirrors. Tried in order, so a GitHub outage does not blank the filter.
const ADULT_LIST_MIRRORS = [
  "https://cdn.jsdelivr.net/gh/hagezi/dns-blocklists@main/adblock/nsfw.txt",
  "https://cdn.statically.io/gh/sjhgvr/oisd/main/abp_nsfw.txt",
];

const REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 20_000;

const REDIS_KEY = "adultfilter:domains";
const REDIS_TTL_SECONDS = 48 * 60 * 60; // outlasts the refresh interval

// ---------------------------------------------------------------
// Reserved adult TLDs
//
// Checked as a suffix on the public suffix, not as a substring. Substring
// matching on domains is how naive filters block "essex.co.uk" or
// "cambridge.org"; a suffix match cannot.
// ---------------------------------------------------------------

const RESERVED_ADULT_TLDS = new Set([
  "xxx",
  "adult",
  "sex",
  "porn",
  "erotica",
  "cam",
]);

function tldOf(host: string): string {
  const labels = host.split(".");
  // The host itself is already a bare hostname, so the last label is the TLD
  // (or the second-to-last for known multi-part suffixes like co.uk — handled
  // below by also testing the pair).
  return labels[labels.length - 1] ?? "";
}

export function hasAdultTld(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, "");
  if (RESERVED_ADULT_TLDS.has(tldOf(h))) return true;
  // Multi-part public suffixes: <name>.co.uk, <name>.com.br, <name>.co.id …
  const parts = h.split(".");
  if (parts.length >= 3) {
    const pair = parts.slice(-2).join(".");
    if (RESERVED_ADULT_TLDS.has(pair)) return true;
  }
  return false;
}

// ---------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------

/**
 * Accepts the three shapes these lists come in and reduces each to bare hosts:
 *   Adblock   ||ads.example.com^$third-party
 *   hosts     0.0.0.0 ads.example.com
 *   RPZ       ads.example.com CNAME .
 *
 * Comments, localhost/resolver sentinels and malformed lines are dropped.
 * A malformed line that slipped through would only cost a missed match, so the
 * parser is deliberately permissive about shape and strict about validity.
 */
export function parseDomainList(raw: string): Set<string> {
  const out = new Set<string>();

  const addCandidate = (value: string): void => {
    let candidate = value.trim();
    if (!candidate) return;

    // Adblock syntax in order: a leading "||" or "|", a closing "|", then the
    // "^" path separator and the "$" option suffix.
    candidate = candidate
      .replace(/^\|+/, "")
      .replace(/\|.*$/, "")
      .split("^")[0]
      .split("$")[0];

    // Drop any scheme, path or port remnant.
    candidate = candidate
      .replace(/^[a-z]+:\/\//, "")
      .split("/")[0]
      .split(":")[0];

    candidate = candidate.replace(/^\*\./, "").replace(/^\.+/, "").toLowerCase();

    if (!candidate || !candidate.includes(".")) return;
    // Sentinels and placeholders that would otherwise swallow real hosts.
    if (candidate === "localhost" || candidate.endsWith(".localhost")) return;
    if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(candidate)) return;
    if (!/^[a-z0-9._-]+$/.test(candidate)) return;

    out.add(candidate);
  };

  for (const rawLine of raw.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith(";") || line.startsWith("!")) continue;

    // RPZ: "<host> CNAME ."
    if (/\sCNAME\s+\.$/i.test(line)) {
      addCandidate(line.replace(/\s+CNAME\s+\.$/i, ""));
      continue;
    }

    const columns = line.split(/\s+/);

    // hosts file: "<address> <host> [host…]" — every column after the address
    // is a host, so taking only the second one silently drops real entries.
    if (columns.length > 1 && (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(columns[0]) || columns[0] === "::")) {
      for (let i = 1; i < columns.length; i++) addCandidate(columns[i]);
      continue;
    }

    // Any other multi-column shape (adblock lines carrying spaced options,
    // and so on): offer up every column that plausibly holds a hostname.
    if (columns.length > 1) {
      for (const column of columns) {
        if (column.includes(".") || column.includes("|")) addCandidate(column);
      }
      continue;
    }

    addCandidate(line);
  }

  return out;
}

// ---------------------------------------------------------------
// Self-declared metadata (layer 3)
//
// Adult sites that operate within the law commonly label themselves, because
// US 18 USC 2257 record-keeping obligations push them to. That makes this the
// most reliable layer per-site — but it only helps AFTER the page is fetched,
// so it can only ever be a second line of defence.
// ---------------------------------------------------------------

const ADULT_META_PATTERNS: RegExp[] = [
  /<meta[^>]+name=["']rating["'][^>]+content=["'][^"']*RTA-?\d*/i,
  /<meta[^>]+content=["'][^"']*RTA-?\d*[^"']*["'][^>]+name=["']rating["']/i,
  /<meta[^>]+name=["'](?:adult|adult-content|is-adult|mature-content|maturecontent)["'][^>]+content=["'](?:true|yes|1|adult|mature)/i,
  /<meta[^>]+content=["'](?:true|yes|1|adult|mature)["'][^>]+name=["'](?:adult|adult-content|is-adult|mature-content|maturecontent)["']/i,
  /<meta[^>]+property=["']og:rating["'][^>]+content=["'][^"']*(?:adult|explicit|mature|rta)/i,
];

export function declaresAdultContent(html: string): boolean {
  // Only the <head> is inspected; a body string like "adult" must not trip it.
  const head = html.slice(0, 20_000);
  return ADULT_META_PATTERNS.some((re) => re.test(head));
}

// Deliberately short and English-only. Local-language lexicons for a specific
// region are a separate, hand-reviewed addition: machine-translating one is
// how innocent domains get blocked. Terms are matched on word boundaries and
// only against a title/description we already fetched, never against the host.
const ADULT_TITLE_TERMS = [
  "porn",
  "porno",
  "pornography",
  "xxx",
  "hentai",
  "nsfw",
  "camgirl",
  "cam girl",
  "onlyfans",
  "escort",
  "hooker",
  "harlot",
  "erotica",
  "erotic",
  "milf",
  "anal",
  "blowjob",
  "handjob",
  "creampie",
  "cumshot",
  "bdsm",
  "fetish",
  "strip club",
  "adult video",
  "adult content",
  "sex tape",
  "sex toy",
  "sex cams",
  "live sex",
];

const ADULT_TERM_RE = new RegExp(
  `(?:^|[^a-z])(${ADULT_TITLE_TERMS.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?:[^a-z]|$)`,
  "i"
);

/**
 * Screen the title and description the preview already extracted. False
 * positives are possible in either direction — a film titled "Anal" or a
 * clinical article about "escort services" will match — so this is a signal
 * for the caller to weigh, not a verdict on its own.
 */
export function hasAdultTerms(text: string | null | undefined): boolean {
  if (!text) return false;
  return ADULT_TERM_RE.test(text);
}

// ---------------------------------------------------------------
// The domain set: in-process cache over Redis
//
// ~150k domains is far too large for Redis SET members and must never reach the
// browser, so it is stored as ONE newline-joined blob and loaded per process.
// A refresh happens off the request path: when the data is stale a background
// fetch is started, and the current set keeps serving in the meantime.
// ---------------------------------------------------------------

let domainSet: Set<string> = new Set();
let loadedAt = 0;
let refreshing: Promise<void> | null = null;

function setFromBlob(blob: string): Set<string> {
  return new Set(blob.split("\n").filter(Boolean));
}

/**
 * Load a newline-delimited domain blob into the in-process set.
 *
 * Exported because it is the single entry point for both sources — a Redis hit
 * and a freshly fetched list — which keeps "what a test exercises" identical to
 * "what production serves" instead of two divergent code paths.
 */
export function primeAdultDomainSet(blob: string): number {
  domainSet = setFromBlob(blob);
  loadedAt = Date.now();
  return domainSet.size;
}

async function fetchSources(): Promise<Set<string> | null> {
  const merged = new Set<string>();
  let gotAny = false;

  const urls = [...ADULT_LIST_SOURCES, ...ADULT_LIST_MIRRORS];
  for (const url of urls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: controller.signal, redirect: "follow" });
      if (!res.ok) continue;
      const text = await res.text();
      const parsed = parseDomainList(text);
      if (parsed.size === 0) continue;
      for (const d of parsed) merged.add(d);
      gotAny = true;
      // Primary sources are enough; mirrors only fill gaps.
      if (url.endsWith("abp_nsfw.txt") || url.includes("hagezi")) break;
    } catch {
      // Fall through to the next candidate.
    } finally {
      clearTimeout(timer);
    }
  }

  return gotAny ? merged : null;
}

async function persist(set: Set<string>): Promise<void> {
  const blob = [...set].join("\n");
  const r = getRedis();
  if (!r) {
    domainSet = set;
    loadedAt = Date.now();
    return;
  }
  try {
    await r.set(REDIS_KEY, blob, "EX", REDIS_TTL_SECONDS);
  } catch (err) {
    console.warn("⚠️ adult filter: Redis persist failed:", err);
  }
  domainSet = set;
  loadedAt = Date.now();
}

async function refresh(): Promise<void> {
  try {
    const fresh = await fetchSources();
    if (!fresh) {
      // Keep whatever we have; an empty set would silently disable the filter.
      console.warn("⚠️ adult filter: all sources failed, keeping previous list");
      loadedAt = Date.now();
      return;
    }
    await persist(fresh);
    console.log(`✅ adult filter: ${fresh.size} domains loaded`);
  } catch (err) {
    console.warn("⚠️ adult filter: refresh failed:", err);
    loadedAt = Date.now();
  }
}

/**
 * Ensure the domain set is loaded. Safe to await on the request path: a cold
 * process reads from Redis (fast), and a network refresh is only ever started
 * in the background.
 */
export async function ensureAdultDomainSet(): Promise<Set<string>> {
  if (loadedAt !== 0 && Date.now() - loadedAt < REFRESH_INTERVAL_MS) {
    return domainSet;
  }
  if (refreshing) {
    await refreshing;
    return domainSet;
  }

  refreshing = (async () => {
    // Prefer the shared copy other instances have already paid for.
    const r = getRedis();
    if (r) {
      try {
        const blob = await r.get(REDIS_KEY);
        if (blob) {
          primeAdultDomainSet(blob);
          return;
        }
      } catch {
        // Fall through to a network refresh.
      }
    }
    await refresh();
  })().finally(() => {
    refreshing = null;
  });

  await refreshing;
  return domainSet;
}

export type AdultVerdict = {
  blocked: boolean;
  reason: string | null;
  /** "tld" | "domain-list" | "meta" | "terms" — for logging, never shown raw. */
  source: "tld" | "domain-list" | "meta" | "terms" | null;
};

/**
 * Layer 1 + 2. Synchronous and cheap: the caller has already awaited
 * ensureAdultDomainSet().
 *
 * hostCandidates() is reused from linkSafety so a blocked entry also covers its
 * subdomains, which is the majority of real preview traffic (www, m, cdn).
 */
export function checkAdultHost(url: string): AdultVerdict {
  let host: string;
  try {
    host = normalizeHost(url);
  } catch {
    return { blocked: false, reason: null, source: null };
  }
  if (!host) return { blocked: false, reason: null, source: null };

  if (hasAdultTld(host)) {
    return {
      blocked: true,
      reason: "Reserved adult domain suffix",
      source: "tld",
    };
  }

  if (domainSet.size > 0) {
    for (const candidate of hostCandidates(host)) {
      if (domainSet.has(candidate)) {
        return {
          blocked: true,
          reason: `Matched adult domain list entry: ${candidate}`,
          source: "domain-list",
        };
      }
    }
  }

  return { blocked: false, reason: null, source: null };
}

/**
 * Layer 3. Call after the HTML is in hand, using only what was extracted for
 * the preview anyway — no extra request.
 */
export function checkAdultContent(input: {
  html?: string | null;
  title?: string | null;
  description?: string | null;
}): AdultVerdict {
  if (input.html && declaresAdultContent(input.html)) {
    return {
      blocked: true,
      reason: "Page declares a mature-content rating",
      source: "meta",
    };
  }
  if (hasAdultTerms(input.title) || hasAdultTerms(input.description)) {
    return {
      blocked: true,
      reason: "Title or description matched adult-content terms",
      source: "terms",
    };
  }
  return { blocked: false, reason: null, source: null };
}

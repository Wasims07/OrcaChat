// =========================================
// Link safety classification.
//
// Two abuse.ch feeds are consulted, and they answer different questions:
//
//   ThreatFox (`search_ioc`)  — broad IOC coverage: malware C2, botnet
//                               controllers, exploit hosts, scanners.
//   URLhaus bulk API          — malware distribution URLs, and via the Spamhaus
//                               DBL verdict it also covers phishing domains,
//                               which ThreatFox does not.
//
// Both feeds are searched by SUBSTRING and both will happily return entries
// belonging to some other host, so a hit means nothing on its own. Every rule
// below exists to discard those. Concretely, on this data:
//
//   host                url_count   spamhaus_dbl
//   github.com             7975     not listed
//   cdn.discordapp.com    14553     not listed
//   xiangduck.sld.tw         11     abused_legit_malware
//
// Trusting `query_status` or `url_count` flags most of the internet; only
// `blacklists` separates the real signal from a popular hosting platform that
// happens to host some malware files. Hence `domain` IOCs must match this host
// exactly, `url` IOCs must match this exact URL, and URLhaus counts are only
// ever read through the blacklist verdict.
//
// All functions here are pure so the classification is unit-testable without
// touching the network.
// =========================================

export type SafetySource = "threatfox" | "urlhaus";

export type Severity = "unsafe" | "caution";

export type Verdict = "safe" | "caution" | "unsafe" | "unknown";

export type ThreatSignal = {
  source: SafetySource;
  severity: Severity;
  reason: string;
  detail: string | null;
  reference: string | null;
  /**
   * Free-text labels attached by whoever submitted the IOC. Display only.
   *
   * These are NOT curated: abuse.ch does not validate them, does not enforce a
   * vocabulary (`Mac` and `macOS` are separate tags), and ~15% of records carry
   * none at all. They are also trivially spoofable — a submitter can tag their
   * own domain `compromised` to make an app describe it more gently.
   *
   * `severity` and `verdict` must therefore never be derived from this field,
   * and a missing tag must never imply anything. See classifyThreatFox, where
   * the verdict-bearing `threat_type` is read instead.
   */
  tags: string[];
};

export type SafetyVerdict = {
  verdict: Verdict;
  signals: ThreatSignal[];
  sourcesChecked: number;
  sourcesFailed: number;
};

export type SourceOutcome =
  | { ok: true; signals: ThreatSignal[] }
  | { ok: false; reason: string };

// ---------------------------------------------------------------
// URL / host normalization
// ---------------------------------------------------------------

export function normalizeUrl(value: string): string | null {
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    parsed.hash = "";
    parsed.hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeHost(value: string): string {
  const asUrl = normalizeUrl(value.startsWith("http") ? value : `https://${value}`);
  if (asUrl) return new URL(asUrl).hostname;
  return value.trim().toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
}

/** The host itself plus each parent domain, stopping short of the TLD. */
export function hostCandidates(host: string): string[] {
  const labels = host.split(".");
  const out: string[] = [];
  for (let i = 0; i < labels.length - 1; i++) {
    out.push(labels.slice(i).join("."));
  }
  return out;
}

// ---------------------------------------------------------------
// ThreatFox
// ---------------------------------------------------------------

const THREATFOX_REASONS: Record<string, string> = {
  botnet_cc: "Botnet command-and-control server",
  botnet_dns: "Botnet DNS server",
  botnet_c2: "Botnet command-and-control server",
  payload_delivery: "Hosts malware payloads",
  infostealer: "Hosts information-stealer malware",
  scanner: "Internet scanner (often used for exploitation)",
  exploit: "Exploit host",
  unknown: "Flagged in the ThreatFox intelligence feed",
};

type ThreatFoxEntry = {
  ioc?: unknown;
  ioc_type?: unknown;
  threat_type?: unknown;
  malware?: unknown;
  tags?: unknown;
};

function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

// Display-only bounds on untrusted submitter text: a handful of short,
// alphanumeric labels. Nothing here feeds a verdict, but unbounded strings from
// an anonymous submitter should still not be able to wreck the layout.
const MAX_TAGS = 3;
const MAX_TAG_LENGTH = 24;

function readTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const raw of value) {
    if (typeof raw !== "string") continue;
    const cleaned = raw.trim().replace(/[^A-Za-z0-9._-]/g, "").slice(0, MAX_TAG_LENGTH);
    if (cleaned && !out.includes(cleaned)) out.push(cleaned);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

/** Takes the full ThreatFox response body, like the two URLhaus helpers below. */
export function classifyThreatFox(response: unknown, targetUrl: string): ThreatSignal[] {
  if (typeof response !== "object" || response === null) return [];
  const body = response as Record<string, unknown>;
  if (body.query_status !== "ok") return [];

  const data = body.data;
  if (!Array.isArray(data)) return [];

  const candidates = new Set(hostCandidates(new URL(targetUrl).hostname));
  const signals: ThreatSignal[] = [];

  for (const raw of data) {
    if (typeof raw !== "object" || raw === null) continue;
    const entry = raw as ThreatFoxEntry;

    const ioc = asString(entry.ioc);
    const iocType = asString(entry.ioc_type);
    if (!ioc || !iocType) continue;

    let matched = false;
    if (iocType === "domain") {
      matched = candidates.has(normalizeHost(ioc));
    } else if (iocType === "url") {
      matched = normalizeUrl(ioc) === targetUrl;
    }
    if (!matched) continue;

    const threatType = asString(entry.threat_type);
    signals.push({
      source: "threatfox",
      severity: "unsafe",
      reason: THREATFOX_REASONS[threatType ?? ""] ?? THREATFOX_REASONS.unknown,
      detail: asString(entry.malware),
      reference: `https://threatfox.abuse.ch/browse/${encodeURIComponent(ioc)}/`,
      tags: readTags(entry.tags),
    });
  }

  return signals;
}

// ---------------------------------------------------------------
// URLhaus
// ---------------------------------------------------------------

const URLHAUS_UNSAFE = new Set([
  "phishing_domain",
  "botnet_cc_domain",
  "abused_legit_malware",
  "abused_legit_phishing",
  "abused_legit_botnetcc",
]);

const URLHAUS_CAUTION = new Set([
  "spammer_domain",
  "abused_legit_spam",
  "abused_redirector",
]);

const URLHAUS_REASONS: Record<string, string> = {
  phishing_domain: "Known phishing domain (Spamhaus DBL)",
  botnet_cc_domain: "Botnet command-and-control domain (Spamhaus DBL)",
  abused_legit_malware: "Legitimate site compromised to distribute malware",
  abused_legit_phishing: "Legitimate site compromised to host phishing",
  abused_legit_botnetcc: "Legitimate site compromised to host botnet C2",
  spammer_domain: "Known spammer domain (Spamhaus DBL)",
  abused_legit_spam: "Legitimate site compromised for spam",
  abused_redirector: "Abused redirector or URL shortener",
};

type UrlhausBlacklists = { spamhaus_dbl?: unknown; surbl?: unknown };

function readBlacklists(value: unknown): UrlhausBlacklists {
  if (typeof value !== "object" || value === null) return {};
  return value as UrlhausBlacklists;
}

/**
 * Host lookup. The response's `url_count` is deliberately ignored — see the
 * table in the file header. Only the blacklist verdicts are treated as signal.
 */
export function classifyUrlhausHost(response: unknown): ThreatSignal[] {
  if (typeof response !== "object" || response === null) return [];
  const body = response as Record<string, unknown>;
  if (body.query_status !== "ok") return [];

  const host = asString(body.host);
  const reference = host ? `https://urlhaus.abuse.ch/host/${host}/` : null;
  const blacklists = readBlacklists(body.blacklists);
  const signals: ThreatSignal[] = [];

  const dbl = asString(blacklists.spamhaus_dbl);
  if (dbl) {
    const severity: Severity | null = URLHAUS_UNSAFE.has(dbl)
      ? "unsafe"
      : URLHAUS_CAUTION.has(dbl)
        ? "caution"
        : null;
    if (severity) {
      signals.push({
        source: "urlhaus",
        severity,
        reason: URLHAUS_REASONS[dbl] ?? `Flagged by Spamhaus DBL (${dbl})`,
        detail: dbl,
        reference,
        tags: [],
      });
    }
  }

  if (blacklists.surbl === "listed") {
    signals.push({
      source: "urlhaus",
      severity: "caution",
      reason: "Listed on the SURBL blacklist",
      detail: "surbl",
      reference,
      tags: [],
    });
  }

  return signals;
}

/**
 * Exact-URL lookup. A `query_status: "ok"` here means this precise URL is a
 * known malware distribution site, which is unambiguous — no filtering needed.
 */
export function classifyUrlhausUrl(response: unknown): ThreatSignal[] {
  if (typeof response !== "object" || response === null) return [];
  const body = response as Record<string, unknown>;
  if (body.query_status !== "ok") return [];

  const id = asString(body.id);
  const status = asString(body.url_status);

  return [
    {
      source: "urlhaus",
      severity: "unsafe",
      reason:
        status === "online"
          ? "This exact URL is actively serving malware"
          : "This exact URL is a known malware distribution site",
      detail: status,
      reference: id ? `https://urlhaus.abuse.ch/url/${id}/` : null,
      tags: readTags(body.tags),
    },
  ];
}

// ---------------------------------------------------------------
// Aggregation
// ---------------------------------------------------------------

export function combineVerdict(outcomes: SourceOutcome[]): SafetyVerdict {
  const signals = outcomes.flatMap((outcome) => (outcome.ok ? outcome.signals : []));
  const sourcesChecked = outcomes.filter((o) => o.ok).length;
  const sourcesFailed = outcomes.length - sourcesChecked;

  let verdict: Verdict;
  if (signals.some((s) => s.severity === "unsafe")) {
    verdict = "unsafe";
  } else if (signals.length > 0) {
    verdict = "caution";
  } else if (sourcesChecked === 0) {
    // Every source failed — refuse to imply the link is fine.
    verdict = "unknown";
  } else {
    verdict = "safe";
  }

  return { verdict, signals, sourcesChecked, sourcesFailed };
}

// ---------------------------------------------------------------
// Short-lived cache
//
// The same links get re-checked constantly in a chat UI (re-render, reopen,
// shared across users), and every miss spends the operator's abuse.ch quota.
// Threat verdicts do not change minute to minute, so a modest TTL is both
// cheaper and kinder to the free tier.
// ---------------------------------------------------------------

const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;

const cache = new Map<string, { verdict: SafetyVerdict; expiresAt: number }>();

export function readCache(key: string): SafetyVerdict | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    cache.delete(key);
    return null;
  }
  return hit.verdict;
}

export function writeCache(key: string, verdict: SafetyVerdict): void {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next();
    if (!oldest.done) cache.delete(oldest.value);
  }
  cache.set(key, { verdict, expiresAt: Date.now() + CACHE_TTL_MS });
}

export function clearSafetyCache(): void {
  cache.clear();
}

/**
 * A stored verdict may only ever be shown against the URL it was computed for.
 *
 * The preview component is reused across URL changes (its parent renders it
 * without a `key`), so without this scoping the previous link's verdict is
 * displayed against the new one — e.g. a link reported as malware makes the
 * next, innocent link appear malicious too.
 */
export function selectVerdictForUrl<T extends { url: string }>(
  stored: T | null,
  url: string
): T | null {
  return stored !== null && stored.url === url ? stored : null;
}
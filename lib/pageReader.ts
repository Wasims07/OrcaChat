// =========================================
// Page reader for web-search references.
//
// Reads the strongest result pages so the model answers from real content
// instead of search snippets. Every hop is vetted before it is opened, the
// resolved IP is pinned for the connection, robots.txt is honoured, and each
// page is hard-bounded by time and bytes. Results are delivered as they land
// so a slow site can never hold up the whole answer.
// =========================================

import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { isPrivateAddress, BlockedTargetError } from "./ssrf";
import { parseHTML } from "linkedom";
import { Readability } from "@mozilla/readability";

const UA = "Mozilla/5.0 (compatible; OrcaChat/1.0; +https://orcachatone.vercel.app)";
const MAX_BYTES = 1.5 * 1024 * 1024;
const PAGE_TIMEOUT_MS = 4000;
const MAX_TEXT_CHARS = 3000;
const MAX_REDIRECTS = 4;
const ROBOTS_TTL_MS = 60 * 60 * 1000;

export type PageRead = {
  text: string;
  readInFull: boolean;
  /** Why a page was not readable — useful in dev logs and SSRF tests. */
  reason?: string;
  chars: number;
  ms: number;
};

type LookupFn = (
  hostname: string,
  options: unknown,
  callback: (error: Error | null, address: string, family: number) => void
) => void;

type TransportResponse = {
  status: number;
  location?: string;
  contentType?: string;
  body?: Uint8Array;
};

export type PageTransport = (
  url: URL,
  ctx: { lookup: LookupFn; headers: Record<string, string>; signal: AbortSignal }
) => Promise<TransportResponse>;

/**
 * Resolve once and pin: `lookup` is handed to node's http/https client so the
 * connection goes to the address we inspected, not a second DNS answer.
 */
async function validateAndPin(url: URL): Promise<{ address: string; family: number }> {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new BlockedTargetError("Unsupported protocol (only http/https allowed)");
  }
  if (url.username || url.password) {
    throw new BlockedTargetError("Credentials in URL are not allowed");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw new BlockedTargetError("Non-public address");
    return { address: host, family: net.isIP(host) as number };
  }
  if (!host) throw new BlockedTargetError("Invalid URL");

  const records = await dns.lookup(host, { all: true, verbatim: true });
  if (records.length === 0) throw new BlockedTargetError("Host could not be resolved");
  for (const record of records) {
    if (isPrivateAddress(record.address)) {
      throw new BlockedTargetError("Host resolves to a non-public address");
    }
  }
  const first = records[0];
  return { address: first.address, family: first.family };
}

function pinnedLookup(pinned: { address: string; family: number }): LookupFn {
  return (_hostname, options, callback) => {
    const entry = { address: pinned.address, family: pinned.family };
    // Node >=20 enables autoSelectFamily, which asks for `all: true` and
    // expects an ARRAY of addresses back from a custom lookup function.
    if ((options as { all?: boolean })?.all) {
      (callback as unknown as (error: Error | null, addresses: typeof entry[]) => void)(null, [entry]);
      return;
    }
    callback(null, pinned.address, pinned.family);
  };
}

/** Default transport: node http/https with the DNS answer pinned above. */
const defaultTransport: PageTransport = (url, ctx) =>
  new Promise<TransportResponse>((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };
    const req = client.request(
      url,
      { method: "GET", headers: ctx.headers, lookup: ctx.lookup as any },
      (res) => {
        const status = res.statusCode || 0;
        let location: string | undefined;
        try {
          if (res.headers.location) location = new URL(String(res.headers.location), url).toString();
        } catch {
          location = undefined;
        }
        const contentType = String(res.headers["content-type"] || "");
        const chunks: Buffer[] = [];
        let bytes = 0;
        res.on("data", (chunk: Buffer) => {
          if (settled) return;
          bytes += chunk.length;
          if (bytes > MAX_BYTES) {
            res.destroy();
            finish(() => reject(new Error("Response exceeds 1.5 MB cap")));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () =>
          finish(() => resolve({ status, location, contentType, body: Buffer.concat(chunks) }))
        );
        res.on("error", (err) => finish(() => reject(err)));
      }
    );
    req.on("timeout", () => req.destroy(new Error("Request timed out")));
    req.on("error", (err) => finish(() => reject(err)));
    ctx.signal.addEventListener("abort", () => req.destroy(new Error("Request aborted")), { once: true });
    req.end();
  });

// ---- robots.txt -----------------------------------------------------------

const robotsCache = new Map<string, { text: string; fetchedAt: number }>();

function robotsAllows(text: string, path: string): boolean {
  type Rule = { allow: boolean; prefix: string };
  const groups: Array<{ agents: string[]; rules: Rule[] }> = [];
  let current: { agents: string[]; rules: Rule[] } | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split("#")[0].trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (!current || current.rules.length > 0) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if ((key === "allow" || key === "disallow") && current) {
      current.rules.push({ allow: key === "allow", prefix: value });
    } else if (current && current.rules.length > 0) {
      current = null;
    }
  }
  const applicable = groups.filter(
    (g) => g.agents.some((a) => a === "orcachat" || a.startsWith("orcachat/")) || g.agents.includes("*")
  );
  const specific = applicable.filter((g) => g.agents.some((a) => a === "orcachat" || a.startsWith("orcachat/")));
  const chosen = specific.length > 0 ? specific : applicable;
  if (chosen.length === 0) return true;

  let allowed = true;
  let longest = -1;
  const lowerPath = path.toLowerCase();
  for (const group of chosen) {
    for (const rule of group.rules) {
      if (!rule.prefix) continue;
      if (lowerPath.startsWith(rule.prefix.toLowerCase()) && rule.prefix.length >= longest) {
        longest = rule.prefix.length;
        allowed = rule.allow;
      }
    }
  }
  return allowed;
}

async function checkRobots(url: URL, transport: PageTransport, signal: AbortSignal): Promise<boolean> {
  const origin = url.origin;
  const cached = robotsCache.get(origin);
  let text: string;
  if (cached && Date.now() - cached.fetchedAt < ROBOTS_TTL_MS) {
    text = cached.text;
  } else {
    text = "";
    try {
      const robotsUrl = new URL("/robots.txt", origin);
      const pinned = await validateAndPin(robotsUrl);
      const res = await transport(robotsUrl, {
        lookup: pinnedLookup(pinned),
        headers: { "User-Agent": UA },
        signal,
      });
      if (res.status === 200 && res.body) text = Buffer.from(res.body).toString("utf8");
    } catch {
      // No robots file / unreachable -> standard behaviour is "allowed".
    }
    robotsCache.set(origin, { text, fetchedAt: Date.now() });
  }
  return robotsAllows(text, url.pathname + url.search);
}

// ---- HTML / PDF extraction -------------------------------------------------

const BOILERPLATE_CLASS =
  /(cookie|consent|gdpr|newsletter|subscribe|advert|promo|banner|social|share|related|recommend|footer|nav|sidebar|breadcrumb|menu|popup|modal|overlay|paywall|login|infobox|tabs)/i;
const BOILERPLATE_LINE =
  /^(cookie|accept|subscribe|sign in|log in|advertisement|share this|related articles|read more|all rights reserved)/i;

function stripChrome(document: any): void {
  const remove = (el: any) => {
    try { el.remove ? el.remove() : el.parentNode?.removeChild(el); } catch {}
  };
  document
    .querySelectorAll("script,style,nav,footer,header,aside,iframe,form,button,table,figure,figcaption,[aria-hidden='true']")
    .forEach(remove);
  document.querySelectorAll("div,section,span,ul,ol").forEach((el: any) => {
    const marker = `${el.id || ""} ${el.getAttribute?.("class") || ""}`;
    if (BOILERPLATE_CLASS.test(marker)) remove(el);
  });
  // linkedom's textContent runs block elements together ("CoursesSale…").
  // Explicit newlines let the paragraph filter see menu items separately.
  document.querySelectorAll("p,li,h1,h2,h3,h4,h5,h6,section,article,div,br").forEach((el: any) => {
    if (el.tagName === "BR") {
      el.replaceWith(document.createTextNode("\n"));
      return;
    }
    try {
      el.parentNode?.insertBefore(document.createTextNode("\n"), el);
      el.appendChild(document.createTextNode("\n"));
    } catch {}
  });
}

function tokenize(query: string): string[] {
  return Array.from(
    new Set(
      (query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter(
        (w) => !/^(the|and|for|with|that|this|what|who|how|why|are|was|were|from|about|into|does|did)$/.test(w)
      )
    )
  );
}

/** Nav menus and sidebar lists often survive Readability as one long "paragraph". */
function looksLikeNavigation(p: string): boolean {
  // Dated headline lists are almost always sidebars, not article prose.
  if (/\b\d{1,2}[.-]\d{1,2}[.-]\d{2,4}\b/.test(p)) return true;
  if (p.length >= 120) {
    const gluedWords = (p.match(/[a-z]{2}[A-Z][a-z]{2}/g) || []).length;
    const sentences = (p.match(/[.!?]/g) || []).length;
    return gluedWords >= 4 && sentences <= 2;
  }
  // Short menu items: “Courses Sale Tutorials …”, “NodeJS Exercises”.
  if (p.length >= 12 && !/[.!?](?:\s|$)/.test(p)) {
    const words = p.split(/\s+/).filter(Boolean);
    const clean = words.map((w) => w.replace(/[^A-Za-z]/g, ""));
    const titleish = clean.filter((w) => /^[A-Z][a-z]{2,}$/.test(w)).length;
    const glued = /[a-z]{2}[A-Z]|[A-Z]{2}[a-z]/.test(p);
    const prose = /\b(the|is|are|of|in|for|with|and|to)\b/i.test(p);
    if (!prose && words.length >= 2 && (titleish / words.length >= 0.8 || glued)) return true;
  }
  return false;
}

/** Keep the paragraphs that actually talk about the query, capped per source. */
function selectRelevantText(text: string, query: string, cap = MAX_TEXT_CHARS): string {
  const terms = tokenize(query);
  let paragraphs = text
    .split(/\n+/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .map((p, index) => ({ p, index }))
    .filter(({ p }) => p.length > 24 && !BOILERPLATE_LINE.test(p) && !looksLikeNavigation(p));

  // Menus that survive Readability arrive as a run of short label lines at
  // the very start. Drop the whole leading run rather than each label.
  const isMenuLine = (p: string) => {
    if (p.length >= 120 || /[.!](?:\s|$)/.test(p)) return false;
    if (/\b\d{1,2}[.-]\d{1,2}[.-]\d{2,4}\b|\b\d{1,2}:\d{2}\b/.test(p)) return true;
    const words = p.split(/\s+/).filter(Boolean).map((w) => w.replace(/[^A-Za-z]/g, ""));
    const titleish = words.filter((w) => /^[A-Z][a-z]{2,}$/.test(w)).length;
    return words.length >= 2 && (titleish / words.length >= 0.5 || /[a-z]{2}[A-Z]|[A-Z]{2}[a-z]/.test(p));
  };
  const head = paragraphs.slice(0, 16);
  if (head.filter((item) => isMenuLine(item.p)).length >= 4) {
    let cut = 0;
    while (cut < head.length && (isMenuLine(head[cut].p) || head[cut].p.length < 100)) cut++;
    if (cut >= 3) paragraphs = paragraphs.slice(cut);
  }
  if (paragraphs.length === 0) return "";

  const scored = paragraphs.map((item) => {
    const lower = item.p.toLowerCase();
    const score = terms.reduce((sum, term) => sum + (lower.includes(term) ? 1 : 0), 0);
    return { ...item, score };
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);

  const chosen: typeof scored = [];
  let used = 0;
  for (const item of scored) {
    if (used + item.p.length > cap) {
      const remaining = cap - used;
      if (remaining > 80) chosen.push({ ...item, p: item.p.slice(0, remaining) });
      break;
    }
    chosen.push(item);
    used += item.p.length;
    if (used >= cap) break;
  }
  chosen.sort((a, b) => a.index - b.index);
  return chosen.map((c) => c.p).join("\n\n").slice(0, cap);
}

async function extractPdf(body: Uint8Array, query: string): Promise<string> {
  // pdfjs is already a dependency; load the legacy build for Node.
  const pdfjs: any = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({
    data: new Uint8Array(body),
    useSystemFonts: true,
    isEvalSupported: false,
  });
  const doc = await (task.promise || task);
  const pages = Math.min(doc.numPages, 12);
  const chunks: string[] = [];
  for (let i = 1; i <= pages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    chunks.push(content.items.map((item: any) => item.str || "").join(" "));
  }
  const raw = chunks.join("\n\n").replace(/[ \t]+/g, " ").trim();
  if (!raw) throw new Error("No text layer found in PDF");
  return selectRelevantText(raw, query);
}

// ---- Public API ------------------------------------------------------------

export async function readPage(
  urlString: string,
  options: { query?: string; transport?: PageTransport; timeoutMs?: number } = {}
): Promise<PageRead> {
  const started = Date.now();
  const failed = (reason: string): PageRead => ({
    text: "",
    readInFull: false,
    reason,
    chars: 0,
    ms: Date.now() - started,
  });

  let url: URL;
  try {
    url = new URL(urlString);
  } catch {
    return failed("Invalid URL");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? PAGE_TIMEOUT_MS);
  const transport = options.transport || defaultTransport;
  let current = url;

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const pinned = await validateAndPin(current); // re-vet EVERY hop
      if (controller.signal.aborted) return failed("Timed out");
      if (!(await checkRobots(current, transport, controller.signal))) {
        return failed("Blocked by robots.txt");
      }

      const res = await transport(current, {
        lookup: pinnedLookup(pinned),
        headers: { "User-Agent": UA, Accept: "text/html,text/plain,application/pdf;q=0.9,*/*;q=0.1" },
        signal: controller.signal,
      });

      if (res.status >= 300 && res.status < 400 && res.location) {
        current = new URL(res.location, current);
        if (hop === MAX_REDIRECTS) return failed("Too many redirects");
        continue;
      }
      if (res.status !== 200) return failed(`HTTP ${res.status}`);
      if (!res.body) return failed("Empty response");
      if (res.body.byteLength > MAX_BYTES) return failed("Response exceeds 1.5 MB cap");

      const type = (res.contentType || "").toLowerCase();
      let text = "";
      if (type.includes("application/pdf")) {
        text = await extractPdf(res.body, options.query || "");
      } else if (type.includes("text/html") || type.includes("application/xhtml+xml") || type.includes("text/plain")) {
        const html = Buffer.from(res.body).toString("utf8");
        const { document } = parseHTML(html) as any;
        if (type.includes("html") || type.includes("xhtml")) {
          stripChrome(document);
          const article = new Readability(document as any).parse();
          const raw = (article?.textContent || document.body?.textContent || "").replace(/\r/g, "");
          text = selectRelevantText(raw, options.query || "");
        } else {
          text = selectRelevantText(html, options.query || "");
        }
      } else {
        return failed(`Unsupported content type: ${type || "unknown"}`);
      }

      if (!text || text.length < 80) return failed("No readable text (JS-only or paywalled)");
      return {
        text: text.slice(0, MAX_TEXT_CHARS),
        readInFull: true,
        chars: Math.min(text.length, MAX_TEXT_CHARS),
        ms: Date.now() - started,
      };
    }
    return failed("Redirect loop");
  } catch (error) {
    return failed(error instanceof Error ? error.message : String(error));
  } finally {
    clearTimeout(timer);
  }
}

export type ReadPagesOptions = {
  query?: string;
  totalTimeoutMs?: number;
  transport?: PageTransport;
  onResult?: (url: string, result: PageRead) => void;
};

/** Fetches in parallel and returns whatever landed before the shared deadline. */
export async function readPages(
  urls: string[],
  options: ReadPagesOptions = {}
): Promise<Record<string, PageRead>> {
  const out: Record<string, PageRead> = {};
  let closed = false;
  const tasks = urls.map(async (url) => {
    const result = await readPage(url, { query: options.query, transport: options.transport });
    // Late finishes are deliberately ignored: the answer has already moved on.
    if (!closed) {
      out[url] = result;
      options.onResult?.(url, result);
    }
  });
  await Promise.race([
    Promise.all(tasks).then(() => undefined),
    new Promise<void>((resolve) =>
      setTimeout(() => {
        closed = true;
        resolve();
      }, options.totalTimeoutMs ?? 3500)
    ),
  ]);
  closed = true;
  return out;
}

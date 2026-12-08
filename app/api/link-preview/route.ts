import { NextRequest, NextResponse } from "next/server";
import { getClientIp, getClientToken } from "@/lib/security";
import { RedisSlidingWindowRateLimiter } from "@/lib/redisRateLimiter";
import { assertPublicTarget, BlockedTargetError } from "@/lib/ssrf";
import {
  checkAdultContent,
  checkAdultHost,
  ensureAdultDomainSet,
} from "@/lib/adultFilter";

export const runtime = "nodejs";
export const maxDuration = 15;

// Set ADULT_FILTER=off to disable every layer. It is off by default only if
// explicitly configured, because the filter is the product's promise that an
// adult thumbnail never appears unbidden.
function adultFilterEnabled(): boolean {
  return process.env.ADULT_FILTER !== "off";
}

// Previews are fetched server-side on behalf of an unauthenticated caller, so
// the outbound request is a real cost and an obvious amplification vector.
const limiter = new RedisSlidingWindowRateLimiter(30, 60_000, "linkpreview");

// Cap what a hostile or simply enormous page can make this process buffer.
const MAX_HTML_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const REQUEST_TIMEOUT_MS = 8000;

type LinkPreviewData = {
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string | null;
  favicon: string | null;
};

function extractMetaTag(html: string, property: string): string | null {
  const patterns = [
    new RegExp(
      `<meta[^>]*property=["']${property}["'][^>]*content=["']([^"']*)["']`,
      "i"
    ),
    new RegExp(
      `<meta[^>]*content=["']([^"']*)["'][^>]*property=["']${property}["']`,
      "i"
    ),
    new RegExp(
      `<meta[^>]*name=["']${property}["'][^>]*content=["']([^"']*)["']`,
      "i"
    ),
    new RegExp(
      `<meta[^>]*content=["']([^"']*)["'][^>]*name=["']${property}["']`,
      "i"
    ),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return null;
}

function extractTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  return match?.[1]?.trim() || null;
}

function extractFavicon(html: string, baseUrl: URL): string | null {
  const patterns = [
    /<link[^>]*rel=["']icon["'][^>]*href=["']([^"']*)["']/i,
    /<link[^>]*href=["']([^"']*)["'][^>]*rel=["']icon["']/i,
    /<link[^>]*rel=["']shortcut icon["'][^>]*href=["']([^"']*)["']/i,
    /<link[^>]*href=["']([^"']*)["'][^>]*rel=["']shortcut icon["']/i,
    /<link[^>]*rel=["']apple-touch-icon["'][^>]*href=["']([^"']*)["']/i,
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) {
      try {
        return new URL(match[1], baseUrl).href;
      } catch {
        return null;
      }
    }
  }
  return null;
}

function resolveUrl(url: string, base: string): string | null {
  try {
    return new URL(url, base).href;
  } catch {
    return null;
  }
}

function faviconFallback(hostname: string): string {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`;
}

/**
 * Read at most `limit` bytes of the body, cancelling the stream as soon as the
 * cap is passed. `response.text()` would buffer the whole thing first, so a
 * multi-gigabyte response could exhaust memory before any slicing happens.
 */
async function readCapped(response: Response, limit: number): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      chunks.push(value);
      total += value.byteLength;
      if (total >= limit) break;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }

  const size = Math.min(total, limit);
  const buffer = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    if (offset >= size) break;
    buffer.set(chunk.subarray(0, size - offset), offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8").decode(buffer);
}

/**
 * Fetch `start`, following redirects by hand so every hop is re-validated.
 * `redirect: "follow"` would let a public host bounce the server to a private
 * address after the check had already passed.
 */
async function fetchValidated(
  start: URL
): Promise<{ response: Response; finalUrl: URL }> {
  let current = start;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validated = await assertPublicTarget(current.href);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(validated.href, {
        signal: controller.signal,
        redirect: "manual",
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
        },
      });
    } finally {
      clearTimeout(timeout);
    }

    const isRedirect = response.status >= 300 && response.status < 400;
    const location = isRedirect ? response.headers.get("location") : null;

    if (!location) {
      return { response, finalUrl: validated };
    }

    await response.body?.cancel().catch(() => {});
    current = new URL(location, validated.href);
  }

  throw new BlockedTargetError("Too many redirects");
}

export async function GET(request: NextRequest) {
  const rl = await limiter.check(`${getClientToken(request)}:${getClientIp(request)}`);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many preview requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } }
    );
  }

  const urlParam = request.nextUrl.searchParams.get("url");
  if (!urlParam) {
    return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });
  }

  let start: URL;
  try {
    start = new URL(urlParam);
  } catch {
    return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
  }

  const emptyPreview: LinkPreviewData = {
    url: start.href,
    title: null,
    description: null,
    image: null,
    siteName: null,
    favicon: faviconFallback(start.hostname),
  };

  try {
    await assertPublicTarget(start.href);
  } catch (err) {
    const status = err instanceof BlockedTargetError ? 403 : 400;
    return NextResponse.json({ error: "URL not allowed" }, { status });
  }

  // Adult filter, layer 1+2 — runs BEFORE the outbound fetch, so a blocked
  // domain is never contacted and never shows the server its IP or path.
  // Returning 200 with a flag (not an error) keeps the client path simple: it
  // just renders nothing.
  if (adultFilterEnabled()) {
    try {
      await ensureAdultDomainSet();
      const verdict = checkAdultHost(start.href);
      if (verdict.blocked) {
        console.log(`🔞 link-preview skipped (${verdict.source}): ${start.hostname}`);
        return NextResponse.json(
          { skipped: true, reason: "adult-content", url: start.href },
          { headers: { "Cache-Control": "public, max-age=300" } }
        );
      }
    } catch (err) {
      // Fail OPEN. A blocklist outage must not take every preview with it.
      console.warn("⚠️ adult filter unavailable, allowing preview:", err);
    }
  }

  try {
    const { response, finalUrl } = await fetchValidated(start);

    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok || !contentType.includes("text/html")) {
      await response.body?.cancel().catch(() => {});
      return NextResponse.json({
        ...emptyPreview,
        url: finalUrl.href,
        favicon: faviconFallback(finalUrl.hostname),
      });
    }

    const html = await readCapped(response, MAX_HTML_BYTES);

    const title =
      extractMetaTag(html, "og:title") ||
      extractMetaTag(html, "twitter:title") ||
      extractTitle(html);
    const description =
      extractMetaTag(html, "og:description") ||
      extractMetaTag(html, "twitter:description") ||
      extractMetaTag(html, "description");

    // Adult filter, layer 3 — catches the site that is on a neutral domain and
    // not on any list. It reuses the HTML and text already in hand, so it costs
    // no extra request.
    if (adultFilterEnabled()) {
      const content = checkAdultContent({ html, title, description });
      if (content.blocked) {
        console.log(`🔞 link-preview skipped (${content.source}): ${finalUrl.hostname}`);
        return NextResponse.json(
          { skipped: true, reason: "adult-content", url: finalUrl.href },
          { headers: { "Cache-Control": "public, max-age=300" } }
        );
      }
    }

    const image =
      extractMetaTag(html, "og:image") ||
      extractMetaTag(html, "og:image:url") ||
      extractMetaTag(html, "twitter:image") ||
      extractMetaTag(html, "twitter:image:src");
    const siteName =
      extractMetaTag(html, "og:site_name") ||
      extractMetaTag(html, "application-name");
    const favicon = extractFavicon(html, finalUrl);

    const data: LinkPreviewData = {
      url: finalUrl.href,
      title: title || null,
      description: description || null,
      image: image ? resolveUrl(image, finalUrl.href) : null,
      siteName: siteName || null,
      favicon: favicon
        ? resolveUrl(favicon, finalUrl.href) || faviconFallback(finalUrl.hostname)
        : faviconFallback(finalUrl.hostname),
    };

    return NextResponse.json(data, {
      headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=600" },
    });
  } catch {
    return NextResponse.json(emptyPreview);
  }
}
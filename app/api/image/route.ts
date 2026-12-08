import { NextRequest, NextResponse } from "next/server";
import { getClientToken, getClientIp, sanitizeErrorMessage } from "@/lib/security";
import { RedisSlidingWindowRateLimiter } from "@/lib/redisRateLimiter";
import {
  claimDailyQuota,
  readDailyQuota,
  refundDailyQuota,
  IMAGE_DAILY_LIMIT,
  IMAGE_IP_DAILY_LIMIT,
} from "@/lib/imageQuota";
import {
  parseAspectRatio,
  parseOutputFormat,
  type ImageOutputFormat,
} from "@/lib/imageOptions";

// =========================================
// Public image generation.
//
// Anonymous visitors get IMAGE_DAILY_LIMIT images per local calendar day, paid
// for by the app's shared OpenRouter key — no account, no key, no signup.
//
// The model is FLUX.2 [klein] 4B, which is open-weight under Apache 2.0, so
// the results carry no licensing encumbrance and the provider is swappable.
// It is also the cheapest model in the FLUX.2 line, which matters because
// every anonymous request spends the app's balance.
//
// Response images are inlined as data URLs on purpose: OpenRouter's CDN links
// are signed and expire, and a generated image that 404s out of the chat
// history a day later is worse than a slightly larger JSON payload.
// =========================================

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Image generation takes seconds, not milliseconds. Serverless hosts cap this;
// generation itself is bounded by GENERATE_TIMEOUT_MS just below.
export const maxDuration = 60;

const GENERATE_TIMEOUT_MS = 50_000;
const OPENROUTER_IMAGES_URL = "https://openrouter.ai/api/v1/images";

const IMAGE_MODEL = process.env.IMAGE_MODEL || "black-forest-labs/flux.2-klein-4b";

// The aspect ratios and output formats the model actually advertises live in
// lib/imageOptions so the composer's picker and this validation cannot drift.
// Anything unrecognised falls back to the default rather than being forwarded —
// the provider would reject it, and the visitor has no way to tell which half
// of that was their fault.
const MIME: Record<ImageOutputFormat, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
};

const MAX_PROMPT_CHARS = 800;

// Blunt burst protection on top of the daily budget: catches a stuck retry
// loop long before it can burn a day of images.
const burstLimiter = new RedisSlidingWindowRateLimiter(10, 60_000, "image");

function sharedKeys(): string[] {
  return [
    process.env.OPENROUTER_API_KEY_1,
    process.env.OPENROUTER_API_KEY_2,
    process.env.OPENROUTER_API_KEY_3,
    process.env.OPENROUTER_API_KEY_4,
    process.env.OPENROUTER_API_KEY_5,
  ]
    .filter(Boolean)
    .map((k) => (k as string).replace(/[^\x20-\x7E]/g, "").trim())
    .filter((k) => k.length > 0);
}

function tzOffsetFrom(req: NextRequest, bodyTz?: unknown): number {
  // Prefer the body value the panel sends; fall back to a header so a plain
  // curl / API consumer can still get a sane day boundary.
  const raw = bodyTz ?? req.headers.get("x-tz-offset");
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-840, Math.min(840, Math.trunc(n)));
}

// getClientIp() returns the literal "local" when no proxy header is present
// (a bare Node/Docker deployment, or a host that strips forwarding headers).
// Counting that as an IP would put every visitor in the deployment into one
// shared per-IP bucket, so the second limit is skipped when the IP is unknown.
function resolvedClientIp(req: NextRequest): string | null {
  const ip = getClientIp(req);
  return ip && ip !== "local" ? ip : null;
}

function cleanPrompt(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_PROMPT_CHARS);
}

type OpenRouterImageResponse = {
  data?: Array<{ b64_json?: string; url?: string }>;
  error?: { message?: string } | string;
};

/**
 * Call OpenRouter, rotating through the shared keys. A key that is out of
 * credit, invalid or throttled (402/401/429) is skipped in favour of the next
 * one — the same fallback chain the chat route uses. A 400 means our request
 * was malformed, so retrying with another key would just fail identically.
 */
async function generateWithKey(
  key: string,
  payload: Record<string, unknown>
): Promise<{ ok: true; body: OpenRouterImageResponse } | { ok: false; retryable: boolean; message: string }> {
  let res: Response;
  try {
    res = await fetch(OPENROUTER_IMAGES_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "https://orcachatone.vercel.app",
        "X-Title": "OrcaChat",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(GENERATE_TIMEOUT_MS),
    });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    console.error(
      `[api/image] provider request failed:`,
      err instanceof Error ? `${err.name}: ${err.message}` : err
    );
    return {
      ok: false,
      retryable: true,
      message: timedOut
        ? "Image generation timed out. Please try again."
        : "Could not reach the image provider. Please try again.",
    };
  }

  const text = await res.text().catch(() => "");

  if (!res.ok) {
    // Visitors only ever see a generic message, so the actual reason has to
    // land in the server log — otherwise a bad key, an empty balance and a
    // provider outage are indistinguishable from the outside.
    console.error(
      `[api/image] provider responded ${res.status} ${res.statusText}: ${text.slice(0, 500)}`
    );

    // 402 is account-wide (out of credits), so every other key would fail the
    // same way. Stop on the first one and say something actionable rather than
    // burning the whole chain and blaming a transient outage.
    if (res.status === 402) {
      return {
        ok: false,
        retryable: false,
        message:
          "Image generation is unavailable: the image provider account has no credits.",
      };
    }

    const retryable = res.status === 401 || res.status === 429 || res.status >= 500;
    return {
      ok: false,
      retryable,
      message: retryable
        ? "The image provider is temporarily unavailable. Please try again."
        : `Image request rejected (${res.status}).`,
    };
  }

  try {
    return { ok: true, body: JSON.parse(text) as OpenRouterImageResponse };
  } catch {
    return { ok: false, retryable: false, message: "Image provider returned an unreadable response." };
  }
}

// Report the budget without spending any, so the panel can render "1 of 2
// left today" the moment it opens rather than only after a generation.
export async function GET(req: NextRequest) {
  const tz = tzOffsetFrom(req);
  const token = getClientToken(req);

  const burst = await burstLimiter.check(token);
  if (!burst.allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(burst.retryAfterMs / 1000)) } }
    );
  }

  const quota = await readDailyQuota({
    scope: "imguser",
    identifier: token,
    limit: IMAGE_DAILY_LIMIT,
    tzOffsetMinutes: tz,
  });

  return NextResponse.json({
    model: IMAGE_MODEL,
    dailyLimit: IMAGE_DAILY_LIMIT,
    remaining: quota.remaining,
    used: quota.used,
    resetAt: quota.resetAt,
    configured: sharedKeys().length > 0,
  });
}

export async function POST(req: NextRequest) {
  const token = getClientToken(req);
  const ip = resolvedClientIp(req);

  const burst = await burstLimiter.check(token);
  if (!burst.allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(burst.retryAfterMs / 1000)) } }
    );
  }

  let body: { prompt?: unknown; aspectRatio?: unknown; format?: unknown; tzOffset?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const tzMinutes = tzOffsetFrom(req, body.tzOffset);

  const prompt = cleanPrompt(body.prompt);
  if (prompt.length < 3) {
    return NextResponse.json(
      { error: "Please describe the image you want (at least a few words)." },
      { status: 400 }
    );
  }

  const format = parseOutputFormat(body.format);
  const aspectRatio = parseAspectRatio(body.aspectRatio);

  const keys = sharedKeys();
  if (keys.length === 0) {
    return NextResponse.json(
      { error: "Image generation is not configured on this server." },
      { status: 503 }
    );
  }

  // Spend from both counters before calling out, so a burst of parallel
  // requests can't all pass the check against the same pre-increment value.
  const userQuota = await claimDailyQuota({
    scope: "imguser",
    identifier: token,
    limit: IMAGE_DAILY_LIMIT,
    tzOffsetMinutes: tzMinutes,
  });
  if (!userQuota.allowed) {
    return NextResponse.json(
      {
        error: `You have used all ${IMAGE_DAILY_LIMIT} images for today. Your next image is available at midnight.`,
        remaining: 0,
        limit: IMAGE_DAILY_LIMIT,
        resetAt: userQuota.resetAt,
      },
      { status: 429 }
    );
  }

  // A second, coarser limit keyed on the caller's IP. The per-visitor token
  // lives in localStorage and is trivial to rotate, so without this one
  // origin could mint unlimited fresh budgets. Skipped when the IP can't be
  // resolved, otherwise every visitor on the deployment would share a bucket.
  let ipQuota = null;
  if (ip) {
    ipQuota = await claimDailyQuota({
      scope: "imgip",
      identifier: ip,
      limit: IMAGE_IP_DAILY_LIMIT,
      tzOffsetMinutes: tzMinutes,
    });
    if (!ipQuota.allowed) {
      await refundDailyQuota({ scope: "imguser", identifier: token, tzOffsetMinutes: tzMinutes });
      return NextResponse.json(
        {
          error: "Image generation from this network has reached its daily limit. Please try again after midnight.",
          remaining: 0,
          limit: IMAGE_DAILY_LIMIT,
          resetAt: userQuota.resetAt,
        },
        { status: 429 }
      );
    }
  }

  const payload: Record<string, unknown> = {
    model: IMAGE_MODEL,
    prompt,
    n: 1,
    output_format: format,
    aspect_ratio: aspectRatio,
  };

  let lastMessage = "Image generation failed. Please try again.";

  for (const key of keys) {
    const result = await generateWithKey(key, payload);

    if (result.ok) {
      const first = result.body.data?.[0];
      const providerError = result.body.error;
      if (providerError) {
        lastMessage =
          typeof providerError === "string"
            ? sanitizeErrorMessage(providerError)
            : sanitizeErrorMessage(providerError.message || lastMessage);
        console.error(`[api/image] provider returned 200 with an error body: ${lastMessage}`);
        // A 200 carrying an error body is still a failure for this key; try
        // the next one in case this key is the problem.
        continue;
      }
      if (!first?.b64_json && !first?.url) {
        lastMessage = "Image provider returned no image. Please try again.";
        break;
      }

      // Prefer inline bytes. Fall back to the CDN URL only if the provider
      // gave us nothing but a link.
      if (first.b64_json) {
        const mime = MIME[format];
        return NextResponse.json({
          image: `data:${mime};base64,${first.b64_json}`,
          bytes: Math.round((first.b64_json.length * 3) / 4),
          prompt,
          aspectRatio,
          format,
          remaining: userQuota.remaining,
          limit: userQuota.limit,
          resetAt: userQuota.resetAt,
        });
      }

      return NextResponse.json({
        image: first.url,
        bytes: 0,
        prompt,
        aspectRatio,
        format,
        remaining: userQuota.remaining,
        limit: userQuota.limit,
        resetAt: userQuota.resetAt,
      });
    }

    lastMessage = result.message;
    // A malformed request will fail the same way on every key, so stop early.
    if (!result.retryable) break;
  }

  // Nothing was generated, so hand both credits back rather than charging the
  // visitor for our outage.
  await refundDailyQuota({ scope: "imguser", identifier: token, tzOffsetMinutes: tzMinutes });
  if (ip) {
    await refundDailyQuota({ scope: "imgip", identifier: ip, tzOffsetMinutes: tzMinutes });
  }

  console.error("❌ Image generation failed:", lastMessage);
  return NextResponse.json({ error: lastMessage }, { status: 502 });
}

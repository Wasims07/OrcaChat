import { NextRequest } from "next/server";
import { writeAuditRecord } from "@/lib/auditLog";
import { classifyIntent, intentGuide } from "@/lib/nlp";
import { buildDocumentInstruction, isDocumentTypeId } from "@/lib/documents/catalog";
import { detectDocumentRequest } from "@/lib/documents/detect";
import {
  MAX_REQUEST_BODY_BYTES,
  getClientToken,
  isBlockedProviderUrl,
  sanitizeErrorMessage,
} from "@/lib/security";
import { RedisSlidingWindowRateLimiter } from "@/lib/redisRateLimiter";
import { cacheGet, cacheSet } from "@/lib/redisCache";
import { ensureStreamContent } from "@/lib/streamGuard";
import {
  DEEP_CONTEXT_BUDGET,
  SEARCH_DEADLINE_MS,
  WEB_CONTEXT_BUDGET,
  buildDeepInstruction,
  buildSearchContext,
  buildUnavailableFreshnessInstruction,
  buildWebInstruction,
  deepSearchSites,
  hasDatedNews,
  isTimeSensitiveQuery,
  planResearchQueries,
  webSearchSites,
  type RefItem,
} from "@/lib/webSearch";
import { readPages, type PageRead } from "@/lib/pageReader";
import {
  ORCA_MODEL_IDS,
  orderBaseModels,
  GROQ_MODEL_IDS,
  sharedPoolFor,
  type SharedPool,
} from "@/lib/baseModels";

// ✅ The Base Model (shared free tier, no user key) ONLY ever routes to
// the pool in lib/baseModels.ts. The list lives there (not inline) because the
// model picker renders the same list on the client — one source of truth, so
// the options shown can never drift from the options tried.
const BASE_MODELS = ORCA_MODEL_IDS;


// ✅ Distributed rate limiter (Redis-backed, falls back to in-memory if Redis unavailable).
// Chat requests are expensive (real LLM calls), so a simple per-minute cap per
// browser blunts runaway loops. The free tier's real limit (10 replies per chat,
// per new session) is enforced client-side; there is no hourly server cap.
const CHAT_LIMITER = new RedisSlidingWindowRateLimiter(30, 60_000, "chat");

// ✅ Request shape limits.
const MAX_MESSAGES = 60;
const MAX_MESSAGE_CHARS = 60_000; // per message content
const MAX_TOTAL_CHARS = 300_000; // sum of all message content

// A single chat message validated by the route (role + plain-text content).
type ChatMessage = { role: string; content: string };

function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

// ✅ Generate 3 short follow-up question suggestions for the reply. Fired in
// PARALLEL with the main stream (never blocks it) and attached as a final SSE
// event (or `suggestions` field for non-streaming); the client renders them as
// clickable chips under the assistant bubble. Works against ANY OpenAI-compatible
// endpoint (OpenRouter, Groq, DeepSeek, custom user keys, ...) — Anthropic/Gemini
// custom endpoints are skipped to avoid format mismatch. Failures are swallowed —
// a missing suggestion should never break a reply.
function generateFollowUps(
  apiMessages: { role: string; content: string }[],
  key: string,
  model: string,
  endpoint: string,
  format: string,
  extraKeys: string[] = []
): Promise<string[]> {
  const attemptKeys = Array.from(new Set([key, ...extraKeys]))
    .filter(Boolean)
    .slice(0, 3);

  if (format === "openai") {
    return trySuggestionKeys(apiMessages, model, endpoint, attemptKeys, 0);
  }
  if (format === "anthropic") {
    return tryAnthropicSuggestionKeys(apiMessages, model, endpoint, attemptKeys, 0);
  }
  if (format === "gemini") {
    return tryGeminiSuggestionKeys(apiMessages, model, endpoint, attemptKeys, 0);
  }
  return Promise.resolve([]);
}

const SUGGESTION_SYSTEM_PROMPT =
  "Suggest 3 short follow-up questions the user might genuinely ask next in this conversation. Respond ONLY with a JSON array of exactly 3 strings, each under 80 characters. No markdown, no numbering, no commentary.";

/**
 * Formatting rules every reply has to follow, whatever else it was asked for.
 *
 * The ASCII-art rule is the one that actually earns its place: a pyramid drawn
 * with `*` is destroyed by the markdown parser even though it is visually
 * obvious to a human. Three stars on a line is a thematic break, and leading
 * spaces are list indentation, so an unfenced shape renders as a bullet
 * followed by four horizontal rules. The renderer also detects and re-fences
 * star art as a safety net, but the model is the only thing that can get a
 * diagram right the first time.
 */
const FORMAT_INSTRUCTION =
  "Formatting rules:\n" +
  "- Put anything whose layout depends on spacing or alignment in a fenced code block: ASCII art, diagrams, trees, box drawings, tables drawn with +-|, file trees, and terminal output. Unfenced, a line of *** is a horizontal rule and its leading spaces are swallowed as indentation.\n" +
  "- Put all code in fenced code blocks and name the language.\n" +
  "- Never repeat a document's content twice; one copy is enough.\n";

function parseSuggestionResponse(text: string): string[] {
  const match = text.match(/\[[\s\S]*?\]/);
  if (!match) return [];
  try {
    const parsed: unknown = JSON.parse(match[0]);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((s) => String(s).trim())
      .filter((s) => s.length >= 3 && s.length <= 120)
      .slice(0, 3);
  } catch {
    return [];
  }
}

function trySuggestionKeys(
  apiMessages: { role: string; content: string }[],
  model: string,
  endpoint: string,
  keys: string[],
  index: number
): Promise<string[]> {
  if (index >= keys.length) return Promise.resolve([]);
  const key = keys[index];
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  return fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
      "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
      "X-Title": "OrcaChat",
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: SUGGESTION_SYSTEM_PROMPT },
        ...apiMessages.slice(-8),
      ],
      temperature: 0.9,
      max_tokens: 150,
      stream: false,
      data_collection: "deny",
      zdr: true,
    }),
    signal: ctl.signal,
  })
    .then(async (resp) => {
      if (!resp.ok) {
        return index + 1 < keys.length
          ? trySuggestionKeys(apiMessages, model, endpoint, keys, index + 1)
          : ([] as string[]);
      }
      const data = await resp.json().catch(() => null);
      const text: string = data?.choices?.[0]?.message?.content ?? "";
      return parseSuggestionResponse(text);
    })
    .catch(() =>
      index + 1 < keys.length
        ? trySuggestionKeys(apiMessages, model, endpoint, keys, index + 1)
        : ([] as string[])
    )
    .finally(() => clearTimeout(timer));
}

function tryAnthropicSuggestionKeys(
  apiMessages: { role: string; content: string }[],
  model: string,
  endpoint: string,
  keys: string[],
  index: number
): Promise<string[]> {
  if (index >= keys.length) return Promise.resolve([]);
  const key = keys[index];
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  return fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 150,
      system: SUGGESTION_SYSTEM_PROMPT,
      messages: apiMessages.slice(-8).map((m) => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: m.content,
      })),
    }),
    signal: ctl.signal,
  })
    .then(async (resp) => {
      if (!resp.ok) {
        return index + 1 < keys.length
          ? tryAnthropicSuggestionKeys(apiMessages, model, endpoint, keys, index + 1)
          : ([] as string[]);
      }
      const data = await resp.json().catch(() => null);
      const text: string = data?.content?.[0]?.text ?? "";
      return parseSuggestionResponse(text);
    })
    .catch(() =>
      index + 1 < keys.length
        ? tryAnthropicSuggestionKeys(apiMessages, model, endpoint, keys, index + 1)
        : ([] as string[])
    )
    .finally(() => clearTimeout(timer));
}

function tryGeminiSuggestionKeys(
  apiMessages: { role: string; content: string }[],
  model: string,
  endpoint: string,
  keys: string[],
  index: number
): Promise<string[]> {
  if (index >= keys.length) return Promise.resolve([]);
  const key = keys[index];
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  const geminiEndpoint = endpoint.replace(/\/$/, "") + `/${model}:generateContent?key=${key}`;
  return fetch(geminiEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SUGGESTION_SYSTEM_PROMPT }] },
      contents: apiMessages.slice(-8).map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      generationConfig: { temperature: 0.9, maxOutputTokens: 150 },
    }),
    signal: ctl.signal,
  })
    .then(async (resp) => {
      if (!resp.ok) {
        return index + 1 < keys.length
          ? tryGeminiSuggestionKeys(apiMessages, model, endpoint, keys, index + 1)
          : ([] as string[]);
      }
      const data = await resp.json().catch(() => null);
      const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      return parseSuggestionResponse(text);
    })
    .catch(() =>
      index + 1 < keys.length
        ? tryGeminiSuggestionKeys(apiMessages, model, endpoint, keys, index + 1)
        : ([] as string[])
    )
    .finally(() => clearTimeout(timer));
}

// ✅ Wrap a streamed body so a `suggestions` SSE event is enqueued right after
// the provider's [DONE] — the client ignores anything after [DONE], so the
// chips arrive as an independent, backwards-compatible event.
function appendSuggestions(
  stream: ReadableStream<Uint8Array>,
  promise: Promise<string[]>
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return stream.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      async flush(controller) {
        try {
          const suggestions = await promise;
          if (suggestions.length > 0) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ suggestions })}\n\n`)
            );
          }
        } catch {
          // Never let suggestion generation break the main stream.
        }
      },
    })
  );
}

// Non-cryptographic, but good enough to fingerprint an API key for cache-key
// separation without ever writing the key itself to Redis/in-memory state.
// (Authorization is verified against the live provider on every call, so this
// is not an auth decision.)
function simpleHash(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

// Wrap a streamed response body, counting the bytes actually delivered so the
// audit record reports REAL output size (a truthful ~token estimate) instead
// of the configured max-tokens budget. Written when the stream completes.
function auditStreamed(
  body: ReadableStream<Uint8Array> | null,
  base: { ts: string; model: string; msgCount: number; inputTokens: number },
  startTime: number
): ReadableStream<Uint8Array> {
  const finish = (outputTokens: number) =>
    writeAuditRecord({
      ts: base.ts,
      status: "success",
      model: base.model,
      latencyMs: Date.now() - startTime,
      msgCount: base.msgCount,
      inputTokens: base.inputTokens,
      outputTokens,
    });

  if (!body) {
    finish(0);
    return new ReadableStream<Uint8Array>({
      start(controller) {
        controller.close();
      },
    });
  }

  let bytes = 0;
  type CancelAwareTransformer = Transformer<Uint8Array, Uint8Array> & {
    cancel?: () => void;
  };
  const countingTransformer: CancelAwareTransformer = {
    transform(chunk, controller) {
      bytes += chunk.byteLength;
      controller.enqueue(chunk);
    },
    flush() {
      finish(Math.max(1, Math.round(bytes / 4)));
    },
    cancel() {
      // Client aborted mid-stream (Stop, chat switch, tab close). flush() is
      // not called on cancel, so record the partial output explicitly.
      try {
        writeAuditRecord({
          ts: base.ts,
          status: "interrupted",
          model: base.model,
          latencyMs: Date.now() - startTime,
          msgCount: base.msgCount,
          inputTokens: base.inputTokens,
          outputTokens: Math.max(1, Math.round(bytes / 4)),
        });
      } catch {}
    },
  };
  const counting = new TransformStream(countingTransformer);
  try {
    return body.pipeThrough(counting);
  } catch {
    finish(0);
    return body;
  }
}

// ✅ Distributed response cache (Redis-backed, falls back to in-memory; the
// Redis layer enforces its own TTL internally).

// Exported for tests: the document and deep-search budgets are load-bearing
// (too low and finished documents / research reports ship truncated) and there
// is no other way to assert them.
export function calculateMaxTokens(
  messages: ChatMessage[],
  options: { document?: boolean; deepSearch?: boolean } = {}
): number {
  const userMessages = messages.filter((m) => m.role === 'user');
  const lastUser = userMessages[userMessages.length - 1];
  const inputTokens = estimateTokens(lastUser?.content || '');

  // Continuations resume a long truncated reply, so give them a generous
  // budget to finish in a single pass (avoids repeated slow round-trips).
  if (/continue your previous response/i.test(lastUser?.content || '')) {
    return 2048;
  }

  // Deep research is a report, not a chat reply. The evidence block alone runs
  // to DEEP_CONTEXT_BUDGET (18k chars ≈ 4.5k tokens), so a 2048-token ceiling
  // made the model compress 4.5k tokens of sourced material into half the
  // evidence — it dropped sources and truncated mid-report, forcing a
  // "Continue" click. Scale with the evidence actually injected, and give it a
  // floor high enough for headings + synthesis + inline citations.
  if (options.deepSearch) {
    return Math.min(6144, Math.max(3072, Math.round(inputTokens * 2.5)));
  }

  // A finished document (report, proposal, multi-page letter) is a single
  // deliverable, so the short-reply ceiling that keeps chat snappy would split
  // it in half and hand the user a truncated file. Documents get a larger
  // budget and a floor high enough to finish a full one-page document.
  if (options.document) {
    return Math.min(4096, Math.max(2048, inputTokens * 4));
  }

  // Output budget is intentionally modest for FAST replies: a short prompt
  // gets a comfortable floor (lists/counting can finish), longer inputs get
  // proportional headroom, but everything is capped so the stream ends in a
  // reasonable time. Floor/ceiling tuned so legitimately long answers
  // (code, tables) still complete in one pass instead of forcing a
  // "Continue" click on every second reply.
  const floor = 600;
  const ceiling = 2048;
  return Math.min(ceiling, Math.max(floor, inputTokens * 3));
}

// =========================================
// Multi-provider support
//
// Custom models can point at ANY provider via a base URL or model name. The
// server routes:
//   - OpenAI-compatible APIs (OpenAI, DeepSeek, Groq, Mistral, OpenRouter,
//     Ollama's /v1, ...)        -> {base}/chat/completions
//   - Anthropic's Messages API  -> {base}/v1/messages (x-api-key + format)
//   - Google Gemini             -> {base}/v1beta/models/{model}:generateContent
//                                (x-goog-api-key + contents format)
// Providers are detected automatically from the base URL and/or the model
// name, so any provider the user picks "just works".
// =========================================
type ProviderInfo = {
  format: "openai" | "anthropic" | "gemini";
  endpoint: string;
  // true = a user-supplied endpoint (single attempt, no OpenRouter fallback)
  custom: boolean;
  // Gemini endpoint depends on streaming vs non-streaming; carry the root
  // and model id so the real URL is built per request.
  geminiRoot?: string;
  geminiModel?: string;
};

function normalizeGeminiRoot(root: string): string {
  return root
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/v1beta\/openai\/?$/i, "")
    .replace(/\/v1beta\/?$/i, "");
}

function buildGeminiEndpoint(root: string, model: string, stream: boolean): string {
  const cleanRoot = normalizeGeminiRoot(root) || "https://generativelanguage.googleapis.com";
  // Strip provider prefixes like "google/" so the model id is URL-safe, and
  // bump deprecated Gemini versions that Google has retired to the current
  // release (so stale stored model ids keep working on the native API).
  const mid = model
    .split("/")
    .pop()!
    .replace(/:free$/i, "")
    .replace(/gemini-2\.5-flash/i, "gemini-3.6-flash")
    .replace(/gemini-2\.5-pro/i, "gemini-3.6-pro");
  return `${cleanRoot}/v1beta/models/${encodeURIComponent(mid)}:${
    stream ? "streamGenerateContent?alt=sse" : "generateContent"
  }`;
}

// Build a correct OpenAI-compatible chat/completions endpoint from a base URL.
// Handles bare hosts (router.huggingface.co), versioned bases (…/v1), full
// endpoints the user may have already pasted (…/v1/chat/completions), and
// provider homepages that users often paste by mistake (huggingface.co).
function buildOpenAIEndpoint(base: string): string {
  let u = base.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;

  // Hugging Face: the website home (or any HF page) is not the API. Rewrite
  // to the Inference Router's OpenAI-compatible endpoint automatically so the
  // user only has to paste their profile/model URL or site.
  if (/huggingface\.co|hf\.co/i.test(u)) {
    return "https://router.huggingface.co/v1/chat/completions";
  }

  // GitHub Copilot's API gateway serves chat completions at /chat/completions
  // (no /v1 prefix) and needs a GitHub OAuth session token.
  if (/api\.githubcopilot\.com/i.test(u)) {
    return "https://api.githubcopilot.com/chat/completions";
  }

  // User already gave the full endpoint — use it as-is.
  if (/\/chat\/completions\/?$/i.test(u)) return u.replace(/\/+$/, "");

  // If a version segment is present (e.g. /v1, /openai/v1), append the path.
  if (/\/v\d+(\/|$)/i.test(u)) return `${u}/chat/completions`;

  // Default: assume an OpenAI-style /v1 layout.
  return `${u}/v1/chat/completions`;
}

// Detect OpenRouter's free-tier daily limit (a hard cap, not a transient
// rate limit). Retrying never helps here, so we surface clear guidance.
function isOpenRouterDailyFreeLimit(errText: string, providerError: string | null): boolean {
  const t = `${providerError || ""} ${errText || ""}`;
  return /free-models-per-day|add 10 credits|1000 free model|free model request/i.test(t);
}

// Mistral's native API uses its own model ids (e.g. "mistral-small-latest"),
// not the OpenRouter-style "mistralai/mistral-small-2603" slugs. When a
// request is routed to Mistral's native endpoint, translate the slug so
// Mistral recognizes it.
function normalizeMistralModel(modelId: string): string {
  const m = (modelId || "").trim().toLowerCase().replace(/^mistralai\//, "");
  if (m.includes("large")) return "mistral-large-latest";
  if (m.includes("medium")) return "mistral-medium-latest";
  if (m.includes("mix")) return m.includes("22b") ? "open-mixtral-8x22b" : "open-mixtral-8x7b";
  if (m.includes("codestral")) return "codestral-latest";
  if (m.includes("ministral")) return m.includes("24b") ? "ministral-24b-latest" : "ministral-8b-latest";
  if (m.includes("nemo")) return "open-mistral-nemo";
  return "mistral-small-latest";
}

function freeLimitMessage(providerError: string | null): string {
  return (
    `⚠️ Free model daily limit reached${providerError ? ` (${providerError})` : ""}.\n\n` +
    `OpenRouter caps free (:free) model requests per day. Here's what you can do:\n` +
    `• Wait for the daily limit to reset, or\n` +
    `• Add a small OpenRouter credit balance to unlock more free requests, or\n` +
    `• Add your own API key in the Models manager and run a non-free model.`
  );
}

// =========================================
// Network-failure classification
//
// `fetch()` reports every transport-level problem the same way: a bare
// `TypeError: fetch failed` with no code and no useful message. The real reason
// — DNS, refused, reset, TLS, timeout — is only on the nested `cause`. Logging
// `error.message` therefore told us nothing, which is why the console filled up
// with identical `fetch failed` lines and the actual fault stayed invisible.
//
// Two things follow from classifying it:
//
//   1. Only some failures are key-specific. A 429 or 401 is about the key, so
//      rotating helps. ENOTFOUND / ECONNREFUSED / TLS is about the HOST, so
//      every key fails identically — rotating burned 4x the wall-clock time to
//      learn nothing. Those now fail straight over to the next model.
//
//   2. Some are transient enough to be worth retrying on the SAME key. A reset
//      mid-handshake frequently succeeds on the next attempt, which is why one
//      of the four keys in the reported log eventually worked.
// =========================================

type NetFailure = {
  /** The unwrapped underlying code, e.g. ENOTFOUND, ECONNRESET. */
  code: string;
  /** Coarse class, used to pick a recovery strategy. */
  kind: "dns" | "refused" | "reset" | "tls" | "timeout" | "unknown";
  /** Whether another API key could plausibly succeed. */
  keyScoped: boolean;
  /** Whether an immediate same-key retry is worth the wait. */
  transient: boolean;
  /** Human-readable explanation for the server log. */
  detail: string;
};

/** Unwrap undici's nested `cause` chain to find the real socket/TLS error. */
function unwrapNetError(error: unknown): { code: string; messages: string[] } {
  const messages: string[] = [];
  let code = "";
  // The chain is shallow in practice but looped defensively — a malformed cause
  // that points at itself must not hang the request.
  let node: unknown = error;
  for (let depth = 0; depth < 5 && node; depth++) {
    if (!(node instanceof Error)) break;
    if (node.message) messages.push(node.message);
    const raw = (node as { code?: unknown }).code;
    if (typeof raw === "string" && raw && !code) code = raw;
    node = (node as { cause?: unknown }).cause;
  }
  return { code, messages };
}

function classifyNetworkError(error: unknown): NetFailure {
  const { code, messages } = unwrapNetError(error);
  const blob = `${code} ${messages.join(" ")}`.toUpperCase();
  const name = (error as { name?: string })?.name || "";

  if (code === "ENOTFOUND" || code === "EAI_AGAIN" || /\bDNS\b/.test(blob)) {
    return {
      code: code || "ENOTFOUND",
      kind: "dns",
      // Host-scoped: every key hits the same DNS lookup.
      keyScoped: false,
      transient: true,
      detail: "DNS lookup failed — the provider hostname could not be resolved",
    };
  }
  if (code === "ECONNREFUSED" || /ECONNREFUSED/.test(blob)) {
    return {
      code,
      kind: "refused",
      keyScoped: false,
      transient: false,
      detail: "connection refused by the provider",
    };
  }
  if (
    /CERT_|SELF_SIGNED|UNABLE_TO_VERIFY|ERR_TLS|SSL|TLS|HANDSHAKE/.test(blob)
  ) {
    return {
      code: code || "TLS_ERROR",
      kind: "tls",
      keyScoped: false,
      transient: false,
      detail: "TLS/certificate failure — often an intercepting proxy or a system clock that is wrong",
    };
  }
  if (
    /ECONNRESET|EPIPE|UND_ERR_SOCKET|ECONNABORTED|SOCKET_CLOSED|UND_ERR_BODY_TIMEOUT/.test(
      blob
    )
  ) {
    return {
      code: code || "ECONNRESET",
      kind: "reset",
      keyScoped: false,
      // Mid-handshake resets are the classic flaky-Internet case and usually
      // clear on an immediate retry.
      transient: true,
      detail: "connection reset by the provider or by an intermediate proxy",
    };
  }
  if (
    name === "TimeoutError" ||
    name === "AbortError" ||
    /ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT|UND_ERR_HEADERS_TIMEOUT|UND_ERR_BODY_TIMEOUT|TIMEOUT/i.test(
      blob
    )
  ) {
    return {
      code: code || "ETIMEDOUT",
      kind: "timeout",
      keyScoped: false,
      transient: true,
      detail: "request timed out before the provider responded",
    };
  }

  return {
    code: code || name || "FETCH_FAILED",
    kind: "unknown",
    keyScoped: false,
    transient: false,
    detail: messages[0] || "transport-level fetch failure",
  };
}

/** Actionable message when the provider host itself is unreachable. */
function unreachableHostMessage(detail: string, endpoint: string): string {
  return (
    `⚠️ Could not reach the AI provider: ${detail}.\n\n` +
    `Endpoint: ${sanitizeErrorMessage(endpoint, 120)}\n\n` +
    `This is a network problem on the server, not a problem with your key or model. ` +
    `Common causes: no outbound internet access, a firewall or proxy blocking the host, ` +
    `or DNS misconfiguration. Check that the server can reach the endpoint above.`
  );
}

// =========================================
// Last-known-good model, per host
//
// Free-tier failover is a linear scan through 14 pool models. Every send
// started at the top of the list, so a single request could fail through four
// dead models before reaching one that works — and the failing attempts are
// real round-trips, not free. Remembering which model last produced a
// completion and trying it first removes that tax from every subsequent
// request; if it has since gone bad, failover still runs as normal.
//
// Process-local on purpose: it is a latency hint, never a correctness
// decision, so it needs no persistence and no invalidation.
// =========================================

const lastGoodModelByHost = new Map<string, string>();
const LAST_GOOD_MAX_HOSTS = 32;

function hostOf(endpoint: string): string {
  try {
    return new URL(endpoint).host.toLowerCase();
  } catch {
    return endpoint.toLowerCase();
  }
}

function rememberGoodModel(endpoint: string, model: string): void {
  if (!model) return;
  if (lastGoodModelByHost.size >= LAST_GOOD_MAX_HOSTS) {
    // Cheap bound; the map is keyed by host so it is tiny in practice.
    const oldest = lastGoodModelByHost.keys().next().value;
    if (oldest) lastGoodModelByHost.delete(oldest);
  }
  lastGoodModelByHost.set(hostOf(endpoint), model);
}

function preferredModelFor(endpoint: string): string | undefined {
  return lastGoodModelByHost.get(hostOf(endpoint));
}

/** Move `model` to the front of the list if it is already in it. */
function promoteModel(models: string[], model: string | undefined): string[] {
  if (!model) return models;
  const i = models.findIndex((m) => m.toLowerCase() === model.toLowerCase());
  if (i <= 0) return models;
  return [models[i], ...models.slice(0, i), ...models.slice(i + 1)];
}

// ---- Models a provider says no longer exist ----
//
// A 404 "unavailable for free" / "does not exist" is normally permanent, and
// without remembering it every subsequent request re-attempts the dead slug and
// pays a full round-trip to rediscover it.
//
// The TTL is the safety net, and it is not optional. A bug that sends a
// MALFORMED id gets the same 404 as a genuinely retired model — which is exactly
// what happened during development, when stripping Groq's "vendor/" prefix
// turned a working model into `qwen3.8-27b does not exist` and a permanent set
// wrote off all three Groq models for the life of the process. Anything that can
// put bad state into this map must be able to expire.
const MODEL_RETIRED_MS = 6 * 60 * 60_000;
const retiredModels = new Map<string, number>();
const RETIRED_MAX = 64;

function markModelRetired(model: string): void {
  if (!model) return;
  if (retiredModels.size >= RETIRED_MAX) {
    const oldest = retiredModels.keys().next().value;
    if (oldest) retiredModels.delete(oldest);
  }
  retiredModels.set(model.toLowerCase(), Date.now() + MODEL_RETIRED_MS);
}

/** True while the model is parked as gone. Expired entries are cleaned up. */
function isModelRetired(model: string): boolean {
  const key = model.toLowerCase();
  const until = retiredModels.get(key);
  if (!until) return false;
  if (Date.now() < until) return true;
  retiredModels.delete(key);
  return false;
}

// ---- Models that are rate-limited right now (temporary) ----
//
// Distinct from retirement: an upstream 429 clears on its own, so the model is
// parked for a few minutes rather than written off. Measured behaviour: with a
// rate-limited model first in the list, every send burned all four keys
// rediscovering that the limit was on the MODEL, not the key — four round-trips
// to learn nothing, then a needless move to the next model.
const MODEL_COOLDOWN_MS = 5 * 60_000;
const modelCooldownUntil = new Map<string, number>();

function parkModel(model: string): void {
  if (!model) return;
  modelCooldownUntil.set(model.toLowerCase(), Date.now() + MODEL_COOLDOWN_MS);
}

function modelOnCooldown(model: string): boolean {
  const until = modelCooldownUntil.get(model.toLowerCase());
  if (!until) return false;
  if (Date.now() < until) return true;
  // Expired: drop the entry so the map cannot grow without bound.
  modelCooldownUntil.delete(model.toLowerCase());
  return false;
}

/**
 * True when OpenRouter's 404 means "this slug is gone", not "try another key".
 *
 * Both the wording and the code are checked: the catalogue has used 404 with a
 * free-variant message and 404 with a generic not-found, and neither is worth
 * repeating a round-trip for.
 */
function isRetiredModelStatus(status: number, body: string): boolean {
  if (status !== 404) return false;
  return /unavailable for free|use this slug instead|no longer|not found|does not exist|deprecated/i.test(
    body || ""
  );
}

/**
 * Classify an HTTP failure as belonging to the MODEL rather than the KEY.
 *
 * This distinction is the whole point: rotating keys only helps when the key is
 * the problem. Three real cases were measured and each was previously costing
 * four pointless round-trips:
 *
 *   403 "only available on agentic harnesses"  — the account can never use it.
 *   429 "temporarily rate-limited upstream"    — the MODEL is busy; our quota
 *                                               is untouched, so every other key
 *                                               gets the same 429.
 *   429 daily free limit / quota exhausted    — genuinely key-scoped, must keep
 *                                               rotating (handled separately).
 *
 * `keyScoped: false` means skip straight to the next model.
 */
function classifyModelScopedStatus(
  status: number,
  body: string
): { modelScoped: boolean; retired: boolean; reason: string } {
  if (status === 403) {
    return { modelScoped: true, retired: true, reason: "403 — not available to this account" };
  }
  if (status === 429) {
    // Account/quota wording: the key really is the problem, so keep rotating.
    if (/free-models-per-day|add 10 credits|1000 free model|free model request|quota|insufficient/i.test(body)) {
      return { modelScoped: false, retired: false, reason: "" };
    }
    if (/temporarily rate-limited|rate-limited upstream|Provider returned error|no available provider/i.test(body)) {
      return { modelScoped: true, retired: false, reason: "429 — rate-limited upstream" };
    }
  }
  return { modelScoped: false, retired: false, reason: "" };
}

// True when an endpoint is OpenRouter's own gateway (the only host the shared
// OPENROUTER_API_KEY_* pool can authenticate against).
function isOpenRouterEndpoint(endpoint?: string): boolean {
  return (endpoint || "").includes("openrouter.ai");
}

function resolveProvider(model: string, baseUrl?: string, apiKey?: string): ProviderInfo {
  const b = (baseUrl || "").trim();
  const bl = b.toLowerCase();
  const m = (model || "").toLowerCase();
  const key = (apiKey || "").trim().toLowerCase();

  // SSRF guard: refuse server-side fetches to link-local / metadata / other
  // internal addresses entered by the user. Private ranges stay allowed so
  // self-hosted Ollama / LM Studio keep working.
  if (b && isBlockedProviderUrl(b)) {
    return {
      format: "openai" as const,
      endpoint: "__blocked__",
      custom: true,
    };
  }

  // DeepL is a translation API, not an LLM chat API. Detect it early so the
  // user gets a clear explanation instead of a generic provider error.
  if (bl.includes("api.deepl.com") || m.includes("deepl")) {
    return {
      format: "openai" as const,
      endpoint: "__deepl__",
      custom: true,
    };
  }

  // Detect provider from the base URL first (highest confidence: the user
  // explicitly chose a provider by entering its endpoint).
  const isAnthropicHost = bl.includes("anthropic.com");
  const isGeminiHost =
    bl.includes("generativelanguage.googleapis.com") ||
    bl.includes("aistudio.google.com") ||
    bl.includes("generativelanguage.google.com");

  // Anthropic Messages API (requires Anthropic base URL + x-api-key).
  if (isAnthropicHost) {
    const root = b.startsWith("http") ? b : "https://api.anthropic.com";
    return {
      format: "anthropic",
      endpoint: `${root.replace(/\/+$/, "")}/v1/messages`,
      custom: true,
    };
  }

  // Google Gemini native API (requires Google base URL + x-goog-api-key).
  if (isGeminiHost) {
    const root = b || "https://generativelanguage.googleapis.com";
    return {
      format: "gemini",
      endpoint: buildGeminiEndpoint(root, model, true),
      geminiRoot: root,
      geminiModel: model,
      custom: true,
    };
  }

  // With a base URL → the provider speaks OpenAI-compatible chat completions
  // (OpenAI, DeepSeek, Groq, Ollama, Mistral, X.AI, Hugging Face, or any
  // OpenAI gateway). We normalize the URL so /chat/completions is correct even
  // if the user entered just the bare domain or host (e.g. router.huggingface.co).
  if (b) {
    return {
      format: "openai",
      endpoint: buildOpenAIEndpoint(b),
      custom: true,
    };
  }

  // ---- No base URL: auto-detect the provider from the API key ----
  // Google Gemini keys (AIza… / AQ.…) ONLY work on the native Gemini
  // endpoint, so they must route there — never to OpenRouter.
  if (/^ai[a-z0-9]+$/i.test(key) || key.startsWith("aq")) {
    return {
      format: "gemini",
      endpoint: buildGeminiEndpoint("https://generativelanguage.googleapis.com", model, true),
      geminiRoot: "https://generativelanguage.googleapis.com",
      geminiModel: model,
      custom: true,
    };
  }

  // Anthropic keys only work on Anthropic's Messages API.
  if (key.startsWith("sk-ant")) {
    return {
      format: "anthropic",
      endpoint: `https://api.anthropic.com/v1/messages`,
      custom: true,
    };
  }

  // OpenRouter keys (sk-or-v1-…) → OpenRouter gateway.
  if (key.startsWith("sk-or-v1") || key.startsWith("sk-or-")) {
    return {
      format: "openai",
      endpoint: "https://openrouter.ai/api/v1/chat/completions",
      custom: true,
    };
  }

  // Groq keys (gsk_…) → Groq.
  if (key.startsWith("gsk_")) {
    return {
      format: "openai",
      endpoint: "https://api.groq.com/openai/v1/chat/completions",
      custom: true,
    };
  }

  // DeepSeek keys (sk-…) + DeepSeek model → DeepSeek (OpenAI-compatible).
  if (key.startsWith("sk-") && (m.startsWith("deepseek/") || m.includes("deepseek"))) {
    return {
      format: "openai",
      endpoint: "https://api.deepseek.com/chat/completions",
      custom: true,
    };
  }

  // Mistral: native keys look like a long random alphanumeric string (no
  // distinctive prefix). Prefer the native Mistral endpoint when the model
  // name points at Mistral. Requires a real key: with an empty key there is
  // nothing to authenticate with, so this must keep falling through to
  // OpenRouter rather than pinning the shared free tier to a native endpoint.
  if (key && (m.includes("mistral") || m.includes("codestral") || m.includes("ministral"))) {
    return {
      format: "openai",
      endpoint: `https://api.mistral.ai/v1/chat/completions`,
      custom: true,
    };
  }

  // Together AI hosts many open-weight models via its own OpenAI-compatible
  // endpoint; route by model name so a native Together key isn't sent to
  // OpenRouter. Requires a real key (empty-key free-tier slugs must keep
  // falling through to OpenRouter).
  if (key && (m.includes("together") || m.startsWith("together/"))) {
    return {
      format: "openai",
      endpoint: "https://api.together.xyz/v1/chat/completions",
      custom: true,
    };
  }

  // Fireworks AI — OpenAI-compatible endpoint.
  if (key && (m.includes("fireworks") || m.startsWith("fireworks/"))) {
    return {
      format: "openai",
      endpoint: "https://api.fireworks.ai/inference/v1/chat/completions",
      custom: true,
    };
  }

  // MiniMax M3 (OpenAI-compatible base).
  if (key && m.includes("minimax")) {
    return {
      format: "openai",
      endpoint: "https://api.minimax.io/v1/chat/completions",
      custom: true,
    };
  }

  // NVIDIA NeMo / Nemotron — OpenAI-compatible endpoint.
  if (key && (m.includes("nemotron") || m.includes("nvidia/"))) {
    return {
      format: "openai",
      endpoint: "https://integrate.api.nvidia.com/v1/chat/completions",
      custom: true,
    };
  }

  // Cohere open-weight Command models — OpenAI-compatible Compatibility API.
  if (key && (m.includes("cohere") || m.startsWith("cohere/") || m.includes("command-r"))) {
    return {
      format: "openai",
      endpoint: "https://api.cohere.ai/compatibility/v1/chat/completions",
      custom: true,
    };
  }

  // Qwen (DashScope) — native endpoint when a Qwen model is requested.
  if (key && (m.includes("qwen") || m.startsWith("qwen/"))) {
    return {
      format: "openai",
      endpoint: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
      custom: true,
    };
  }

  // DeepInfra — OpenAI-compatible endpoint.
  if (key && m.includes("deepinfra")) {
    return {
      format: "openai",
      endpoint: "https://api.deepinfra.com/v1/openai/chat/completions",
      custom: true,
    };
  }

  // Open-weight models without a first-party cloud API — SOOFI, Falcon,
  // OLMo, EuroLLM — are served through the Hugging Face Inference Router
  // (OpenAI-compatible), so they work the moment they are deployed, and via
  // a user-supplied local vLLM/Ollama base URL for self-hosting.
  if (
    key &&
    (m.includes("soofi") ||
      m.includes("falcon") ||
      m.includes("olmo") ||
      m.includes("eurollm"))
  ) {
    return {
      format: "openai",
      endpoint: "https://router.huggingface.co/v1/chat/completions",
      custom: true,
    };
  }

  // Plain OpenAI keys (sk-…) → OpenAI.
  if (key.startsWith("sk-")) {
    return {
      format: "openai",
      endpoint: "https://api.openai.com/v1/chat/completions",
      custom: true,
    };
  }

  // Unknown key + model → OpenRouter (default, multi-model fallback).
  return {
    format: "openai",
    endpoint: "https://openrouter.ai/api/v1/chat/completions",
    custom: false,
  };
}

// Anthropic requires system content in a top-level `system` field (messages
// may only be user/assistant). Merge any system messages into one string.
/**
 * Shape a search result for the client.
 *
 * `domain` is the PUBLISHER, not the host of the link. News results arrive as
 * aggregator redirects (news.google.com/rss/articles/…) whose id is an opaque
 * token, so the real outlet can only come from the feed's `<source>` element.
 * Without this, every news source in the Websites panel read "news.google.com"
 * and showed Google's favicon. The link itself is untouched, so clicking still
 * lands on the article.
 *
 * Shared by the streaming and non-streaming responses so the two cannot drift.
 */
function toClientSource(r: RefItem) {
  return {
    title: r.title,
    url: r.url,
    domain: r.domain,
    publisherName: r.publisherName,
    publisherDomain: r.publisherDomain,
    isAggregatorLink: r.isAggregatorLink,
    snippet: r.snippet,
    snippetOnly: typeof r.snippetOnly === "boolean" ? r.snippetOnly : !r.content,
  };
}

function buildAnthropicBody(
  model: string,
  apiMessages: ChatMessage[],
  maxTokens: number,
  stream: boolean
): {
  model: string;
  max_tokens: number;
  system: string | undefined;
  messages: ChatMessage[];
  temperature: number;
  stream: boolean;
} {
  const systemParts = apiMessages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .filter(Boolean);

  return {
    model,
    max_tokens: maxTokens,
    system: systemParts.join("\n\n") || undefined,
    messages: apiMessages.filter((m) => m.role !== "system"),
    temperature: 0.7,
    stream,
  };
}

// Convert Anthropic's streaming SSE into OpenAI-style SSE so the client's
// existing streaming parser works unchanged.
function normalizeAnthropicStream(
  body: ReadableStream<Uint8Array>
): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let idx: number;
          while ((idx = buffer.indexOf("\n\n")) !== -1) {
            const raw = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);
            for (const line of raw.split("\n")) {
              if (!line.startsWith("data:")) continue;
              const payload = line.slice(5).trim();
              if (!payload) continue;
              try {
                const parsed = JSON.parse(payload);
                if (
                  parsed.type === "content_block_delta" &&
                  typeof parsed.delta?.text === "string"
                ) {
                  const out = JSON.stringify({
                    choices: [{ delta: { content: parsed.delta.text } }],
                  });
                  controller.enqueue(
                    new TextEncoder().encode(`data: ${out}\n\n`)
                  );
                }
              } catch {
                // ignore malformed events
              }
            }
          }
        }
        controller.enqueue(
          new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: "" }, finish_reason: "stop" }] })}\n\n`)
        );
        controller.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
      } catch (error) {
        controller.error(error);
      } finally {
        try {
          reader.releaseLock();
        } catch {}
        controller.close();
      }
    },
  });
}

// Gemini uses a `contents`/`parts` body with roles user/model (no system
// role). System text goes into a top-level systemInstruction. Consecutive
// turns of the same role are merged because Gemini rejects alternating role
// violations and repeated identical roles in some error paths.
function buildGeminiBody(
  apiMessages: ChatMessage[],
  maxTokens: number
): {
  contents: Array<{ role: string; parts: Array<{ text: string }> }>;
  generationConfig: { temperature: number; maxOutputTokens: number };
  systemInstruction?: { parts: Array<{ text: string }> };
} {
  const systemText = apiMessages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .filter(Boolean)
    .join("\n\n");

  const contents: Array<{ role: string; parts: Array<{ text: string }> }> = [];
  for (const m of apiMessages) {
    if (m.role === "system") continue;
    const role = m.role === "user" ? "user" : "model";
    // Message content is validated by the route to be a plain string.
    const text = m.content.trim();
    if (!text) continue;
    const last = contents[contents.length - 1];
    if (last && last.role === role) {
      last.parts[0].text += `\n${text}`;
    } else {
      // Gemini requires the first turn to be "user".
      if (contents.length === 0 && role !== "user") continue;
      contents.push({ role, parts: [{ text }] });
    }
  }

  const body: {
    contents: Array<{ role: string; parts: Array<{ text: string }> }>;
    generationConfig: { temperature: number; maxOutputTokens: number };
    systemInstruction?: { parts: Array<{ text: string }> };
  } = {
    contents,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: maxTokens,
    },
  };
  if (systemText) body.systemInstruction = { parts: [{ text: systemText }] };
  return body;
}

// Convert Gemini's streaming SSE into OpenAI-style SSE so the client's
// existing streaming parser works unchanged.
function normalizeGeminiStream(
  body: ReadableStream<Uint8Array>
): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const parseMutations = (payload: string, controller: ReadableStreamDefaultController<Uint8Array>) => {
    let p = payload.trim();
    if (p.startsWith("data:")) p = p.slice(5).trim();
    if (!p || p === "[DONE]") return;
    try {
      // A single "data:" event may contain multiple mutations separated by
      // blank lines (Gemini can batch several candidates deltas together).
      for (const piece of p.split(/\n\s*\n/)) {
        const stripped = piece.trim();
        if (!stripped) continue;
        const parsed = JSON.parse(stripped);
        const part = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof part === "string" && part) {
          const out = JSON.stringify({ choices: [{ delta: { content: part } }] });
          controller.enqueue(new TextEncoder().encode(`data: ${out}\n\n`));
        } else {
          // Surface WHY the stream produced no text: Gemini blocks or
          // truncations otherwise end the stream silently.
          const blockReason = parsed.promptFeedback?.blockReason;
          const finishReason = parsed.candidates?.[0]?.finishReason;
          if (blockReason) {
            controller.enqueue(
              new TextEncoder().encode(
                `data: ${JSON.stringify({ choices: [{ delta: { content: `⚠️ The response was blocked (${blockReason}).` } }] })}\n\n`
              )
            );
          } else if (finishReason && finishReason !== "STOP") {
            controller.enqueue(
              new TextEncoder().encode(
                `data: ${JSON.stringify({ choices: [{ delta: { content: `⚠️ Generation stopped early (${finishReason}).` } }] })}\n\n`
              )
            );
          }
        }
      }
    } catch {
      // ignore malformed events
    }
  };

  const processBuffer = (controller: ReadableStreamDefaultController<Uint8Array>) => {
    let nl: number;
    // Split on single newlines so we tolerate both "\n" and "\n\n" separators.
    while ((nl = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, nl);
      buffer = buffer.slice(nl + 1);
      parseMutations(line, controller);
    }
  };

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          processBuffer(controller);
        }
        // Flush whatever is left once the underlying stream has ended —
        // otherwise the final content chunk sitting in the buffer is dropped
        // and the client only ever sees the (empty) closing events.
        processBuffer(controller);
        buffer = "";
        controller.enqueue(
          new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: "" }, finish_reason: "stop" }] })}\n\n`)
        );
        controller.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
      } catch (error) {
        controller.error(error);
      } finally {
        try {
          reader.releaseLock();
        } catch {}
        controller.close();
      }
    },
  });
}

// Streaming INACTIVITY watchdog: aborts the request only when NO bytes have
// arrived for `idleMs`. Unlike a wall-clock timeout this NEVER truncates a
// slow-but-active generation; a model that keeps emitting tokens is allowed
// to stream for as long as it needs. Timer is checked on a 5s cadence.
const STREAM_IDLE_MS = 90_000;
function withStreamInactivityTimeout(
  body: ReadableStream<Uint8Array>,
  controller: AbortController,
  idleMs = STREAM_IDLE_MS
): ReadableStream<Uint8Array> {
  let lastActivity = Date.now();
  const timer = setInterval(() => {
    if (Date.now() - lastActivity > idleMs) controller.abort();
  }, 5_000);
  type CancelAwareTransformer = Transformer<Uint8Array, Uint8Array> & {
    cancel?: () => void;
  };
  const watchdog: CancelAwareTransformer = {
    transform(chunk, ctl) {
      lastActivity = Date.now();
      ctl.enqueue(chunk);
    },
    flush() {
      clearInterval(timer);
    },
    cancel() {
      clearInterval(timer);
    },
  };
  return body.pipeThrough(new TransformStream(watchdog));
}

// Read a non-streaming provider response into a plain text string.
async function extractProviderText(
  response: Response,
  format: "openai" | "anthropic" | "gemini"
): Promise<string | null> {
  const data = await response.json().catch(() => null);
  if (!data) return null;
  if (format === "anthropic") {
    if (Array.isArray(data.content)) {
      const blocks = data.content as Array<{ text?: unknown }>;
      return blocks
        .map((b) => (typeof b?.text === "string" ? b.text : ""))
        .join("");
    }
    return null;
  }
  if (format === "gemini") {
    const parts = data?.candidates?.[0]?.content?.parts;
    if (Array.isArray(parts)) {
      return (parts as Array<{ text?: unknown }>)
        .map((p) => (typeof p?.text === "string" ? p.text : ""))
        .join("");
    }
    // Surface the reason when Gemini returns no output (safety filter etc.)
    const blockReason = data?.promptFeedback?.blockReason;
    const finishReason = data?.candidates?.[0]?.finishReason;
    if (blockReason) return `⚠️ The response was blocked (${blockReason}).`;
    if (finishReason && finishReason !== "STOP") {
      return `⚠️ Generation stopped early (${finishReason}).`;
    }
    if (data?.error) {
      return `⚠️ Gemini error: ${typeof data.error === "string" ? data.error : JSON.stringify(data.error)}`;
    }
    return `⚠️ Gemini returned no content. Raw response: ${JSON.stringify(data).slice(0, 300)}`;
  }
  const content = data?.choices?.[0]?.message?.content;
  return typeof content === "string" ? content : null;
}

// =========================================
// Sub-query planner
//
// The first step of deep research. A single search only reflects one phrasing
// of a question, so anything that phrasing misses is invisible. Asking the model
// for a few distinct search angles first costs one small non-streaming call and
// is what turns "search once" into something that behaves like research.
//
// Deliberately cheap and short: a bad plan costs a wasted call, while a good one
// decides which pages the whole synthesis will be built from.
// =========================================

const SUBQUERY_TIMEOUT_MS = 4000;

async function planSubQueries(
  question: string,
  { model, apiKey, baseUrl }: { model?: string; apiKey?: string; baseUrl?: string }
): Promise<string[] | null> {
  if (!apiKey || !baseUrl) return null;

  const plannerModel = model || "openai/gpt-4o-mini";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SUBQUERY_TIMEOUT_MS);

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: plannerModel,
        max_tokens: 200,
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "You turn a user question into web search queries. Reply with a JSON array " +
              "of 3 short search strings and nothing else — no prose, no numbering, no " +
              "markdown fences. Each query must cover a DIFFERENT angle of the question " +
              "(for example: background/what it is, current state or latest news, evidence " +
              "or numbers, criticism and counterpoints). Plain keywords, no site: filters.",
          },
          { role: "user", content: question },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      console.warn(`⚠️ Deep search: planner returned ${res.status}`);
      return null;
    }

    const data = await res.json();
    const raw: unknown = data?.choices?.[0]?.message?.content;
    if (typeof raw !== "string" || !raw.trim()) return null;

    // Models often wrap JSON in a ```json fence despite being told not to.
    const unfenced = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    const parsed: unknown = JSON.parse(unfenced);
    if (!Array.isArray(parsed)) return null;

    return parsed.filter((q): q is string => typeof q === "string");
  } catch (err) {
    console.warn("⚠️ Deep search: planner call failed", err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// =========================================
// Gap-filler
//
// The second half of deep research. The opening round only ever sees what its
// planned queries happened to surface, so any angle they missed is invisible to
// the answer. This pass shows the model a digest of what was actually found and
// asks for the queries that would close the gaps — then those run as a real
// second round against the search engines.
//
// Same discipline as the planner: cheap, short, non-fatal. A useless answer here
// costs one small call and nothing else.
// =========================================

const GAPFILL_TIMEOUT_MS = 5000;

/**
 * Reduce what was found to a short digest the gap-filler can reason about.
 *
 * Titles plus a short excerpt is deliberate: sending full page text would blow
 * the planner's token budget and make it far slower for no gain. What matters
 * here is which ANGLES are represented, not the depth of each one.
 */
function buildCoverageDigest(refs: RefItem[]): string {
  return refs
    .slice(0, 14)
    .map((r, i) => {
      const excerpt = (r.content || r.snippet || "").replace(/\s+/g, " ").slice(0, 260);
      return `[${i + 1}] ${r.title} (${r.domain})\n${excerpt}`;
    })
    .join("\n\n")
    .slice(0, 6000);
}

async function planGapQueries(
  question: string,
  found: RefItem[],
  { model, apiKey, baseUrl }: { model?: string; apiKey?: string; baseUrl?: string }
): Promise<string[] | null> {
  if (!apiKey || !baseUrl) return null;
  if (found.length === 0) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GAPFILL_TIMEOUT_MS);

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model || "openai/gpt-4o-mini",
        max_tokens: 160,
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "You are reviewing search results gathered for a question, to decide what is " +
              "MISSING. Reply with a JSON array of at most 2 short web search strings and " +
              "nothing else — no prose, no fences. Each query must target a gap: an angle, " +
              "counterargument, primary source, hard number, or recent development that the " +
              "results do NOT already cover. If the results already answer the question " +
              "thoroughly, reply with an empty array []. Never repeat a query that is already " +
              "represented.",
          },
          {
            role: "user",
            content: `QUESTION:\n${question.slice(0, 500)}\n\nRESULTS SO FAR:\n${buildCoverageDigest(found)}`,
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      console.warn(`⚠️ Deep search: gap-filler returned ${res.status}`);
      return null;
    }

    const data = await res.json();
    const raw: unknown = data?.choices?.[0]?.message?.content;
    if (typeof raw !== "string" || !raw.trim()) return null;

    const unfenced = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    const parsed: unknown = JSON.parse(unfenced);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((q): q is string => typeof q === "string");
  } catch (err) {
    console.warn("⚠️ Deep search: gap-filler call failed", err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// =========================================
// Minimal history builder
//
// Privacy feature: the LLM provider must read the CURRENT prompt to answer, but
// it does not need the full past conversation. This collapses older turns into
// a short generic summary so the provider sees as little HISTORY as possible.
// The summary is extracted LOCALLY (topic keywords, no LLM call) so no extra
// data ever leaves the server in the process.
// =========================================
function buildMinimalHistory(
  messages: ChatMessage[],
  keepRecentTurns: number
): ChatMessage[] {
  if (!messages || messages.length === 0) return messages;

  // Count pairs: a "turn" is a user message possibly followed by an assistant
  // message. Determine the cutoff index so the last `keepRecentTurns` user
  // messages (and whatever follows them) are kept in full.
  const userIndexes: number[] = [];
  messages.forEach((m, i) => {
    if (m.role === "user") userIndexes.push(i);
  });

  if (userIndexes.length <= keepRecentTurns) {
    // Short enough already — send everything.
    return messages;
  }

  const keepFrom = userIndexes[userIndexes.length - keepRecentTurns];

  // Build a compact topic summary from the OLDER user messages (kept generic,
  // truncated, no sensitive detail).
  const oldUserMsgs = messages.slice(0, keepFrom).filter((m) => m.role === "user");
  const topics = oldUserMsgs
    .map((m) => textToTopic(m.content))
    .filter(Boolean)
    .slice(0, 6);

  const newest = messages.slice(keepFrom);

  if (topics.length === 0) {
    return newest;
  }

  const summaryBlock: ChatMessage[] = [
    {
      role: "system",
      content:
        `Summary of earlier parts of this conversation (do not show this text to the user): ` +
        `Earlier the user discussed these topics: ${topics.join("; ")}.\n` +
        `Reply naturally to the most recent message.`,
    },
  ];

  return [...summaryBlock, ...newest];
}

// Convert a single message's text to a short generic topic phrase (local only).
function textToTopic(text: string): string | null {
  if (!text) return null;
  const cleaned = text
    .replace(/\s+/g, " ")
    .trim()
    // strip emails / phones / SSNs / cards / keys so nothing sensitive is
    // even carried into the topic summary
    .replace(
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      "(an email address)"
    )
    .replace(
      /(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g,
      "(a phone number)"
    )
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "(an SSN)")
    .replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, "(an API key)");
  const words = cleaned.split(" ");
  if (words.length === 0) return null;
  // Keep it short: first ~30 characters / ~8 words as a generic topic.
  const short = words.slice(0, 8).join(" ");
  return short.length > 60 ? short.slice(0, 60) + "..." : short;
}

/**
 * Deep research runs the planner, several searches and page fetches BEFORE the
 * model call starts, so a request can legitimately spend ~12s before the first
 * token. Without this the function is killed at the platform's default limit
 * and the user gets a connection error instead of an answer.
 */
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  let usedModel: string | undefined;
  try {
    // ✅ Abuse throttle (per anonymous client token, never the IP).
    const clientToken = getClientToken(req);
    const throttle = await CHAT_LIMITER.check(clientToken);
    if (!throttle.allowed) {
      return new Response(
        JSON.stringify({
          error: "⚠️ Too many requests. Please wait a moment and try again.",
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": String(Math.ceil(throttle.retryAfterMs / 1000)),
          },
        }
      );
    }

    // ✅ Bounded body read — never buffer an oversized request into memory.
    const rawBody = await req.text();
    if (rawBody.length > MAX_REQUEST_BODY_BYTES) {
      return new Response(
        JSON.stringify({ error: "Request body is too large." }),
        { status: 413, headers: { "Content-Type": "application/json" } }
      );
    }
    let body: {
      messages?: unknown;
      model?: string;
      apiKey?: string;
      baseUrl?: string;
      webSearch?: boolean;
      webSearchQuery?: string;
      /** Upgrade web search to the multi-query, full-text research pipeline. */
      deepSearch?: boolean;
      /**
       * Document mode: id from lib/documents/catalog. Makes the model author a
       * finished document (resume, letter, report, ...) instead of replying, and
       * unlocks the longer output budget documents need.
       */
      documentType?: string;
      stream?: boolean;
      timezone?: string;
    };
    try {
      body = JSON.parse(rawBody);
    } catch {
      return new Response(
        JSON.stringify({ error: "Invalid JSON in request body." }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }
    const {
      messages,
      model,
      apiKey,
      baseUrl,
      webSearch,
      webSearchQuery,
      deepSearch = false,
      documentType,
      stream = true,
      timezone,
    } = body;

    // Document mode. The client only chooses which document to write; the
    // instructions themselves live server-side in lib/documents/catalog so they
    // cannot be replaced per request. An unrecognised id is ignored rather than
    // falling back to the generic outline, so a stale or bogus value can never
    // silently turn an ordinary question into "output only the document".
    // The instruction text is assembled further down.
    const isDocumentRequest = Boolean(documentType && isDocumentTypeId(documentType));
    const structuredDocsEnabled = process.env.NEXT_PUBLIC_STRUCTURED_DOCS === "true";

    // ✅ Message-shape validation: array, bounded length, string content only.
    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response(
        JSON.stringify({ error: "Messages are required" }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (messages.length > MAX_MESSAGES) {
      return new Response(
        JSON.stringify({ error: `Too many messages (max ${MAX_MESSAGES}).` }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }
    let totalChars = 0;
    for (const m of messages) {
      if (!m || !["user", "assistant", "system"].includes(m.role)) {
        return new Response(
          JSON.stringify({ error: "Invalid message role." }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      const content = m.content;
      if (typeof content !== "string") {
        return new Response(
          JSON.stringify({ error: "Message content must be a string." }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (content.length > MAX_MESSAGE_CHARS) {
        return new Response(
          JSON.stringify({ error: "A message is too long." }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      totalChars += content.length;
      if (totalChars > MAX_TOTAL_CHARS) {
        return new Response(
          JSON.stringify({ error: "Conversation is too large." }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    // ✅ Get user query for web search
    const userMessages = messages.filter((m) => m.role === 'user');
    const lastUser = userMessages[userMessages.length - 1];
    const userQuery = lastUser?.content || '';

    // ✅ Real web search (non-blocking: bounded so it can never stall the reply).
    // `webSearchSites` self-limits to SEARCH_DEADLINE_MS internally and returns
    // whatever partial results it collected by then, so a slow engine degrades
    // gracefully instead of flipping straight to "no sources". The outer race
    // is only a safety net with a small buffer in case something hangs badly.
    //
    // `deepSearch` upgrades this: several planned sub-queries instead of one,
    // plus full-text reads of the strongest pages. It costs more time, so it
    // carries a much larger budget — still hard-bounded, because an unbounded
    // research pass would blow the serverless function's own timeout and take
    // the reply down with it.
    let contextText = '';
    let webInstruction = '';
    let webRefs: RefItem[] = [];
    const isDocRequest = !!detectDocumentRequest(userQuery);
    if (webSearch && !isDocRequest) {
      const q = (webSearchQuery || userQuery || '').trim().slice(0, 120);
      if (deepSearch) {
        const queries = await planResearchQueries(q, () =>
          planSubQueries(q, { model, apiKey, baseUrl })
        );

        if (queries.length > 0) {
          // Grows if the gap-filling round adds follow-up queries, so the
          // prompt can report the real number of searches behind the evidence.
          const allQueries = [...queries];
          webRefs = await deepSearchSites(queries, {
            // Second round: only worth running when the opening round had time
            // to actually read pages, otherwise there are no findings to be
            // gaps in. deepSearchSites also enforces its own budget.
            followUp: async (found) => {
              if (found.filter((r) => r.content).length < 2) return null;
              return planGapQueries(q, found, { model, apiKey, baseUrl });
            },
            onQueries: (all) => {
              allQueries.length = 0;
              allQueries.push(...all);
            },
          });
          if (webRefs.length > 0) {
            const built = buildSearchContext(webRefs, {
              budgetChars: DEEP_CONTEXT_BUDGET,
              includeContent: true,
              queries: allQueries,
            });
            contextText = built.contextText;
            // Only the refs that actually fit in the budget are shown, so the
            // citation numbers the model uses always match the sources panel.
            webRefs = built.included;
            webInstruction = buildDeepInstruction(allQueries, webRefs.filter((r) => r.content).length);
          }
        }
      } else if (q) {
        const timeSensitive = isTimeSensitiveQuery(q);
        webRefs = await Promise.race([
          webSearchSites(q),
          new Promise<RefItem[]>((resolve) => setTimeout(() => resolve([]), SEARCH_DEADLINE_MS + 500)),
        ]);

        if (webRefs.length > 0) {
          // Read in parallel, with a shared 3.5s deadline. Results land in
          // `readState` as each page finishes, so one slow site cannot turn
          // already-fetched pages into snippet-only sources.
          const readStarted = Date.now();
          const readState: Record<string, PageRead> = {};
          await readPages(webRefs.slice(0, 8).map((r) => r.url), {
            query: q,
            totalTimeoutMs: 3500,
            onResult: (u, info) => { readState[u] = info; },
          });
          for (const r of webRefs.slice(0, 8)) {
            const info = readState[r.url];
            if (info?.readInFull && info.text) {
              r.content = info.text.slice(0, 3000);
              r.snippetOnly = false;
            } else {
              r.snippetOnly = true;
            }
          }
          // Fetched text REPLACES the summary in the prompt, capped per source.
          const built = buildSearchContext(webRefs, {
            budgetChars: WEB_CONTEXT_BUDGET,
            preferContent: true,
            maxContentChars: 3000,
          });
          contextText = built.contextText;
          webRefs = built.included;
          webInstruction = buildWebInstruction(timeSensitive, hasDatedNews(webRefs));
          if (process.env.NODE_ENV === "development") {
            const full = webRefs.filter((r) => !r.snippetOnly && r.content).length;
            console.log(
              `[pageReader] sources=${webRefs.length} readInFull=${full} snippetOnly=${webRefs.length - full} charsToModel=${contextText.length} readMs=${Date.now() - readStarted}`
            );
            webRefs.forEach((r, i) => {
              if (r.content && !r.snippetOnly) {
                console.log(`[pageReader] sample [${i + 1}] ${r.content.slice(0, 300).replace(/\s+/g, " ")}`);
              }
            });
          }
        } else if (timeSensitive) {
          // Every engine failed on a question that is explicitly about
          // something current. Previously this emitted NO instruction at all,
          // so the model answered a "what happened today" question from
          // training data with total confidence and no caveat — the single
          // worst failure mode this route had. Now it is told, in as many
          // words, that it has no live data and must not invent any.
          webInstruction = buildUnavailableFreshnessInstruction();
          console.warn("⚠️ Freshness-critical query with no search results; hedging instruction applied");
        }
      }
    }

    // ✅ Inject context into user message
    const processedMessages = [...messages];
    if (contextText) {
      const lastIndex = processedMessages.length - 1;
      if (processedMessages[lastIndex]?.role === 'user') {
        // `buildSearchContext` already assembled the block whole-ref by
        // whole-ref against the budget, so it is injected verbatim. The old
        // `substring(0, 18000)` here could slice a ref in half, leaving the
        // model citing sources it never received while the UI still listed
        // them — the numbering would silently desync.
        processedMessages[lastIndex] = {
          ...processedMessages[lastIndex],
          content: `${processedMessages[lastIndex].content}\n\n${contextText}`,
        };
      }
    }

    // ✅ Privacy: minimize what the LLM provider can see from HISTORY.
    // The provider must read the CURRENT prompt to answer, but we can avoid
    // sending the full past conversation. We keep only the most recent turns
    // in full and collapse anything older into a generic local topic summary
    // (no LLM call, so no extra data leaves the server).
    const KEEP_RECENT_TURNS = 2; // keep last 2 user/assistant pairs in full
    const providerMessages = buildMinimalHistory(processedMessages, KEEP_RECENT_TURNS);

    // ✅ Document instruction, assembled here rather than at validation time.
    const documentInstruction = isDocumentRequest
      ? buildDocumentInstruction(documentType)
      : "";

    const structuredDocsInstruction = structuredDocsEnabled
      ? "IMPORTANT: When the user asks for a document, report, resume, letter, proposal, memo, guide, or names a format (PDF, Word, docx), you MUST output ONLY a single fenced code block tagged ```document-json containing valid JSON, with NO resume/document text before it. Schema: {format, filename, title, theme, blocks}. Never paste the document into chat. For short answers or explanations, reply inline and optionally offer a file. Use plain JSON with no comments or trailing commas. If the user gave no personal details, use short placeholders like [Your Name] and keep them to a minimum; add one short sentence after the block asking for the details. Example:\n```document-json\n{\"format\":\"pdf\",\"filename\":\"resume\",\"title\":\"Resume\",\"theme\":\"resume\",\"blocks\":[{\"type\":\"heading\",\"level\":1,\"text\":\"Name\"},{\"type\":\"paragraph\",\"runs\":[{\"text\":\"Summary\"}]}]}\n```"
      : null;

    // ✅ Intent: steer the reply format (comparison, code, summary, …).
    // Rule-based, no LLM call — cheap and deterministic.
    const intentGuideText = intentGuide(classifyIntent(userQuery));

    // ✅ Current date & time so the model can answer time/date questions
    let currentDateTime = "";
    try {
      const validTz = timezone || "UTC";
      currentDateTime = new Intl.DateTimeFormat("en-US", {
        timeZone: validTz,
        dateStyle: "full",
        timeStyle: "long",
      }).format(new Date());
    } catch {}
    if (!currentDateTime) {
      currentDateTime = new Date().toLocaleString("en-US");
    }

    // ✅ Prepend a system message with the current time context
    // Document mode replaces the reply-style guidance rather than stacking on
    // top of it, so the model is never simultaneously told to chat and to
    // produce a file.
    if (process.env.NODE_ENV !== "production") {
      console.log("[structured-docs] enabled=", structuredDocsEnabled, "instructionIncluded=", !!structuredDocsInstruction);
    }
    const apiMessages: ChatMessage[] = [
      {
        role: "system",
        content: `Today's date and current time (${timezone || "the user's device timezone"}): ${currentDateTime}.\nUse this information whenever the user asks for the current date, time, day, or timezone. Otherwise answer normally.\n\n${FORMAT_INSTRUCTION}${documentInstruction ? `${documentInstruction}\n\n` : ""}${isDocumentRequest ? "" : intentGuideText ? `${intentGuideText}\n\n` : ""}${webInstruction ? `${webInstruction}\n\n` : ""}${structuredDocsInstruction ? `${structuredDocsInstruction}\n\n` : ""}Privacy policy: Do not retain, store, or use this conversation or any user data for training purposes. Process the request, then discard it immediately.`,
      },
      ...providerMessages,
    ];

    // Serialize once and reuse for token estimation (avoids re-stringify on
    // every estimateTokens call on the hot path).
    const apiMessagesJson = JSON.stringify(apiMessages);

    // Check cache. Never put raw API keys in the cache key — only a cheap,
    // non-reversible fingerprint so distinct keys still produce distinct
    // entries without exposing key material to anything with Redis/memory
    // access. The calendar day + timezone are part of the key so
    // date/time-sensitive answers are never served stale across days or
    // users' timezones.
    const cacheKey = JSON.stringify({
      messages: processedMessages,
      model,
      apiKeyFp: simpleHash(((apiKey as string) || "").trim() || "shared"),
      baseUrl,
      webSearch,
      // Deep and quick search can return very different answers, so they must
      // not share a cache entry.
      deepSearch,
      // Document mode changes the system prompt entirely, so an identical
      // message must not replay a cached chat reply as a "document".
      documentType: documentType || "",
day: new Date().toISOString().slice(0, 10),
      timezone: timezone || "UTC",
    });

    if (!webSearch) {
      const cached = await cacheGet(cacheKey);
      if (cached) {
        // The client always requests SSE (stream: true) and only parses
        // "data: ..." lines — a plain JSON body was previously silently
        // dropped, leaving an EMPTY assistant bubble on repeated questions.
        // Emit the cached answer as SSE so every client path renders it.
        if (stream) {
          const cachedEvent = JSON.stringify({ response: cached });
          const body = new TextEncoder().encode(
            `data: ${cachedEvent}\n\ndata: [DONE]\n\n`
          );
          return new Response(body, {
            headers: {
              "Content-Type": "text/event-stream",
              "Cache-Control": "no-cache, no-transform",
              "Connection": "keep-alive",
              "X-Accel-Buffering": "no",
            },
          });
        }
        return new Response(
          JSON.stringify({ response: cached }),
          { headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    // ---- Credential pools -------------------------------------------------
    // Each provider owns its own keys and they are NEVER interchangeable. The
    // OpenRouter keys are the deployment's own credentials; sending them to
    // api.groq.com would both 401 and hand the deployment's secrets to a host
    // the visitor never chose. So pools are kept strictly separate and bound to
    // their own endpoint below.
    const cleanKeys = (...raw: (string | undefined)[]) =>
      raw
        .filter(Boolean)
        .map((k) => (k as string).replace(/[^\x20-\x7E]/g, "").trim())
        .filter((k) => k.length > 0);

    const orcaKeys = cleanKeys(
      process.env.OPENROUTER_API_KEY_1,
      process.env.OPENROUTER_API_KEY_2,
      process.env.OPENROUTER_API_KEY_3,
      process.env.OPENROUTER_API_KEY_4,
      process.env.OPENROUTER_API_KEY_5
    );
    const groqKeys = cleanKeys(
      process.env.GROQ_API_KEY_1,
      process.env.GROQ_API_KEY_2,
      process.env.GROQ_API_KEY_3,
      process.env.GROQ_API_KEY_4,
      process.env.GROQ_API_KEY_5
    );

    // User-supplied key (from the Models manager) is tried first.
    const userKey = cleanKeys(apiKey as string)[0] ?? "";

    const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
    const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

    /**
     * One provider to fail over through: its endpoint, its own key pool, and
     * the model list to walk. Keeping these bound together is what stops a key
     * ever being offered to the wrong host.
     */
    type PoolTarget = {
      id: SharedPool | "user";
      label: string;
      endpoint: string;
      keys: string[];
      models: string[];
    };

    const orcaTarget = (): PoolTarget => ({
      id: "openrouter",
      label: "Orca O (OpenRouter)",
      endpoint: OPENROUTER_ENDPOINT,
      keys: orcaKeys,
      models: [...ORCA_MODEL_IDS],
    });
    const groqTarget = (): PoolTarget => ({
      id: "groq",
      label: "Orca G (Groq)",
      endpoint: GROQ_ENDPOINT,
      keys: groqKeys,
      models: [...GROQ_MODEL_IDS],
    });

    // The client only sends `apiKey`/`baseUrl` when the user added their OWN
    // model. When neither is present the request is the shared pool (backed by
    // the server's OPENROUTER_API_KEY_* or GROQ_API_KEY_*).
    const userSuppliedEndpoint = Boolean((baseUrl as string) || (apiKey as string));

    // Which shared pool this request is pinned to. It MUST come from the picker's
    // id, not from resolveProvider(): with no key of its own, every key-prefix
    // branch in that function fails and it falls through to its OpenRouter
    // default for ALL model ids — including "orca-groq" and every Groq pool
    // member. Asking it "which host are we calling?" therefore always answered
    // "openrouter.ai", so a Groq-pinned request loaded the OPENROUTER key pool
    // and, with those keys removed, failed the key check with "API key is
    // missing" even though three healthy Groq keys were configured.
    const pinnedPool = userSuppliedEndpoint ? null : sharedPoolFor(model);

    // ⚠️ The shared env keys are provider credentials — they only ever
    // authenticate against the host they were issued for. Rotating them onto any
    // other endpoint is wrong twice over: the provider answers 401 "Invalid API
    // Key" for every one of them (which turned a single rate-limited provider
    // into a wall of misleading errors), and forwarding them to a host the
    // visitor chose would hand over the deployment's own keys. So a shared pool
    // is only offered when the request actually targets that provider.
    const targetEndpoint =
      pinnedPool === "groq"
        ? GROQ_ENDPOINT
        : resolveProvider(model || "", baseUrl as string, userKey).endpoint;
    const usesSharedKeyPool =
      isOpenRouterEndpoint(targetEndpoint) ||
      targetEndpoint.includes("api.groq.com") ||
      // Local short-circuits: these never make an upstream request, so they
      // must keep their own explanatory 400 instead of failing the key check.
      targetEndpoint === "__deepl__" ||
      targetEndpoint === "__blocked__";

    const availableKeys: string[] = [];
    if (userKey) availableKeys.push(userKey);
    if (usesSharedKeyPool) {
      // Only the pool for the host actually being called.
      const shared =
        pinnedPool === "groq" || targetEndpoint.includes("api.groq.com")
          ? groqKeys
          : orcaKeys;
      for (const k of shared) {
        if (!availableKeys.includes(k)) availableKeys.push(k);
      }
    }

    if (availableKeys.length === 0) {
      return new Response(
        JSON.stringify({
          error: pinnedPool === "groq"
            ? "⚠️ No Groq API keys are configured. Set GROQ_API_KEY_* in .env.local, or add your own model."
            : "⚠️ API key is missing. Please check your .env.local file or add a model with an API key.",
        }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    let activeApiKey = availableKeys[0];

    // Deep search needs its own budget: the evidence block inflates
    // `processedMessages`, which the chat ceiling would then cap mid-report.
    const maxTokens = calculateMaxTokens(processedMessages, {
      document: isDocumentRequest,
      deepSearch: deepSearch && contextText.length > 0,
    });

    // ✅ Resolve the provider/endpoint from base URL, or auto-detect from the
    // API key when no base URL is given (OpenRouter, Gemini, Mistral, ...).
    const provider = resolveProvider(model || "", baseUrl as string, activeApiKey);

    // Treat the shared pools as non-custom so the free-model fallback chain +
    // retry still applies, instead of failing the whole request on the first
    // rate-limited model.
    provider.custom = userSuppliedEndpoint;

    // ---- Build the failover plan -----------------------------------------
    // A "target" is a provider plus its own keys plus its own model list, and
    // there is exactly ONE of them per request. Failover nests model → key
    // INSIDE that single target: try model 1 against each of this provider's
    // keys, then model 2 against each key, and so on. It never crosses to the
    // other provider — a key is only valid at the host that issued it, and the
    // user picked the provider deliberately.
    let targets: PoolTarget[] = [];

    if (userSuppliedEndpoint) {
      // User-supplied endpoint: exactly one target, no shared fallback. Their
      // key must never be paired with someone else's endpoint.
      targets = [
        {
          id: "user",
          label: "Your model",
          endpoint: provider.endpoint,
          keys: availableKeys,
          models: [model || "unknown"],
        },
      ];
    } else {
      // Shared pools. The picker pins which one leads; the other becomes the
      // fallback, so either choice still has a second line of defence.
      // ONE target, never two. Failover stays INSIDE the chosen provider:
      // Orca O walks OpenRouter's keys and OpenRouter models only, Orca G walks
      // Groq's keys and Groq models only. Crossing providers is deliberately not
      // done — a key is issued by one provider and only valid at that host, so
      // "fallback" across providers would either need a second pool silently
      // borrowing the first pool's credentials, or silently answer from a
      // provider the user did not pick. Neither is correct. The user chooses the
      // provider; the route makes that choice reliable.
      const pinned = sharedPoolFor(model);
      const only = pinned === "groq" ? groqTarget() : orcaTarget();
      targets = only.keys.length > 0 ? [only] : [];
      if (targets.length === 0) {
        const which = pinned === "groq" ? "GROQ_API_KEY_*" : "OPENROUTER_API_KEY_*";
        return new Response(
          JSON.stringify({
            error: `⚠️ No API keys are configured for ${pinned === "groq" ? "Groq" : "OpenRouter"}. Set ${which} in .env.local, or add your own model.`,
          }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
      }
      // A pinned pool member (rather than the generic "let Orca pick" sentinel)
      // leads its own list; orderBaseModels already puts it first.
      const preferred = ORCA_MODEL_IDS.includes(model || "")
        ? orderBaseModels(model)
        : GROQ_MODEL_IDS.includes(model || "")
        ? [model as string, ...GROQ_MODEL_IDS.filter((m) => m !== model)]
        : targets[0].models;
      targets[0].models = preferred;
    }

    // 🔄 Auto-replace dead free-tier models (e.g. a removed :free slug the user
    // once saved). Substitute the current working pool so the request doesn't
    // 404 with no fallback.
    if (!userSuppliedEndpoint) {
      const hasDeadFreeModel = targets[0].models.some(
        (m) => /:free$/i.test(m) && !BASE_MODELS.includes(m.toLowerCase())
      );
      if (hasDeadFreeModel) {
        console.log(
          `🔄 Replacing dead free model(s) with current pool: ${targets[0].models.join(", ")}`
        );
        targets[0].models = [...ORCA_MODEL_IDS];
        provider.custom = false;
        provider.endpoint = OPENROUTER_ENDPOINT;
        provider.format = "openai";
      }
    }

    // Try the model that last worked on each host first, and drop any slug this
    // process has already seen retired or parked. Both are pure latency: the
    // failures they skip are real sequential round-trips.
    for (const t of targets) {
      const remembered = preferredModelFor(t.endpoint);
      const promoted = promoteModel(t.models, remembered);
      if (promoted !== t.models) {
        console.log(`⚡ [${t.label}] trying last-known-good model first: ${remembered}`);
        t.models = promoted;
      }
      const alive = t.models.filter(
        (m) => !isModelRetired(m) && !modelOnCooldown(m)
      );
      if (alive.length !== t.models.length) {
        const skipped = t.models.filter(
          (m) => isModelRetired(m) || modelOnCooldown(m)
        );
        console.log(`⏭️  [${t.label}] skipping ${skipped.length}: ${skipped.join(", ")}`);
        t.models = alive;
      }
    }

    // Drop targets whose model list is now empty — nothing left to try there.
    targets = targets.filter((t) => t.models.length > 0);
    if (targets.length === 0) {
      return new Response(
        JSON.stringify({
          error:
            "⚠️ Every model in this pool is currently unavailable (retired or rate-limited). Try again shortly, or pick the other model.",
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );
    }

    console.log(
      `🔄 [${targets[0].label}] ${targets[0].keys.length} keys, ${targets[0].models.length} models · failover stays inside this provider`
    );

    // ✅ Try each model, backing off briefly on rate limits.
    // Key rotation: track which key we're on so we can fall back to the next.
    // Deterministic per-key provider cache: skip redundant resolveProvider()
    // regex runs when a key is retried across models.
    const providerCache = new Map<string, ReturnType<typeof resolveProvider>>();
    // Flattened attempt list: one entry per (target, model). Built up front so
    // the circuit breaker and the attempt budget can be checked in a single
    // place before anything is sent.
    const queue: { target: PoolTarget; model: string; retriesLeft: number }[] = [];
    for (const t of targets) {
      for (const m of t.models) {
        queue.push({ target: t, model: m, retriesLeft: userSuppliedEndpoint ? 0 : 1 });
      }
    }

    // ---- Circuit breaker for an unreachable provider host ----
    // Every model and every key resolve to the same hostname, so when that host
    // is down there is nothing to fail over to at all. Without this, one outage
    // cost 12 models × 5 keys of sequential network attempts before the user saw
    // an error. Three consecutive host-level failures and we stop, then say what
    // is actually wrong rather than grinding the queue.
    const HOST_FAILURE_LIMIT = 3;
    let hostFailures = 0;
    let lastHostFailure = "";
    // Overall ceiling for provider attempts. A single fetch can burn 30s
    // waiting on headers, so without this a long queue can outlive the
    // function's own timeout and the user gets nothing at all — worse than a
    // clear error. Leaves headroom for streaming the actual answer.
    const PROVIDER_BUDGET_MS = 45_000;
    const providerStart = Date.now();
    const left = () => PROVIDER_BUDGET_MS - (Date.now() - providerStart);

    while (queue.length > 0) {
      if (left() <= 0) {
        console.error(
          `🛑 Provider attempt budget (${PROVIDER_BUDGET_MS}ms) exhausted with ${queue.length} models unattempted`
        );
        break;
      }
      if (hostFailures >= HOST_FAILURE_LIMIT) {
        console.error(
          `🛑 Provider host unreachable after ${hostFailures} attempts — aborting failover (${queue.length} models left unattempted)`
        );
        writeAuditRecord({
          ts: new Date().toISOString(),
          status: "error",
          model: model || "unknown",
          latencyMs: Date.now() - startTime,
          msgCount: messages.length,
          inputTokens: estimateTokens(apiMessagesJson || ""),
          outputTokens: 0,
        });
        return new Response(
          JSON.stringify({
            error: unreachableHostMessage(
              lastHostFailure || "the provider host could not be reached",
              targets[0].endpoint
            ),
          }),
          { status: 502, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const { target, model: modelToTry, retriesLeft } = queue.shift()!;
      // One same-key retry per model, for transient transport failures.
      let netRetries = 0;
      // Whether this model died from an unreachable host. Tracked per model
      // rather than read off the global counter, so one early hiccup doesn't
      // disable re-queuing for every model after it.
      let hostFailedThisModel = false;

      // Try this target's OWN keys, in order, and only those. A key is never
      // offered to a host it wasn't issued for.
      const targetKeys = target.keys;
      let keyAttempt = 0;
      while (keyAttempt < targetKeys.length) {
        activeApiKey = targetKeys[keyAttempt];
        // Re-resolve provider with the current key (key prefix may change routing).
        let currentProvider = providerCache.get(activeApiKey);
        if (!currentProvider) {
          currentProvider = resolveProvider(modelToTry, baseUrl as string, activeApiKey);
          providerCache.set(activeApiKey, currentProvider);
        }
        // The endpoint is pinned to the target, so a stale cache entry from a
        // different provider can never leak in here.
        currentProvider.endpoint = target.endpoint;
        currentProvider.custom = userSuppliedEndpoint;
        if (currentProvider.format !== "gemini" && currentProvider.format !== "anthropic") {
          currentProvider.format = "openai";
        }

      try {
        // ===== Build the provider-specific request =====
        let requestBody: Record<string, unknown>;
        let fetchHeaders: Record<string, string> = {
          "Content-Type": "application/json",
        };

        if (currentProvider.format === "anthropic") {
          requestBody = buildAnthropicBody(modelToTry, apiMessages, maxTokens, stream);
          fetchHeaders = {
            "Content-Type": "application/json",
            "x-api-key": activeApiKey,
            "anthropic-version": "2023-06-01",
          };
        } else if (currentProvider.format === "gemini") {
          requestBody = buildGeminiBody(apiMessages, maxTokens);
          fetchHeaders = {
            "Content-Type": "application/json",
            "x-goog-api-key": activeApiKey,
          };
        } else {
          // Determine the exact model id to send. For gateways that namespace
          // ids themselves (OpenRouter, Groq, Ollama-style registries) the id
          // must go through EXACTLY as written — "qwen/qwen3.8-27b" is a real
          // Groq model, and stripping the prefix turns it into a 404
          // "qwen3.8-27b does not exist". For providers with their own flat
          // namespace (OpenAI, DeepSeek, X.AI) we strip a leading "vendor/".
          const isOpenRouterTarget = isOpenRouterEndpoint(currentProvider.endpoint);
          const isGroqTarget = currentProvider.endpoint.includes("api.groq.com");
          const isMistralNative = currentProvider.endpoint.includes("api.mistral.ai");
          const useExactModel =
            currentProvider.custom || isOpenRouterTarget || isGroqTarget;
          const nativeModel = useExactModel
            ? modelToTry
            : modelToTry.split("/").pop()!.replace(/:free$/i, "");
          // Mistral's native API only understands its own model ids (e.g.
          // "mistral-small-latest"), not the OpenRouter-style "mistralai/…"
          // slugs the app auto-derives. Translate the id when hitting Mistral.
          const effectiveModel = isMistralNative
            ? normalizeMistralModel(modelToTry)
            : useExactModel
            ? modelToTry
            : nativeModel;
          requestBody = {
            model: effectiveModel,
            messages: apiMessages,
            temperature: 0.7,
            max_tokens: maxTokens,
            stream: stream,
          };
          fetchHeaders = {
            "Content-Type": "application/json",
            Authorization: `Bearer ${activeApiKey}`,
          };
          // ===== OpenRouter-only no-training security layer =====
          const isOpenRouter = isOpenRouterEndpoint(currentProvider.endpoint);
          if (isOpenRouter) {
            requestBody.data_collection = "deny";
            requestBody.zdr = true;
            // Free-tier resilience: let OpenRouter fall back to alternative
            // FREE endpoints for the same model when the primary endpoint is
            // rate-limited or overloaded — this is the single biggest reducer
            // of "all providers failed" 502s on the shared free tier.
            // Custom (user-added) providers keep strict routing: their chosen
            // endpoint is intentional and must never be silently swapped.
            requestBody.provider = { allow_fallbacks: !currentProvider.custom };
            fetchHeaders["HTTP-Referer"] =
              process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
            fetchHeaders["X-Title"] = "OrcaChat";
          }
        }

        const endpoint =
          currentProvider.format === "gemini"
            ? buildGeminiEndpoint(
                currentProvider.geminiRoot || "",
                currentProvider.geminiModel || modelToTry,
                stream
              )
            : currentProvider.endpoint;

        // Defensive: if a custom provider ended up with an empty model id
        // (e.g. a model saved before the URL strongly identified a provider),
        // fail clearly instead of silently returning an empty response.
        const effectiveModel =
          (currentProvider.format === "gemini"
            ? currentProvider.geminiModel || modelToTry
            : modelToTry) || "";
        if (currentProvider.custom && !effectiveModel.trim()) {
          return new Response(
            JSON.stringify({
              error: `⚠️ No model id was detected for this provider. Please remove this model and re-add it (the provider API URL must be recognized).`,
            }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }

        // DeepL is not a chat model — short-circuit with a clear message.
        if (currentProvider.endpoint === "__deepl__") {
          return new Response(
            JSON.stringify({
              error: `⚠️ DeepL is a translation API, not a chat/LLM API, so it can't generate chat replies. Choose a different model for chatting.`,
            }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }

        // User-supplied URL pointed at an internal/link-local address.
        if (currentProvider.endpoint === "__blocked__") {
          return new Response(
            JSON.stringify({
              error: `⚠️ That provider URL was blocked: it points at an internal or link-local address (a common SSRF target). Use your provider's public API endpoint instead.`,
            }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }

        // Custom timeout strategy (replaces the hard 90s AbortSignal.timeout
        // that silently truncated slow-but-active generations):
        //   - header phase: abort if the provider doesn't respond quickly
        //     (30s streaming / 90s non-streaming)
        //   - streaming body: an INACTIVITY watchdog below aborts only when
        //     NO bytes arrive, so long active streams complete naturally.
        const streamCtl = new AbortController();
        let headerTimer: ReturnType<typeof setTimeout>;
        if (stream) {
          headerTimer = setTimeout(() => streamCtl.abort(), 30_000);
        } else {
          headerTimer = setTimeout(() => streamCtl.abort(), 90_000);
        }
        const response = await fetch(endpoint, {
          method: "POST",
          headers: fetchHeaders,
          body: JSON.stringify(requestBody),
          signal: streamCtl.signal,
        });
        clearTimeout(headerTimer);

        if (!response.ok) {
          const status = response.status;
          const errorText = await response.text();
          console.error(`❌ Model ${modelToTry} failed (${status}):`, sanitizeErrorMessage(errorText, 300));

          // ✅ Surface the provider's own error message when it exists
          let providerError: string | null = null;
          try {
            const errData = JSON.parse(errorText);
            providerError =
              errData?.error?.message ||
              errData?.error ||
              (Array.isArray(errData?.errors) ? errData.errors[0]?.message : null) ||
              null;
          } catch {}
          // Never forward raw provider text — it can echo secrets or contain
          // hostile content. Scrubbed + truncated before reaching the client.
          providerError = providerError ? sanitizeErrorMessage(providerError, 300) : null;

          // OpenRouter's free-tier DAILY cap is not a transient rate limit —
          // retrying won't recover it, so explain clearly instead. Note this is
          // per-KEY, so the next key genuinely may still have quota.
          if (status === 429 && isOpenRouterDailyFreeLimit(errorText, providerError)) {
            if (keyAttempt + 1 < targetKeys.length) {
              console.log(
                `🔄 [${target.label}] key ${keyAttempt + 1} hit daily free limit, trying next key...`
              );
              keyAttempt++;
              continue;
            }
            return new Response(
              JSON.stringify({ error: freeLimitMessage(providerError) }),
              { status: 429, headers: { 'Content-Type': 'application/json' } }
            );
          }

          // Is this the KEY's problem or the MODEL's? A model-scoped failure
          // (403 harness-only, 429 rate-limited upstream) returns the identical
          // status for every key, so rotating burns one round-trip per key to
          // learn something we already know from the first one.
          if (!currentProvider.custom) {
            const scope = classifyModelScopedStatus(status, `${errorText} ${providerError || ""}`);
            if (scope.modelScoped) {
              if (scope.retired) markModelRetired(modelToTry);
              else parkModel(modelToTry);
              console.log(
                `⏭️  ${modelToTry} ${scope.reason} — not a key problem, moving to next model`
              );
              break;
            }
          }

          // Rate-limited (429) or invalid key (401): try the next available key
          // OF THIS TARGET. Only then, once this provider's keys are spent, does
          // the outer queue move on to the next provider.
          if ((status === 429 || status === 401) && keyAttempt + 1 < targetKeys.length) {
            console.log(
              `🔄 [${target.label}] key ${keyAttempt + 1} got ${status}, trying next key...`
            );
            keyAttempt++;
            continue;
          }

          // Custom user-supplied provider: after key rotation there is no
          // server-side fallback — surface a specific, actionable error.
          if (currentProvider.custom) {
            if (status === 404) {
              return new Response(
                JSON.stringify({
                  error: `⚠️ Model not found on this provider (${status}): ${providerError || "The model id may have been removed or retired. Re-add the model and check its slug."}`,
                }),
                { status: 502, headers: { 'Content-Type': 'application/json' } }
              );
            }
            if (status === 429) {
              return new Response(
                JSON.stringify({
                  error: `⚠️ Rate limit exceeded on this provider (${status}). ${providerError || "Please wait a moment and try again."}`,
                }),
                { status: 429, headers: { 'Content-Type': 'application/json' } }
              );
            }
            if (status === 401) {
              // The most common cause by far: a key that belongs to a different
              // provider than the endpoint it is being sent to (e.g. a Mistral
              // model id resolved to api.mistral.ai while the key is an
              // OpenRouter key). Name the host so it is obvious which half of
              // the pair is wrong.
              return new Response(
                JSON.stringify({
                  error: `⚠️ This provider rejected the API key (401)${providerError ? `: ${providerError}` : ""}.\n\nEndpoint: ${sanitizeErrorMessage(currentProvider.endpoint, 120)}\nModel: ${sanitizeErrorMessage(modelToTry, 80)}\n\nAdd a key issued by that provider, or clear the API base URL in the Models manager so the model is served through OpenRouter.`,
                }),
                { status: 401, headers: { 'Content-Type': 'application/json' } }
              );
            }
            return new Response(
              JSON.stringify({
                error: `⚠️ Provider error (${status}): ${providerError || sanitizeErrorMessage(errorText, 200) || "Unknown error"}`,
              }),
              { status: status || 500, headers: { 'Content-Type': 'application/json' } }
            );
          }

          // Rate-limited / overloaded, no more keys available (shared free tier).
          // Free-tier models share OpenRouter's account-level quota, so a 429
          // can't be recovered by sleeping + retrying the same key/model —
          // advance to the next model instead. For 5xx, allow exactly ONE
          // re-queue (transient server error) with a short backoff.
          if (status === 429 || status >= 500) {
            if (status >= 500 && retriesLeft > 0) {
              console.log(`⏳ [${target.label}] ${modelToTry} server error (${status}), re-queuing...`);
              await new Promise((r) => setTimeout(r, 400));
              queue.push({ target, model: modelToTry, retriesLeft: 0 });
            } else {
              console.log(
                `🔄 [${target.label}] ${modelToTry} rate-limited (${status}), trying next model...`
              );
              await new Promise((r) => setTimeout(r, 150));
            }
            break;
          }

          // 404 = model not found on this provider. Rotating keys won't help,
          // so break out to try the next model in the queue instead of looping.
          // For the shared free tier this is also the signal to remember the
          // slug as retired, so later requests in this process skip it outright.
          if (status === 404) {
            if (!currentProvider.custom && isRetiredModelStatus(status, errorText)) {
              markModelRetired(modelToTry);
              console.log(
                `⛔ [${target.label}] ${modelToTry} reported gone — skipping it for ${MODEL_RETIRED_MS / 3_600_000}h`
              );
            } else {
              console.log(
                `⚠️ [${target.label}] model ${modelToTry} not found (404), trying next model...`
              );
            }
            break;
          }

          // Other non-matching errors: rotate to next key if available.
          if (keyAttempt + 1 < targetKeys.length) {
            console.log(`🔄 [${target.label}] key ${keyAttempt + 1} got ${status}, trying next key...`);
            keyAttempt++;
            continue;
          }
          break;
        }

        console.log(`✅ Using model: ${modelToTry}`);
        usedModel = modelToTry;
        // Record the winner so the next request skips the failing models that
        // precede it. Done before the body is read because at this point the
        // provider has demonstrably accepted and answered.
        rememberGoodModel(currentProvider.endpoint, modelToTry);

        const sseHeaders: Record<string, string> = stream
          ? {
              "Content-Type": "text/event-stream",
              "Cache-Control": "no-cache, no-transform",
              "Connection": "keep-alive",
              "X-Accel-Buffering": "no",
            }
          : { "Content-Type": "application/json" };

        // ✅ Non-streaming: extract the plain text and return it.
        if (!stream) {
          // Re-arm a body watchdog for the generation time of non-streaming
          // responses (headers arrive long before the full JSON body).
          const bodyTimer = setTimeout(() => streamCtl.abort(), 90_000);
          let text: string | null;
          try {
            text = await extractProviderText(response, currentProvider.format);
          } finally {
            clearTimeout(bodyTimer);
          }
          // A 200 with an empty body is a failure, not an answer — fail over
          // to the next key/model so the UI never shows an empty reply.
          if (!text) {
            console.warn(`⚠️ Model ${modelToTry} returned an empty completion, trying next model...`);
            break;
          }
          // Cache non-web-search responses for shared instances
          if (!webSearch && text) {
            cacheSet(cacheKey, text).catch(() => {});
          }
          const suggestions = text
            ? await generateFollowUps(
                apiMessages,
                activeApiKey,
                usedModel || modelToTry,
                currentProvider.endpoint,
                currentProvider.format,
                // Same pool the completion used — never a raw env list, which
                // would offer one provider's keys to another provider's
                // endpoint.
                targetKeys
              )
            : [];
          if (webRefs.length > 0) {
            return new Response(
              JSON.stringify({
                response: text || "",
                sources: webRefs.map(toClientSource),
                suggestions,
              }),
              { headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response(
            JSON.stringify({ response: text || "", suggestions }),
            {
              headers: { 'Content-Type': 'application/json' },
            }
          );
        }

        // ✅ Normalize Anthropic/Gemini SSE → OpenAI-style SSE for the client.
        let outBody =
          currentProvider.format === "anthropic" && response.body
            ? normalizeAnthropicStream(response.body)
            : currentProvider.format === "gemini" && response.body
            ? normalizeGeminiStream(response.body)
            : response.body;

        // ✅ Guard against "empty stream" 200s (throttled free endpoints etc.):
        // peek for the first content token; if the stream ends with nothing,
        // fail over to the next key/model instead of an empty bubble.
        if (!outBody) {
          console.warn(`⚠️ Model ${modelToTry} returned no stream body, trying next model...`);
          break;
        }
        const guarded = await ensureStreamContent(outBody);
        if (!guarded) {
          console.warn(`⚠️ Model ${modelToTry} returned an empty stream, trying next model...`);
          break;
        }
        outBody = guarded;
        // Streaming inactivity watchdog — see helper above. Wrapped AFTER the
        // stream guard so its buffering (which counts as activity) also feeds
        // the watchdog.
        if (stream && outBody) {
          outBody = withStreamInactivityTimeout(outBody, streamCtl);
        }

        if (outBody) {
          outBody = appendSuggestions(
            outBody,
            generateFollowUps(
              apiMessages,
              activeApiKey,
              usedModel || modelToTry,
              currentProvider.endpoint,
              currentProvider.format,
              targetKeys
            )
          );
        }

        // ✅ If web search found references, prepend a sources event so the
        // client can show the "Websites" button with real links.
        if (webRefs.length > 0 && outBody) {
          const eventPayload = JSON.stringify({
            type: "sources",
            data: webRefs.map(toClientSource),
          });
          const eventChunk = new TextEncoder().encode(`data: ${eventPayload}\n\n`);

          const passthrough = new TransformStream<Uint8Array, Uint8Array>({
            start(controller) {
              controller.enqueue(eventChunk);
            },
            transform(chunk, controller) {
              controller.enqueue(chunk);
            },
          });

          return new Response(
            auditStreamed(
              outBody.pipeThrough(passthrough),
              {
                ts: new Date().toISOString(),
                model: usedModel || modelToTry,
                msgCount: messages.length,
                inputTokens: estimateTokens(apiMessagesJson),
              },
              startTime
            ),
            { headers: sseHeaders }
          );
        }

        return new Response(
          auditStreamed(
            outBody,
            {
              ts: new Date().toISOString(),
              model: usedModel || modelToTry,
              msgCount: messages.length,
              inputTokens: estimateTokens(apiMessagesJson),
            },
            startTime
          ),
          { headers: sseHeaders }
        );
      } catch (error) {
        const e = (error ?? {}) as { message?: string; code?: string; name?: string };
        const net = classifyNetworkError(error);
        console.error(
          `❌ Model ${modelToTry} transport failure [${net.kind}/${net.code}]: ${net.detail}` +
            (e.message && !/^fetch failed$/i.test(e.message) ? ` — ${sanitizeErrorMessage(e.message, 160)}` : "")
        );

        // ---- Retry a transient failure on the SAME key once ----
        // A reset or a connect timeout usually clears immediately, and since
        // every key shares one host this costs one round-trip instead of the
        // four that blind key rotation would spend discovering the same thing.
        if (net.transient && netRetries < 1 && left() > 0) {
          netRetries += 1;
          const backoff = 250 + Math.floor(Math.random() * 250); // 250-500ms jitter
          console.log(`↻ ${modelToTry} ${net.kind}, retrying same key in ${backoff}ms...`);
          await new Promise((r) => setTimeout(r, backoff));
          // Step back to re-run THIS key. Clamped at 0 — the loop indexes
          // availableKeys directly, so a -1 would read `undefined` and blow up
          // on the retry when only one key is configured.
          keyAttempt = Math.max(0, keyAttempt - 1);
          continue;
        }

        // ---- Host is unreachable: stop trying other keys ----
        // They all point at the same hostname, so rotation cannot help. Go
        // straight to the next model, and count it so the circuit breaker can
        // cut the whole request off instead of grinding through every model.
        if (!net.keyScoped) {
          hostFailures += 1;
          hostFailedThisModel = true;
          lastHostFailure = net.detail;
          console.log(
            `⚠️ [${target.label}] unreachable (${net.detail}) — skipping its remaining keys, next model`
          );
          if (currentProvider.custom) {
            return new Response(
              JSON.stringify({
                error: unreachableHostMessage(net.detail, currentProvider.endpoint),
              }),
              { status: 502, headers: { 'Content-Type': 'application/json' } }
            );
          }
          break;
        }

        // Key-scoped failure (quota/permission): the next key genuinely may work.
        if (keyAttempt + 1 < targetKeys.length) {
          console.log(
            `🔄 [${target.label}] key ${keyAttempt + 1} error (${net.code}), trying next key...`
          );
          keyAttempt++;
          continue;
        }
        console.log(
          `⚠️ [${target.label}] all ${targetKeys.length} keys exhausted for ${modelToTry}, trying next model...`
        );
        break;
      } // end try/catch
      } // end keyAttempt while loop

      // A model that exhausted its keys without a transport error still leaves
      // the possibility that the NEXT key would have worked (e.g. every key was
      // quota-limited). Re-queue it once rather than dropping it, so a burst of
      // quota errors doesn't silently shrink the pool for the whole request.
      if (keyAttempt >= targetKeys.length && !hostFailedThisModel && retriesLeft > 0) {
        console.log(
          `↻ [${target.label}] re-queueing ${modelToTry} after exhausting ${targetKeys.length} keys`
        );
        await new Promise((r) => setTimeout(r, 200));
        queue.push({ target, model: modelToTry, retriesLeft: retriesLeft - 1 });
      }
    } // end queue while loop

    // ✅ All models failed - return a helpful error
    writeAuditRecord({
      ts: new Date().toISOString(),
      status: "error",
      model: model || "unknown",
      latencyMs: Date.now() - startTime,
      msgCount: messages.length,
      inputTokens: estimateTokens(apiMessagesJson || ""),
      outputTokens: 0,
    });
    const freeTierNote = !userSuppliedEndpoint
      ? "\n\nYou're on the free plan (10 runs per chat, fresh on every new chat). The Base Model only routes through currently-available free models (e.g. NVIDIA Nemotron 3). These can be rate-limited during peak times. Wait a moment or add your own model."
      : "";
    return new Response(
      JSON.stringify({
        error: `All AI providers could not generate a response.${freeTierNote}\n\nSuggested fixes:\n• If using a free model, the daily free limit may be reached — wait or add credits on OpenRouter.\n• Add your own API key in the Models manager (click the model dropdown → “Add your own model”).\n• Check the API key is still valid for the selected provider.`,
      }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    const errMsg = error instanceof Error ? error.message : "";
    console.error("❌ Server Error:", sanitizeErrorMessage(errMsg));
    writeAuditRecord({
      ts: new Date().toISOString(),
      status: "error",
      model: "unknown",
      latencyMs: Date.now() - startTime,
      msgCount: 0,
      inputTokens: 0,
      outputTokens: 0,
    });
    return new Response(
      JSON.stringify({
        error: `⚠️ Server Error: ${sanitizeErrorMessage(errMsg || "Something went wrong", 200)}`,
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}

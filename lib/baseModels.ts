// Shared free-tier ("Orca") model pool.
//
// REBUILT FROM MEASUREMENT, not guesswork. On 8 Oct 2026 this list was produced
// by (a) reading OpenRouter's live catalogue at
// `GET https://openrouter.ai/api/v1/models` filtered to `:free` ids, then
// (b) actually calling every candidate with a real key and recording the
// outcome and time-to-first-token. Both steps matter.
//
// The previous list was stale, and a stale free pool is expensive rather than
// merely wrong. It still carried five `:free` slugs OpenRouter had retired
// (nex-agi/nex-n2.5-{pro,mini}, inclusionai/ling-3.0-flash-{sante,vl,fin}).
// Each answered 404, and because failover is sequential every one of them cost a
// real round-trip on EVERY send before a working model was reached — roughly
// 20s of pure latency per message. Three more entries were MiniMax ids that are
// not free at all and 402 without credits.
//
// ORDER = MEASURED TIME-TO-FIRST-TOKEN, fastest first, but weighted by whether
// the model reliably returns CONTENT. `nemotron-3-nano-omni` has the fastest
// first token of anything measured (413ms) yet is deliberately not first: it is
// a reasoning model that spends its opening budget on reasoning tokens and
// frequently comes back with an empty completion, which the route treats as a
// failure and fails over from. Fast but empty is slower than merely fast.
//
// Larger/higher-quality models sit further down as fallbacks so a slow 550B
// never delays an average reply. Tried in order; the first healthy model wins.
// The route additionally promotes the last model that actually succeeded to the
// front, so this ordering mostly governs cold start.
//
// EXCLUDED: nvidia/nemotron-3.5-content-safety:free — a classifier, not a chat
// model. It answers with "User Safety: safe". Same for any openrouter/free
// style auto-router.
//
// EXCLUDED: thinkingmachines/inkling:free and inkling-small:free — they are in
// the catalogue but every request returns 403 "only available on agentic
// harnesses". Measured, not assumed; do not re-add them.
//
// KNOWN FLAKY: the poolside/* and google/gemma-4-* free ids currently answer
// 429 "temporarily rate-limited upstream". They are kept at the very bottom
// because the rate limit is on the upstream provider, not on our key, and the
// route now skips a model like this for a few minutes instead of burning all
// four keys rediscovering it. They become useful again on their own.
//
// Imported by both the chat route (which tries them in order) and the model
// picker (which lists them), so the two can never drift apart.

export type OrcaModel = {
  /** OpenRouter model id — exactly what the chat route sends. */
  id: string;
  /** Short name shown in the picker. */
  label: string;
  /** One-line note about what the model is good at. */
  hint: string;
  /** true when the model is slow enough to be a last resort. */
  slow?: boolean;
};

export const ORCA_MODELS: OrcaModel[] = [
  {
    id: "apodex/apodex-1.1-mini:free",
    label: "Apex 1.1 Mini",
    hint: "Small and quick",
  },
  {
    id: "cohere/north-mini-code:free",
    label: "North Mini Code",
    hint: "Code and debugging",
  },
  {
    id: "nvidia/nemotron-3-super-120b-a12b:free",
    label: "Nemotron 3 Super",
    hint: "Higher quality — good default",
  },
  {
    id: "nvidia/nemotron-3-ultra-550b-a55b:free",
    label: "Nemotron 3 Ultra",
    hint: "Biggest model, slower",
    slow: true,
  },
  {
    id: "liquid/lfm-2.5-2.6b:free",
    label: "LFM 2.5 2.6B",
    hint: "Very small and quick",
  },
  {
    id: "dots-studio/dots-3-note-preview:free",
    label: "Dots 3 Note",
    hint: "Long documents",
  },
  {
    id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    label: "Nemotron 3 Nano",
    hint: "Fastest first token, but often empty",
    slow: true,
  },
  {
    id: "nvidia/nemotron-3.5-lightning:free",
    label: "Nemotron 3.5 Lightning",
    hint: "Very slow to first token (~22s)",
    slow: true,
  },
  // ---- Rate-limited upstream right now; kept only because they cost nothing
  // when they are working and are skipped automatically when they are not. ----
  {
    id: "poolside/laguna-xs-2.1:free",
    label: "Laguna XS 2.1",
    hint: "Often rate-limited upstream",
    slow: true,
  },
  {
    id: "poolside/laguna-s-2.1:free",
    label: "Laguna S 2.1",
    hint: "Often rate-limited upstream",
    slow: true,
  },
  {
    id: "google/gemma-4-26b-a4b-it:free",
    label: "Gemma 4 26B",
    hint: "Often rate-limited upstream",
    slow: true,
  },
  {
    id: "google/gemma-4-31b-it:free",
    label: "Gemma 4 31B",
    hint: "Often rate-limited upstream",
    slow: true,
  },
];

export const ORCA_MODEL_IDS: string[] = ORCA_MODELS.map((m) => m.id);

/**
 * The id the picker sends for the free tier. It is deliberately NOT a pool
 * member: orderBaseModels() ignores unknown ids and returns the plain ordered
 * pool, which is exactly what "let Orca pick" should mean.
 */
export const ORCA_AUTO_ID = "openrouter/free";

// =========================================
// Groq pool — the second shared provider
//
// Independent hosts, independent credentials, independent failure modes. Groq
// is NOT a free tier: it bills per token, but its free allowance is large
// enough to serve a small chat pool, and its uptime is genuinely independent of
// OpenRouter's — which is the entire reason it exists here.
//
// Probed live on 8 Oct 2026 against GROQ_API_KEY_1. Measured time-to-first-token
// with the route's real token budget (512):
//
//   qwen/qwen3.8-27b          213ms   no reasoning overhead  <- default
//   openai/gpt-oss-120b       353ms   147b reasoning
//   openai/gpt-oss-20b       1027ms    89b reasoning
//
// EXCLUDED, all verified unusable as chat models:
//   meta-llama/llama-prompt-guard-{2-22m,2-86m}  classifiers
//   openai/gpt-oss-safeguard-20b                 safety classifier
//   whisper-large-v3{,-turbo}                     speech-to-text
//   canopylabs/orpheus-v1-english                400, needs terms acceptance
//   allam-2-7b                                   Arabic-only
//
// The gpt-oss models return an EMPTY completion under a tiny token budget
// because they emit reasoning first — the same trap as nemotron-3-nano-omni on
// OpenRouter, which is why qwen leads this pool: it answers straight away.
// =========================================

export type GroqModel = {
  id: string;
  label: string;
  hint: string;
  slow?: boolean;
};

export const GROQ_MODELS: GroqModel[] = [
  {
    id: "qwen/qwen3.8-27b",
    label: "Qwen 3.8 27B",
    hint: "Fastest — good default",
  },
  {
    id: "openai/gpt-oss-120b",
    label: "GPT-OSS 120B",
    hint: "Strong reasoning",
  },
  {
    id: "openai/gpt-oss-20b",
    label: "GPT-OSS 20B",
    hint: "Small and capable",
  },
];

export const GROQ_MODEL_IDS: string[] = GROQ_MODELS.map((m) => m.id);

/** Sentinel id the picker sends to pin the request to the Groq pool. */
export const ORCA_GROQ_ID = "orca-groq";

export type SharedPool = "openrouter" | "groq";

/**
 * Which shared pool a picker model id pins, or null for anything else
 * (a user's own keyed model, or a raw slug typed into the search box).
 */
export function sharedPoolFor(id: string | undefined | null): SharedPool | null {
  const v = (id || "").trim().toLowerCase();
  if (!v) return null;
  if (v === ORCA_GROQ_ID) return "groq";
  if (v === ORCA_AUTO_ID) return "openrouter";
  // A raw pool member also pins its own provider.
  if (GROQ_MODEL_IDS.some((m) => m.toLowerCase() === v)) return "groq";
  if (ORCA_MODEL_IDS.some((m) => m.toLowerCase() === v)) return "openrouter";
  return null;
}

/**
 * Order the free-tier pool for one request: the caller's preferred model
 * first, then everything else as fallback. An unknown or missing preference
 * keeps the plain ordered pool.
 */
export function orderBaseModels(preferred?: string): string[] {
  if (!preferred) return ORCA_MODEL_IDS;
  const match = ORCA_MODEL_IDS.find((id) => id.toLowerCase() === preferred.toLowerCase());
  if (!match) return ORCA_MODEL_IDS;
  return [match, ...ORCA_MODEL_IDS.filter((id) => id !== match)];
}

export function findOrcaModel(id?: string): OrcaModel | null {
  if (!id) return null;
  return ORCA_MODELS.find((m) => m.id.toLowerCase() === id.toLowerCase()) || null;
}

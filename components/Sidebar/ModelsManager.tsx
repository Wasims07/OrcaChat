"use client";

import { useState, useEffect, useRef } from "react";
import {
  X,
  Plus,
  Cpu,
  KeyRound,
  Link2,
  Trash2,
  Eye,
  EyeOff,
  AlertCircle,
  Info,
  CheckCircle2,
  ShieldCheck,
  ClipboardPaste,
} from "lucide-react";

import {
  getCustomModels,
  saveCustomModel,
  removeCustomModel,
  resolveModelFromUrl,
  resolveFromKey,
  resolveFromName,
  describeProvider,
  storeSelectedModel,
  CustomModel,
} from "@/lib/modelStore";
import { getTheme, resolveTheme, THEME_UPDATED_EVENT } from "@/lib/profile";
import { getAnonClientToken } from "@/lib/clientToken";
import { useT, type Dictionary } from "@/lib/i18n";

type ModelsManagerProps = {
  onClose: () => void;
};

/**
 * One-click provider shortcuts.
 *
 * Every URL is copied from the matching rule in `resolveModelFromUrl`, so a
 * preset is guaranteed to resolve — a chip that filled in a URL the resolver did
 * not recognise would be worse than no chip at all. Local endpoints are included
 * because "runs entirely on my machine" is the story this app leads with.
 */
const PROVIDER_PRESETS: {
  label: string;
  url: string;
  hintKey: keyof Dictionary & string;
}[] = [
  { label: "OpenAI", url: "https://api.openai.com/v1", hintKey: "models.hint.openai" },
  { label: "Anthropic", url: "https://api.anthropic.com", hintKey: "models.hint.anthropic" },
  { label: "Google", url: "https://generativelanguage.googleapis.com", hintKey: "models.hint.google" },
  { label: "OpenRouter", url: "https://openrouter.ai/api/v1", hintKey: "models.hint.openrouter" },
  { label: "Mistral", url: "https://api.mistral.ai/v1", hintKey: "models.hint.mistral" },
  { label: "Groq", url: "https://api.groq.com/openai/v1", hintKey: "models.hint.groq" },
  { label: "DeepSeek", url: "https://api.deepseek.com", hintKey: "models.hint.deepseek" },
  { label: "xAI", url: "https://api.x.ai/v1", hintKey: "models.hint.xai" },
  { label: "Ollama", url: "http://localhost:11434", hintKey: "models.hint.ollama" },
  { label: "LM Studio", url: "http://localhost:1234/v1", hintKey: "models.hint.lmstudio" },
];

const inputClass =
  "w-full rounded-lg border border-[#333333] bg-[#0a0a0a] px-3.5 py-2.5 text-[14px] text-[#d4d4d4] placeholder-[#9a9a9a] outline-none transition focus:border-[#d4d4d4] dc-l-ad";

export default function ModelsManager({ onClose }: ModelsManagerProps) {
  const t = useT();
  const [models, setModels] = useState<CustomModel[]>([]);
  const [name, setName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [validating, setValidating] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<CustomModel | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const t = setTimeout(() => setTheme(resolveTheme(getTheme())), 0);
    const onTheme = () => setTheme(resolveTheme(getTheme()));
    window.addEventListener(THEME_UPDATED_EVENT, onTheme);
    return () => {
      clearTimeout(t);
      window.removeEventListener(THEME_UPDATED_EVENT, onTheme);
    };
  }, []);

  const refresh = () => {
    getCustomModels().then(setModels);
  };

  useEffect(() => {
    refresh();
    const reload = () => refresh();
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);

  // Dialog behaviour a plain absolutely-positioned div does not give us: Escape
  // closes, Tab cycles inside instead of escaping to the page, the background
  // does not scroll, and focus returns to whatever opened the dialog.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const { overflow, paddingRight } = document.body.style;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;

    const focusables = () => {
      const root = dialogRef.current;
      if (!root) return [] as HTMLElement[];
      return Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
    };
    // Prefer the first field over the close button.
    const initial =
      focusables().find((el) => !el.hasAttribute("data-modal-close")) ??
      focusables()[0];
    initial?.focus?.();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  // Detect the provider + default model id from the base URL when given,
  // otherwise fall back to detecting it from the API key (or, last, from the
  // friendly model name). The URL is optional — a user can add a model with
  // just a name + key. Console URLs (console.mistral.ai, platform.deepseek.com)
  // are recognized and rewritten to the real API base automatically.
  const urlDerived = resolveModelFromUrl(baseUrl.trim());
  const keyDerived = resolveFromKey(apiKey.trim());
  const nameDerived = resolveFromName(name.trim());

  const hasUrl = baseUrl.trim().length > 0;
  const urlModel = urlDerived.modelId;
  const nameModel = nameDerived.modelId;
  const keyModel = keyDerived.modelId;

  // Prefer the most specific signal: explicit URL > typed model name > key
  // prefix. When an explicit URL is unrecognized we keep it as the endpoint
  // and still fill the model id from the name/key so the model gets added.
  let effectiveModelId: string;
  let effectiveBaseUrl: string;
  let effectiveProvider: string;

  if (hasUrl) {
    effectiveBaseUrl = urlModel ? urlDerived.baseUrl : baseUrl.trim();
    effectiveModelId = urlModel || nameModel || keyModel || "";
    effectiveProvider = urlModel
      ? urlDerived.provider
      : nameModel
      ? nameDerived.provider
      : keyModel
      ? keyDerived.provider
      : "OpenAI-compatible";
  } else if (nameModel) {
    effectiveBaseUrl = nameDerived.baseUrl;
    effectiveModelId = nameModel;
    effectiveProvider = nameDerived.provider;
  } else if (keyModel) {
    effectiveBaseUrl = keyDerived.baseUrl;
    effectiveModelId = keyModel;
    effectiveProvider = keyDerived.provider;
  } else {
    effectiveBaseUrl = "";
    effectiveModelId = "";
    effectiveProvider = "Unknown";
  }

  // The single most useful piece of feedback in this form, so it gets a
  // prominent status line rather than 11px grey text under a field: it tells the
  // user whether OrcaChat worked out where their key goes BEFORE they spend a
  // round trip verifying it.
  const canResolve = Boolean(effectiveModelId && effectiveBaseUrl);

  const resetFeedback = () => {
    setError(null);
    setNotice(null);
    setSuccess(null);
  };

  const applyPreset = (preset: (typeof PROVIDER_PRESETS)[number]) => {
    setBaseUrl(preset.url);
    // Keep the display name in step with the chosen provider, but never throw
    // away a name the user actually typed: only replace an empty field or one
    // that is still a previous preset's auto-filled label.
    const current = name.trim();
    const stillAutoFilled =
      !current || PROVIDER_PRESETS.some((p) => p.label === current);
    if (stillAutoFilled) setName(preset.label);
    resetFeedback();
  };

  const pasteKey = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setApiKey(text.trim());
        resetFeedback();
      }
    } catch {
      // Clipboard blocked (insecure context or denied permission) — the field is
      // still typeable, so this is a convenience that can fail silently.
    }
  };

  const handleAdd = async () => {
    const cleanName = name.trim();
    const cleanApiKey = apiKey.trim();
    const cleanModelId = effectiveModelId;
    const cleanBaseUrl = effectiveBaseUrl;

    if (!cleanName) {
      setError(t("models.errorName"));
      return;
    }
    if (!cleanApiKey) {
      setError(t("models.errorKey"));
      return;
    }
    if (!cleanModelId) {
      setError(t("models.errorProvider"));
      return;
    }
    if (!cleanBaseUrl) {
      setError(t("models.errorEndpoint"));
      return;
    }

    resetFeedback();
    setValidating(true);
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Client-Token": getAnonClientToken(),
        },
        body: JSON.stringify({
          apiKey: cleanApiKey,
          baseUrl: cleanBaseUrl,
          modelId: cleanModelId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!data.valid) {
        setError(data.message || data.error || t("models.errorRejected"));
        setValidating(false);
        return;
      }
      // The key authenticated, but the account is rate-limited / over quota.
      // Still save it (it works once the limit resets) while warning the user.
      if (data.status === "rate_limited") {
        setNotice(data.message);
      }
    } catch {
      setError(t("models.errorUnreachable"));
      setValidating(false);
      return;
    }

    await saveCustomModel({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: cleanName,
      modelId: cleanModelId,
      apiKey: cleanApiKey,
      baseUrl: cleanBaseUrl,
      createdAt: Date.now(),
    });
    refresh();
    // Make the freshly added model the active one right away.
    await storeSelectedModel(cleanModelId);
    window.dispatchEvent(
      new CustomEvent("model-selected", {
        detail: {
          modelId: cleanModelId,
          apiKey: cleanApiKey,
          baseUrl: cleanBaseUrl,
          name: cleanName,
        },
      })
    );
    setSuccess(t("models.added", { name: cleanName }));
    setName("");
    setApiKey("");
    setBaseUrl("");
    setError(null);
    setValidating(false);
  };

  const confirmRemove = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    await removeCustomModel(target.id);
    refresh();
    setSuccess(t("models.removed", { name: target.name }));
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-[#050505]/70 p-3 backdrop-blur-[2px] sm:p-6"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="models-manager-title"
        tabIndex={-1}
        className="flex max-h-[90vh] w-full max-w-[840px] flex-col overflow-hidden rounded-xl border border-[#333333] bg-[#121212] shadow-2xl ring-1 ring-black/40 animate-in zoom-in-95 duration-150"
      >
        {/* ============ HEADER ============ */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#333333] bg-[#0a0a0a] px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/icon-dark.svg"
              alt="OrcaChat"
              draggable={false}
              className="h-7 w-7 shrink-0 object-contain select-none hidden dark:block"
            />
            <img
              src="/brand/icon-light.svg"
              alt="OrcaChat"
              draggable={false}
              className="h-7 w-7 shrink-0 object-contain select-none block dark:hidden"
            />
            <div className="min-w-0">
              <h2
                id="models-manager-title"
                className="truncate text-[16px] font-semibold leading-tight text-[#f5f5f5]"
              >
                {t("models.title")}
              </h2>
              <p className="truncate text-[12px] leading-tight text-[#9a9a9a]">
                {t("models.subtitle")}
                {models.length > 0 &&
                  ` · ${t("models.countAdded", { count: models.length })}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-modal-close
            onClick={onClose}
            aria-label={t("models.close")}
            className="shrink-0 rounded-md p-1.5 text-[#9a9a9a] transition hover:bg-[#242424] hover:text-[#f5f5f5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d4d4d4] dc-l-ar"
          >
            <X size={18} />
          </button>
        </div>

        {/* ============ BODY ============ */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
          {/* ---- Provider presets ---- */}
          <section className="mb-6">
            <h3 className="text-[13px] font-semibold text-[#f5f5f5]">
              {t("models.chooseProvider")}
            </h3>
            <p className="mt-1 text-[12.5px] text-[#9a9a9a]">
              {t("models.chooseProviderDesc")}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {PROVIDER_PRESETS.map((preset) => {
                const active = baseUrl.trim() === preset.url;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    title={t(preset.hintKey)}
                    className={`
                      rounded-lg border px-3 py-2 text-left transition-colors
                      focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d4d4d4] dc-l-ar
                      ${
                        active
                          ? "border-[#d4d4d4] dc-l-ad bg-[#3a3a3a]/25 dc-l-at text-[#f5f5f5]"
                          : "border-[#333333] bg-[#0a0a0a] text-[#d4d4d4] hover:border-[#4d4d4d] hover:bg-[#242424]"
                      }
                    `}
                  >
                    <span className="text-[13px] font-medium">
                      {preset.label}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-[#9a9a9a]">
                      {t(preset.hintKey)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* ---- Add form ---- */}
          <section className="overflow-hidden rounded-xl border border-[#333333] bg-[#0a0a0a]">
            <div className="flex flex-col gap-4 p-4 sm:p-5">
              <div>
                <label
                  htmlFor="model-name"
                  className="mb-1.5 block text-[12.5px] font-medium text-[#d4d4d4]"
                >
                  {t("settings.profile.displayName")}
                </label>
                <input
                  id="model-name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    resetFeedback();
                  }}
                  placeholder={t("models.namePlaceholder")}
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="model-url"
                  className="mb-1.5 block text-[12.5px] font-medium text-[#d4d4d4]"
                >
                  {t("models.apiBaseUrl")}{" "}
                  <span className="font-normal text-[#9a9a9a]">
                    {t("models.apiBaseUrlHint")}
                  </span>
                </label>
                <div className="relative">
                  <Link2
                    size={15}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9a9a9a]"
                  />
                  <input
                    id="model-url"
                    type="text"
                    value={baseUrl}
                    onChange={(e) => {
                      setBaseUrl(e.target.value);
                      resetFeedback();
                    }}
                    placeholder={t("models.baseUrlPlaceholder")}
                    className={`${inputClass} pl-10 font-mono text-[13px]`}
                    spellCheck={false}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="model-key"
                  className="mb-1.5 block text-[12.5px] font-medium text-[#d4d4d4]"
                >
                  {t("models.apiKey")}
                </label>
                <div className="relative">
                  <KeyRound
                    size={15}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9a9a9a]"
                  />
                  <input
                    id="model-key"
                    type={showKey ? "text" : "password"}
                    value={apiKey}
                    onChange={(e) => {
                      setApiKey(e.target.value);
                      resetFeedback();
                    }}
                    placeholder={t("models.keyPlaceholder")}
                    className={`${inputClass} pl-10 pr-20 font-mono text-[13px]`}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={pasteKey}
                      title={t("models.paste")}
                      aria-label={t("models.pasteKey")}
                      className="rounded p-1.5 text-[#9a9a9a] transition hover:bg-[#242424] hover:text-[#d4d4d4]"
                    >
                      <ClipboardPaste size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      title={showKey ? t("models.hideKey") : t("models.showKey")}
                      aria-label={showKey ? t("models.hideKey") : t("models.showKey")}
                      aria-pressed={showKey}
                      className="rounded p-1.5 text-[#9a9a9a] transition hover:bg-[#242424] hover:text-[#d4d4d4]"
                    >
                      {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>
              </div>

              {/* ---- Detection readout: the highest-value feedback here ---- */}
              <div
                role="status"
                aria-live="polite"
                className={`
                  flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-[12.5px] transition-colors
                  ${
                    canResolve
                      ? "border-[#d4d4d4]/40 dc-l-ad-soft bg-[#3a3a3a]/10 dc-l-at text-[#d4d4d4]"
                      : "border-[#333333] bg-[#121212] text-[#9a9a9a]"
                  }
                `}
              >
                <Cpu
                  size={14}
                  className={`mt-0.5 shrink-0 ${canResolve ? "text-[#d4d4d4] dc-l-a" : "text-[#9a9a9a]"}`}
                />
                {canResolve ? (
                  <div className="min-w-0">
                    <p className="font-medium text-[#f5f5f5]">
                      {effectiveProvider}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11.5px] text-[#9a9a9a]">
                      {effectiveModelId}
                    </p>
                    <p className="mt-1 truncate text-[11.5px] text-[#9a9a9a]">
                      → {effectiveBaseUrl}
                    </p>
                  </div>
                ) : (
                  <p className="min-w-0">
                    {t("models.detectHint")}
                  </p>
                )}
              </div>

              {/* ---- Messages ---- */}
              {error && (
                <p
                  role="alert"
                  className="flex items-start gap-2 text-[12.5px] text-[#f5f5f5]"
                >
                  <AlertCircle size={14} className="mt-0.5 shrink-0" />
                  {error}
                </p>
              )}
              {notice && (
                <p className="flex items-start gap-2 text-[12.5px] text-[#a3a3a3]">
                  <Info size={14} className="mt-0.5 shrink-0" />
                  {notice}
                </p>
              )}
              {success && (
                <p className="flex items-start gap-2 text-[12.5px] text-[#d4d4d4] dc-l-a">
                  <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
                  {success}
                </p>
              )}

              <button
                type="button"
                onClick={handleAdd}
                disabled={validating}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#3a3a3a] dc-l-ab px-4 py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#4a4a4a] dc-l-abh disabled:cursor-wait disabled:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d4d4d4] dc-l-ar"
              >
                {validating ? (
                  <>
                    <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    {t("models.verifying")}
                  </>
                ) : (
                  <>
                    <Plus size={15} />
                    {t("models.add")}
                  </>
                )}
              </button>
              <p className="text-center text-[11.5px] text-[#9a9a9a]">
                {t("models.keyHint")}
              </p>
            </div>
          </section>

          {/* ---- Saved models ---- */}
          <section className="mt-6">
            <h3 className="text-[13px] font-semibold text-[#f5f5f5]">
              {t("models.yourModels")}
            </h3>

            {models.length === 0 ? (
              <div className="mt-3 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#333333] px-4 py-10 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#333333] bg-[#121212]">
                  <KeyRound size={20} className="text-[#9a9a9a]" />
                </div>
                <p className="text-[13.5px] font-medium text-[#d4d4d4]">
                  {t("models.empty")}
                </p>
                <p className="mt-1 max-w-[320px] text-[12.5px] text-[#9a9a9a]">
                  {t("models.emptyHint")}
                </p>
              </div>
            ) : (
              <ul className="mt-3 space-y-2">
                {models.map((model) => (
                  <li
                    key={model.id}
                    className="flex items-center gap-3 rounded-xl border border-[#333333] bg-[#0a0a0a] px-4 py-3"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#333333] bg-[#242424] text-[#e5e5e5] dc-l-a">
                      <Cpu size={16} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium text-[#f5f5f5]">
                        {model.name}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#9a9a9a]">
                        <span className="rounded border border-[#333333] bg-[#121212] px-1.5 py-px font-medium text-[#d4d4d4]">
                          {describeProvider(model.modelId)}
                        </span>
                        <span className="truncate font-mono">{model.modelId}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(model)}
                      aria-label={t("models.removeNamed", { name: model.name })}
                      title={t("models.remove")}
                      className="shrink-0 rounded-md p-2 text-[#9a9a9a] transition hover:bg-[#3a3a3a]/10 hover:text-[#f5f5f5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f5f5]"
                    >
                      <Trash2 size={15} strokeWidth={1.8} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p className="mt-6 flex items-center justify-center gap-1.5 text-[11.5px] text-[#9a9a9a]">
            <ShieldCheck size={13} />
            {t("models.footer")}
          </p>
        </div>
      </div>

      {/* ---- Delete confirmation: removing a model logs you out of it ---- */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-[210] flex items-center justify-center bg-[#050505]/70 p-4"
          onClick={(e) => e.target === e.currentTarget && setPendingDelete(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-remove-title"
            className="w-full max-w-sm rounded-xl border border-[#333333] bg-[#121212] p-5 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#3a3a3a]/15">
                <Trash2 size={18} className="text-[#f5f5f5]" />
              </div>
              <div className="min-w-0">
                <h3
                  id="confirm-remove-title"
                  className="text-[14px] font-semibold text-[#f5f5f5]"
                >
                  {t("models.removeTitle", { name: pendingDelete.name })}
                </h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#9a9a9a]">
                  {t("models.removeMessage")}
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="rounded-lg border border-[#333333] px-3.5 py-2 text-[13px] font-medium text-[#d4d4d4] transition hover:bg-[#242424]"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={confirmRemove}
                className="rounded-lg bg-[#2f2f2f] px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-[#3a3a3a]"
              >
                {t("models.removeAction")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

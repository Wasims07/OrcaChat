"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  X,
  KeyRound,
  Cpu,
  Terminal,
  Check,
  ShieldCheck,
  Database,
  ExternalLink,
  Copy,
  ChevronDown,
  Cloud,
  Server,
  Image as ImageIcon,
} from "lucide-react";
import { getTheme } from "@/lib/profile";
import { useT, type Dictionary } from "@/lib/i18n";

type GuideProps = {
  onClose: () => void;
};

/** A key in the dictionary — resolved to a translated string at render time. */
type DictKey = keyof Dictionary & string;

const TABS = [
  { id: "keys", labelKey: "guide.tabSetup", icon: <KeyRound size={15} /> },
  { id: "models", labelKey: "guide.tabModels", icon: <Cpu size={15} /> },
  { id: "reset", labelKey: "guide.tabReset", icon: <Database size={15} /> },
] as const;

type TabId = (typeof TABS)[number]["id"];

type Provider = {
  name: string;
  brand: string;
  keyFormat: string;
  url: string;
  urlLabel: string;
  noteKey: DictKey;
  recommended: boolean;
  local: boolean;
  stepKeys: DictKey[];
};

// Ordered: recommended / local options first. Copy is translated at render time,
// so this table holds dictionary keys rather than sentences.
const PROVIDER_GUIDES: Provider[] = [
  {
    name: "Ollama",
    brand: "Ollama",
    keyFormat: "No API key",
    url: "https://ollama.com/download",
    urlLabel: "ollama.com",
    noteKey: "guide.ollamaNote",
    recommended: true,
    local: true,
    stepKeys: [
      "guide.ollamaStep1",
      "guide.ollamaStep2",
      "guide.ollamaStep3",
      "guide.ollamaStep4",
    ],
  },
  {
    name: "LM Studio",
    brand: "LM Studio",
    keyFormat: "No API key",
    url: "https://lmstudio.ai",
    urlLabel: "lmstudio.ai",
    noteKey: "guide.lmStudioNote",
    recommended: true,
    local: true,
    stepKeys: [
      "guide.lmStudioStep1",
      "guide.lmStudioStep2",
      "guide.lmStudioStep3",
      "guide.lmStudioStep4",
    ],
  },
  {
    name: "Mistral",
    brand: "Mistral AI",
    keyFormat: "long random string",
    url: "https://console.mistral.ai/api-keys/",
    urlLabel: "console.mistral.ai/api-keys",
    noteKey: "guide.mistralNote",
    recommended: false,
    local: false,
    stepKeys: [
      "guide.mistralStep1",
      "guide.mistralStep2",
      "guide.mistralStep3",
      "guide.mistralStep4",
    ],
  },
  {
    name: "OpenRouter",
    brand: "OpenRouter",
    keyFormat: "sk-or-v1-…",
    url: "https://openrouter.ai/keys",
    urlLabel: "openrouter.ai/keys",
    noteKey: "guide.openRouterNote",
    recommended: false,
    local: false,
    stepKeys: [
      "guide.openRouterStep1",
      "guide.openRouterStep2",
      "guide.openRouterStep3",
      "guide.openRouterStep4",
    ],
  },
  {
    name: "Hugging Face",
    brand: "Hugging Face",
    keyFormat: "hf_…",
    url: "https://huggingface.co/settings/tokens",
    urlLabel: "huggingface.co/settings/tokens",
    noteKey: "guide.hfNote",
    recommended: false,
    local: false,
    stepKeys: [
      "guide.hfStep1",
      "guide.hfStep2",
      "guide.hfStep3",
      "guide.hfStep4",
    ],
  },
];

const LOCAL_PROVIDERS = PROVIDER_GUIDES.filter((p) => p.local);
const CLOUD_PROVIDERS = PROVIDER_GUIDES.filter((p) => !p.local);

// Providers auto-detected purely from the API key prefix.
const AUTO_DETECTED = [
  "OpenRouter",
  "OpenAI",
  "Anthropic",
  "Google Gemini",
  "Groq",
  "Hugging Face",
  "Mistral",
  "DeepSeek",
  "Cohere",
  "X.AI (Grok)",
  "Together",
  "Fireworks",
  "DeepInfra",
  "Qwen (Alibaba)",
  "MiniMax",
  "NVIDIA",
  "Aleph Alpha",
  "GitHub Copilot",
];

/**
 * Renders `backtick` spans as real inline code. The step copy was written with
 * backticks around commands and URLs; without this they render as literal
 * backtick characters, which reads like a typo.
 */
function renderInline(text: string) {
  return text.split(/(`[^`]+`)/g).map((part, i) =>
    part.length > 2 && part.startsWith("`") && part.endsWith("`") ? (
      <code
        key={i}
        className="rounded border border-[#333333] bg-[#121212] px-1 py-px font-mono text-[11.5px] text-[#d4d4d4]"
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

function CopyCode({ code }: { code: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  }, [code]);

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="flex shrink-0 items-center gap-1.5 rounded-md border border-[#333333] bg-[#242424] px-2.5 py-1.5 text-[11px] font-medium text-[#9a9a9a] transition hover:border-[#d4d4d4] dc-l-adh hover:text-[#d4d4d4]"
    >
      {copied ? (
        <>
          <Check size={12} className="text-[#d4d4d4] dc-l-a" />
          {t("common.copied")}
        </>
      ) : (
        <>
          <Copy size={12} />
          {t("common.copy")}
        </>
      )}
    </button>
  );
}

const RESET_CODE = `// Remove all OrcaChat settings, keys & preferences
Object.keys(localStorage)
  .filter((k) => k.startsWith("orcachat"))
  .forEach((k) => localStorage.removeItem(k));

// Delete the chat database (all conversations)
indexedDB.deleteDatabase("orcachat_chats");
`.trim();

const FULL_RESET_CODE = `// Backup: the browser will ask for confirmation
localStorage.clear();

// Delete the chat database (all conversations)
indexedDB.deleteDatabase("orcachat_chats");
`.trim();

/** Small labelled card used across the "Supported models" and "Reset" tabs. */
function Section({
  icon,
  title,
  tone = "default",
  children,
}: {
  icon?: React.ReactNode;
  title: string;
  tone?: "default" | "danger";
  children: React.ReactNode;
}) {
  const danger = tone === "danger";
  return (
    <section
      className={`overflow-hidden rounded-xl border ${
        danger ? "border-[#f5f5f5]/40" : "border-[#333333]"
      } bg-[#0a0a0a]`}
    >
      <div
        className={`flex items-center gap-2.5 border-b px-4 py-3 ${
          danger ? "border-[#f5f5f5]/25" : "border-[#242424]"
        }`}
      >
        {icon && (
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
              danger ? "bg-[#3a3a3a]/15 text-[#f5f5f5]" : "bg-[#121212] text-[#e5e5e5] dc-l-a"
            }`}
          >
            {icon}
          </span>
        )}
        <h3 className="min-w-0 truncate text-[13.5px] font-semibold text-[#f5f5f5]">
          {title}
        </h3>
      </div>
      <div className="px-4 py-3.5">{children}</div>
    </section>
  );
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5 text-[12.5px] leading-relaxed text-[#d4d4d4]">
      <Check size={13} className="mt-0.5 shrink-0 text-[#d4d4d4] dc-l-a" />
      <span className="min-w-0">{children}</span>
    </li>
  );
}

function CodeBlock({ code, caption }: { code: string; caption: string }) {
  return (
    <div className="overflow-hidden rounded-lg border border-[#333333]">
      <pre className="overflow-x-auto bg-[#050505] p-4 font-mono text-[11.5px] leading-relaxed text-[#d4d4d4]">
        {code}
      </pre>
      <div className="flex items-center justify-between gap-3 border-t border-[#333333] bg-[#121212] px-3.5 py-2">
        <span className="min-w-0 truncate text-[11px] text-[#9a9a9a]">
          {caption}
        </span>
        <CopyCode code={code} />
      </div>
    </div>
  );
}

function IntroBanner() {
  const t = useT();
  return (
    <div className="flex items-start gap-3.5 rounded-xl border border-[#333333] bg-[#0a0a0a] p-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#121212]">
        <ShieldCheck size={18} className="text-[#e5e5e5] dc-l-a" aria-hidden="true" />
      </span>
      <div className="min-w-0 space-y-1.5 text-[12.5px] leading-relaxed text-[#9a9a9a]">
        <p>
          <span className="font-semibold text-[#f5f5f5]">
            {t("guide.dataLocal")}
          </span>{" "}
          {t("guide.dataLocalDesc")}
        </p>
        <p>{t("guide.freeTierDesc")}</p>
      </div>
    </div>
  );
}

/** Collapsible provider entry: summary stays visible, steps reveal on demand. */
function ProviderCard({
  provider,
  expanded,
  onToggle,
}: {
  provider: Provider;
  expanded: boolean;
  onToggle: () => void;
}) {
  const t = useT();
  const panelId = `provider-panel-${provider.name.replace(/\s+/g, "-").toLowerCase()}`;
  return (
    <div
      className={`overflow-hidden rounded-xl border bg-[#0a0a0a] transition-colors ${
        expanded ? "border-[#4d4d4d]" : "border-[#333333]"
      }`}
    >
      <div className="flex items-center gap-2 px-3.5 py-3">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={panelId}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d4d4d4] dc-l-ar"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#121212] text-[12px] font-semibold text-[#9a9a9a]">
            {provider.brand.slice(0, 2).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate text-[14px] font-semibold text-[#f5f5f5]">
                {provider.name}
              </span>
              {provider.local && (
                <span className="shrink-0 rounded border border-[#333333] bg-[#121212] px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-wide text-[#9a9a9a]">
                  {t("guide.localBadge")}
                </span>
              )}
              {provider.recommended && (
                <span className="shrink-0 rounded border border-[#d4d4d4]/40 dc-l-ad-soft bg-[#3a3a3a]/15 dc-l-at px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-wide text-[#e5e5e5] dc-l-a">
                  {t("guide.recommendedBadge")}
                </span>
              )}
            </span>
            <span className="mt-0.5 block truncate text-[11.5px] text-[#9a9a9a]">
              {t(provider.noteKey)}
            </span>
          </span>
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={`shrink-0 text-[#9a9a9a] transition-transform duration-200 ${
              expanded ? "rotate-180" : ""
            }`}
          />
        </button>
        <a
          href={provider.url}
          target="_blank"
          rel="noopener noreferrer"
          title={provider.urlLabel}
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#121212] px-3 py-2 text-[11px] font-medium text-[#9a9a9a] transition hover:border-[#d4d4d4] dc-l-adh hover:text-[#e5e5e5] dc-l-a"
        >
          <ExternalLink size={11} />
          {t("guide.getKey")}
        </a>
      </div>

      {expanded && (
        <div id={panelId} className="border-t border-[#242424] px-4 py-4">
          <p className="mb-3 flex flex-wrap items-center gap-2 text-[11.5px] text-[#9a9a9a]">
            <span>{t("guide.apiKeyFormat")}</span>
            <code className="rounded border border-[#333333] bg-[#121212] px-1.5 py-px font-mono text-[11px] text-[#d4d4d4]">
              {provider.keyFormat}
            </code>
          </p>
          <ol className="space-y-2.5">
            {provider.stepKeys.map((key, j) => (
              <li key={j} className="flex gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#121212] text-[10.5px] font-semibold text-[#9a9a9a]">
                  {j + 1}
                </span>
                <span className="min-w-0 text-[12.5px] leading-relaxed text-[#9a9a9a]">
                  {renderInline(t(key))}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export default function Guide({ onClose }: GuideProps) {
  const t = useT();
  const [tab, setTab] = useState<TabId>("keys");
  const [expanded, setExpanded] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const isLight = getTheme() === "light";

  // Same dialog contract as the other panels: Escape closes, focus is trapped,
  // the page behind does not scroll, and focus returns to the trigger.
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
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
    };
    focusables()[0]?.focus?.();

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

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-[#050505]/70 p-3 backdrop-blur-[2px] sm:p-6"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-title"
        tabIndex={-1}
        className="flex h-[min(680px,88vh)] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#333333] bg-[#121212] shadow-2xl ring-1 ring-black/40 animate-in zoom-in-95 duration-150"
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
                id="guide-title"
                className="truncate text-[16px] font-semibold leading-tight text-[#f5f5f5]"
              >
                {t("guide.title")}
              </h2>
              <p className="truncate text-[12px] leading-tight text-[#9a9a9a]">
                {t("guide.subtitle")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("guide.close")}
            className="shrink-0 rounded-md p-1.5 text-[#9a9a9a] transition hover:bg-[#242424] hover:text-[#f5f5f5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d4d4d4] dc-l-ar"
          >
            <X size={18} />
          </button>
        </div>

        {/* ============ TABS ============ */}
        <div
          role="tablist"
          aria-label={t("guide.navLabel")}
          className="flex shrink-0 items-center gap-1 border-b border-[#333333] bg-[#0a0a0a] px-2 sm:px-3"
        >
          {TABS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-[13px] font-medium transition ${
                  active
                    ? "border-[#e5e5e5] dc-l-ad text-[#f5f5f5]"
                    : "border-transparent text-[#9a9a9a] hover:text-[#d4d4d4]"
                }`}
              >
                <span className={active ? "text-[#e5e5e5] dc-l-a" : "text-[#9a9a9a]"}>
                  {item.icon}
                </span>
                {t(item.labelKey)}
              </button>
            );
          })}
        </div>

        {/* ============ CONTENT ============ */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
          {tab === "keys" && (
            <div className="space-y-6">
              <IntroBanner />

              {/* How it works — the three actions, up front */}
              <ol className="grid gap-3 sm:grid-cols-3">
                {[
                  {
                    n: 1,
                    title: t("guide.step1Title"),
                    body: t("guide.step1Body"),
                  },
                  {
                    n: 2,
                    title: t("guide.step2Title"),
                    body: t("guide.step2Body"),
                  },
                  {
                    n: 3,
                    title: t("guide.step3Title"),
                    body: t("guide.step3Body"),
                  },
                ].map((s) => (
                  <li
                    key={s.n}
                    className="rounded-xl border border-[#333333] bg-[#0a0a0a] px-4 py-3.5"
                  >
                    <span className="mb-2 flex h-6 w-6 items-center justify-center rounded-lg bg-[#3a3a3a]/15 dc-l-at text-[11px] font-semibold text-[#e5e5e5] dc-l-a">
                      {s.n}
                    </span>
                    <p className="text-[13px] font-semibold text-[#f5f5f5]">
                      {s.title}
                    </p>
                    <p className="mt-1 text-[12px] leading-relaxed text-[#9a9a9a]">
                      {s.body}
                    </p>
                  </li>
                ))}
              </ol>

              {/* Local providers */}
              <section>
                <h3 className="mb-1 flex items-center gap-2 text-[13px] font-semibold text-[#f5f5f5]">
                  <Server size={14} className="text-[#e5e5e5] dc-l-a" />
                  {t("guide.localHeading")}
                </h3>
                <p className="mb-3 text-[12px] text-[#9a9a9a]">
                  {t("guide.localHint")}
                </p>
                <div className="space-y-2.5">
                  {LOCAL_PROVIDERS.map((p) => (
                    <ProviderCard
                      key={p.name}
                      provider={p}
                      expanded={expanded === p.name}
                      onToggle={() =>
                        setExpanded((prev) => (prev === p.name ? null : p.name))
                      }
                    />
                  ))}
                </div>
              </section>

              {/* Cloud providers */}
              <section>
                <h3 className="mb-1 flex items-center gap-2 text-[13px] font-semibold text-[#f5f5f5]">
                  <Cloud size={14} className="text-[#e5e5e5] dc-l-a" />
                  {t("guide.cloudHeading")}
                </h3>
                <p className="mb-3 text-[12px] text-[#9a9a9a]">
                  {t("guide.cloudHint")}
                </p>
                <div className="space-y-2.5">
                  {CLOUD_PROVIDERS.map((p) => (
                    <ProviderCard
                      key={p.name}
                      provider={p}
                      expanded={expanded === p.name}
                      onToggle={() =>
                        setExpanded((prev) => (prev === p.name ? null : p.name))
                      }
                    />
                  ))}
                </div>
              </section>

              <p className="flex items-start gap-2 rounded-xl border border-[#333333] bg-[#0a0a0a] px-4 py-3 text-[12px] leading-relaxed text-[#9a9a9a]">
                <KeyRound size={13} className="mt-0.5 shrink-0" />
                <span className="min-w-0">{t("guide.otherProvider")}</span>
              </p>
            </div>
          )}

          {tab === "models" && (
            <div className="space-y-4">
              <Section title={t("guide.freeTier")}>
                <p className="text-[12.5px] leading-relaxed text-[#9a9a9a]">
                  {t("guide.freeTierLead")}{" "}
                  <span className="font-medium text-[#f5f5f5]">
                    {t("guide.freeTierQuota")}
                  </span>
                  {t("guide.freeTierTail")}
                </p>
              </Section>

              <Section title={t("guide.ownKey")}>
                <p className="mb-3 text-[12px] leading-relaxed text-[#9a9a9a]">
                  {t("guide.ownKeyBody")}
                </p>
                <ul className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
                  {AUTO_DETECTED.map((name) => (
                    <Bullet key={name}>{name}</Bullet>
                  ))}
                  <li className="flex gap-2.5 text-[12.5px] leading-relaxed text-[#d4d4d4] sm:col-span-2">
                    <Check
                      size={13}
                      className="mt-0.5 shrink-0 text-[#d4d4d4] dc-l-a"
                    />
                    <span className="min-w-0">{t("guide.anyEndpoint")}</span>
                  </li>
                </ul>
              </Section>

              <Section title={t("guide.localModels")}>
                <ul className="space-y-1.5">
                  <Bullet>
                    {t("guide.localOllama")}{" "}
                    <code className="rounded border border-[#333333] bg-[#121212] px-1 py-px font-mono text-[11.5px] text-[#d4d4d4]">
                      http://localhost:11434
                    </code>
                  </Bullet>
                  <Bullet>
                    {t("guide.localLmStudio")}{" "}
                    <code className="rounded border border-[#333333] bg-[#121212] px-1 py-px font-mono text-[11.5px] text-[#d4d4d4]">
                      http://localhost:1234/v1
                    </code>
                  </Bullet>
                </ul>
                <p className="mt-3.5 flex items-start gap-2 border-t border-[#242424] pt-3 text-[11.5px] leading-relaxed text-[#9a9a9a]">
                  <ShieldCheck size={12} className="mt-0.5 shrink-0" />
                  <span className="min-w-0">{t("guide.localPrivacy")}</span>
                </p>
              </Section>

              <Section
                title={t("guide.imageGeneration")}
              >
                <p className="mb-3 text-[12.5px] leading-relaxed text-[#9a9a9a]">
                  {t("guide.imageBodyOpen")}{" "}
                  <span className="font-medium text-[#f5f5f5]">+</span>
                  {t("guide.imageBodyPick")}{" "}
                  <span className="font-medium text-[#f5f5f5]">
                    {t("guide.imageCaption")}
                  </span>
                  {t("guide.imageBodyTail")}
                </p>
                <ul className="space-y-1.5">
                  <Bullet>{t("guide.imageModel")}</Bullet>
                  <Bullet>{t("guide.imageDaily")}</Bullet>
                  <Bullet>{t("guide.imageRegenerate")}</Bullet>
                  <Bullet>{t("guide.imageStorage")}</Bullet>
                </ul>
                <p className="mt-3.5 border-t border-[#242424] pt-3 text-[11.5px] leading-relaxed text-[#9a9a9a]">
                  {t("guide.imageEncoding")}
                </p>
              </Section>
            </div>
          )}

          {tab === "reset" && (
            <div className="space-y-4">
              <IntroBanner />

              <Section title={t("guide.clearAll")}>
                <p className="text-[12.5px] leading-relaxed text-[#9a9a9a]">
                  {t("guide.clearAllBody")}
                </p>
              </Section>

              <Section title={t("guide.optionA")}>
                <p className="mb-3 text-[12px] leading-relaxed text-[#9a9a9a]">
                  {t("guide.optionABody")}
                </p>
                <CodeBlock
                  code={RESET_CODE}
                  caption={t("guide.optionACaption")}
                />
              </Section>

              <Section
                title={t("guide.optionB")}
                tone="danger"
              >
                <p className="mb-3 text-[12px] leading-relaxed text-[#9a9a9a]">
                  {t("guide.optionBBody")}
                </p>
                <CodeBlock
                  code={FULL_RESET_CODE}
                  caption={t("guide.optionBCaption")}
                />
              </Section>

              <p className="flex items-start gap-2 rounded-xl border border-[#333333] bg-[#0a0a0a] px-4 py-3 text-[12px] leading-relaxed text-[#9a9a9a]">
                <ShieldCheck size={13} className="mt-0.5 shrink-0" />
                <span className="min-w-0">{t("guide.resetOutro")}</span>
              </p>
            </div>
          )}
        </div>

        {/* ============ FOOTER ============ */}
        <div className="flex shrink-0 items-center justify-center gap-1.5 border-t border-[#333333] bg-[#0a0a0a] px-6 py-3">
          <p className="flex items-center gap-1.5 text-center text-[11px] text-[#9a9a9a]">
            <ShieldCheck size={11} />
            {t("guide.footer")}
          </p>
        </div>
      </div>
    </div>
  );
}
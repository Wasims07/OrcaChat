"use client";

import { useRef, useState } from "react";
import {
  X,
  Loader2,
  Globe,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  HelpCircle,
} from "lucide-react";
import { selectVerdictForUrl } from "@/lib/linkSafety";
import { useT } from "@/lib/i18n";

type LinkPreviewData = {
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string | null;
  favicon: string | null;
};

type SafetyVerdict = "safe" | "caution" | "unsafe" | "unknown";

type SafetyLabelKey = "link.safe" | "link.caution" | "link.unsafe" | "link.unknown";

type SafetySignal = {
  source: string;
  severity: string;
  reason: string;
  detail: string | null;
  tags?: string[];
};

type SafetyResponse = {
  verdict: SafetyVerdict;
  signals: SafetySignal[];
};

const SAFETY_VIEW: Record<
  SafetyVerdict,
  { icon: typeof ShieldCheck; text: string; labelKey: SafetyLabelKey; chip: string }
> = {
  safe: {
    icon: ShieldCheck,
    text: "text-[#d4d4d4] dc-l-a",
    labelKey: "link.safe",
    chip: "border-[#d4d4d4]/30 dc-l-ad-soft bg-[#3a3a3a]/10 dc-l-at text-[#d4d4d4] dc-l-a",
  },
  caution: {
    icon: ShieldAlert,
    text: "text-[#a3a3a3]",
    labelKey: "link.caution",
    chip: "border-[#a3a3a3]/30 bg-[#2a2a2a]/10 text-[#2a2a2a]",
  },
  unsafe: {
    icon: ShieldAlert,
    text: "text-[#f5f5f5]",
    labelKey: "link.unsafe",
    chip: "border-[#f5f5f5]/30 bg-[#3a3a3a]/10 text-[#f5f5f5]",
  },
  unknown: {
    icon: HelpCircle,
    text: "text-[#9a9a9a]",
    labelKey: "link.unknown",
    chip: "border-[#333333] bg-[#242424] text-[#9a9a9a]",
  },
};

type LinkPreviewProps = {
  url: string;
  data: LinkPreviewData | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
};

function getDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function LinkPreview({
  url,
  data,
  loading,
  error,
  onClose,
}: LinkPreviewProps) {
  const t = useT();
  const domain = getDomain(url);
  const [safety, setSafety] = useState<{
    url: string;
    status: SafetyVerdict;
    signals: SafetySignal[];
  } | null>(null);

  // The verdict belongs to the URL it was fetched for, so it is stored keyed by
  // that URL and only shown while it still matches. ChatInput reuses this
  // component across URL changes (it renders no `key`), so without this the
  // previous link's verdict is displayed against the new one.
  const currentSafety = selectVerdictForUrl(safety, url);
  const safetyView = currentSafety ? SAFETY_VIEW[currentSafety.status] : null;
  const safetyLabel = safetyView ? t(safetyView.labelKey) : null;
  const SafetyIcon = safetyView?.icon ?? ShieldCheck;

  // Keyed by URL as well, so switching links mid-check does not leave the shield
  // spinning for a request the user can no longer see.
  const [checkingUrl, setCheckingUrl] = useState<string | null>(null);
  const checkingSafety = checkingUrl === url;

  // Identifies the newest in-flight request so a slow reply for an old URL
  // cannot overwrite a newer result.
  const requestedUrlRef = useRef<string | null>(null);

  async function checkSafety() {
    if (checkingSafety) return;
    const requested = url;
    requestedUrlRef.current = requested;
    setCheckingUrl(requested);
    try {
      const res = await fetch(`/api/link-check?url=${encodeURIComponent(requested)}`);
      if (!res.ok) throw new Error("Safety check unavailable");
      const result = (await res.json()) as SafetyResponse;
      if (requestedUrlRef.current !== requested) return;
      setSafety({ url: requested, status: result.verdict, signals: result.signals ?? [] });
    } catch {
      if (requestedUrlRef.current !== requested) return;
      setSafety({ url: requested, status: "unknown", signals: [] });
    } finally {
      if (requestedUrlRef.current === requested) setCheckingUrl(null);
    }
  }

  return (
    <div
      className={`
        animate-in fade-in slide-in-from-bottom-2 duration-200
        relative overflow-hidden rounded-md border
        border-[#333333] bg-[#121212]
      `}
    >
      <button
        type="button"
        onClick={onClose}
        className={`
          absolute left-1.5 top-1.5 z-10
          flex h-6 w-6 items-center justify-center
          rounded-md bg-black/40 text-[#9a9a9a]
          backdrop-blur-sm transition
          hover:bg-black/60 hover:text-[#d4d4d4]
        `}
        title={t("link.remove")}
      >
        <X size={13} />
      </button>

      <>
      {data?.image && (
        <div className="h-20 w-full overflow-hidden bg-[#0a0a0a]">
          {/* eslint-disable @next/next/no-img-element -- external OG image */}
          <img
            src={data.image}
            alt=""
            className="h-full w-full object-cover"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
          {/* eslint-enable @next/next/no-img-element */}
        </div>
      )}

      <div className="flex items-start gap-2.5 p-2.5">
        {data?.favicon && (
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#333333] bg-[#0a0a0a]">
            {/* eslint-disable @next/next/no-img-element -- external favicon */}
            <img
              src={data.favicon}
              alt=""
              className="h-3.5 w-3.5"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
            {/* eslint-enable @next/next/no-img-element */}
          </div>
        )}

        <div className="min-w-0 flex-1" style={{ minWidth: 0 }}>
          {loading ? (
            <div className="flex items-center gap-2 py-1">
              <Loader2 size={14} className="animate-spin text-[#e5e5e5] dc-l-a" />
              <span className="text-xs text-[#9a9a9a]">{t("common.loadingPreview")}</span>
            </div>
          ) : error ? (
            <div className="py-1">
              <div className="flex items-center gap-1.5">
                <Globe size={13} className="shrink-0 text-[#9a9a9a]" />
                <span className="truncate text-xs font-medium text-[#d4d4d4]">
                  {domain}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#9a9a9a]">
                {t("link.unavailable")}
              </p>
            </div>
          ) : data ? (
            <>
              <div className="flex items-center gap-1.5">
                {data.siteName && (
                  <span className="truncate text-[11px] font-medium text-[#9a9a9a]">
                    {data.siteName}
                  </span>
                )}
                {data.siteName && (
                  <span className="text-[#4d4d4d]">·</span>
                )}
                <span className="truncate text-[11px] text-[#9a9a9a]">
                  {domain}
                </span>
              </div>
              {data.title && (
                <p className="mt-0.5 line-clamp-1 text-[13px] font-medium leading-snug text-[#d4d4d4]">
                  {data.title}
                </p>
              )}
              {data.description && (
                <p className="mt-0.5 line-clamp-1 text-xs leading-snug text-[#9a9a9a]">
                  {data.description}
                </p>
              )}
              {currentSafety && safetyView && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[11px] font-medium ${safetyView.chip}`}
                  >
                    {safetyLabel}
                  </span>
                  {currentSafety.signals.slice(0, 2).map((signal, index) => (
                    <span key={index} className="text-[11px] leading-tight text-[#9a9a9a]">
                      {signal.reason}
                      {signal.detail ? ` (${signal.detail})` : ""}
                      {/* Submitter-supplied free text. Display only — it must never
                          influence the verdict or the colour above. */}
                      {signal.tags && signal.tags.length > 0 && (
                        <span className="text-[#7a7a7a]">
                          {t("link.alsoTagged", { tags: signal.tags.join(", ") })}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </>
          ) : null}
        </div>

        <button
          type="button"
          onClick={checkSafety}
          disabled={checkingSafety}
          aria-label={safetyLabel ?? t("link.checkSafety")}
          aria-live="polite"
          className={`
            mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center
            rounded-md transition
            ${safetyView ? safetyView.text : "text-[#9a9a9a] hover:text-[#d4d4d4]"}
            ${safetyView ? "" : "hover:bg-[#242424]"}
            ${checkingSafety ? "cursor-wait opacity-50" : ""}
          `}
          title={checkingSafety ? t("link.checking") : (safetyLabel ?? t("link.checkSafety"))}
        >
          {checkingSafety ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <SafetyIcon size={14} />
          )}
        </button>

        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="
            mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center
            rounded-md text-[#9a9a9a] transition
            hover:bg-[#242424] hover:text-[#d4d4d4]
          "
          title={t("link.open")}
        >
          <ExternalLink size={14} />
        </a>
      </div>
      </>
    </div>
  );
}
"use client";

import { useState, useEffect } from "react";
import {
  ShieldCheck,
  Lock,
  Globe,
  Server,
  Cookie,
  ExternalLink,
  Check,
} from "lucide-react";

import {
  hasSeenPrivacyNotice,
  hasPrivacyConsent,
  grantPrivacyConsent,
  markPrivacyNoticeSeen,
} from "@/lib/profile";
import { useT, type Dictionary } from "@/lib/i18n";

type PrivacyNoticeProps = {
  onOpenPrivacy: () => void;
};

const HIGHLIGHTS: {
  icon: typeof Lock;
  titleKey: keyof Dictionary & string;
  descKey: keyof Dictionary & string;
}[] = [
  {
    icon: Lock,
    titleKey: "notice.storage.title",
    descKey: "notice.storage.desc",
  },
  {
    icon: Globe,
    titleKey: "notice.providers.title",
    descKey: "notice.providers.desc",
  },
  {
    icon: Server,
    titleKey: "notice.tracking.title",
    descKey: "notice.tracking.desc",
  },
  {
    icon: Cookie,
    titleKey: "notice.collection.title",
    descKey: "notice.collection.desc",
  },
];

export default function PrivacyNotice({ onOpenPrivacy }: PrivacyNoticeProps) {
  const t = useT();
  const [visible, setVisible] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);

  useEffect(() => {
    if (!hasSeenPrivacyNotice() && !hasPrivacyConsent()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  const accept = () => {
    grantPrivacyConsent();
    setAcknowledged(true);
    setTimeout(() => setVisible(false), 600);
  };

  const dismiss = () => {
    markPrivacyNoticeSeen();
    setAcknowledged(true);
    setTimeout(() => setVisible(false), 600);
  };

  return (
    <div className="fixed inset-0 z-[210] flex items-center justify-center px-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className={`
          relative flex w-full max-w-lg flex-col
          max-h-[90vh]
          rounded-lg border border-[#333333] bg-[#0a0a0a]
          shadow-[0_32px_80px_rgba(0, 0, 0, 0.7)]
          animate-in zoom-in-95 duration-300
          max-sm:max-w-[92vw] max-sm:max-h-[85vh]
          ${acknowledged ? "animate-out zoom-out-95 fade-out duration-300" : ""}
        `}
      >
        {/* Top accent line */}
        <div className="h-[2px] w-full shrink-0 rounded-t-lg bg-gradient-to-r from-transparent via-[#3a3a3a] dc-l-grad to-transparent" />

        {/* Header with OrcaChat logo */}
        <div className="flex shrink-0 items-center justify-center gap-2.5 px-6 pt-5 pb-2 max-sm:px-4 max-sm:pt-4 max-sm:pb-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/icon-dark.svg"
            alt={t("notice.appName")}
            width={32}
            height={32}
            className="h-8 w-8 rounded-md object-contain select-none max-sm:h-6 max-sm:w-6 hidden dark:block"
          />
          <img
            src="/brand/icon-light.svg"
            alt={t("notice.appName")}
            width={32}
            height={32}
            className="h-8 w-8 rounded-md object-contain select-none max-sm:h-6 max-sm:w-6 block dark:hidden"
          />
          <span className="text-[17px] font-bold tracking-tight text-[#f5f5f5] max-sm:text-[15px]">
            {t("notice.appName")}
          </span>
          <span className="ml-1 rounded-full border border-[#333333] bg-[#242424] px-2 py-0.5 text-[10px] font-medium text-[#9a9a9a]">
            {t("notice.badge")}
          </span>
        </div>

        {/* Scrollable content area */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 max-sm:px-4 max-sm:py-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#d4d4d4]/20 dc-l-ad-soft bg-[#3a3a3a]/10 dc-l-at max-sm:h-8 max-sm:w-8">
              <ShieldCheck size={18} className="text-[#e5e5e5] dc-l-a max-sm:h-4 max-sm:w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-[#f5f5f5] max-sm:text-[13px]">
                {t("notice.title")}
              </p>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#9a9a9a] max-sm:text-[12px]">
                {t("notice.intro")}
              </p>
            </div>
          </div>

          {/* Highlight list */}
          <div className="mt-4 space-y-2.5 max-sm:mt-3 max-sm:space-y-2">
            {HIGHLIGHTS.map((item) => (
              <div key={item.titleKey} className="flex gap-3 max-sm:gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#333333] bg-[#121212] max-sm:h-7 max-sm:w-7">
                  <item.icon size={14} className="text-[#9a9a9a] max-sm:h-3.5 max-sm:w-3.5" />
                </div>
                <div className="min-w-0 pt-0.5">
                  <p className="text-[13px] font-medium text-[#d4d4d4] max-sm:text-[12px]">
                    {t(item.titleKey)}
                  </p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-[#9a9a9a] max-sm:text-[11.5px]">
                    {t(item.descKey)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Divider */}
          <div className="my-4 h-px bg-[#242424] max-sm:my-3" />

          {/* Bottom note */}
          <p className="text-[11.5px] leading-relaxed text-[#7a7a7a] max-sm:text-[11px]">
            {t("notice.acknowledge")}{" "}
            <button
              type="button"
              onClick={() => {
                markPrivacyNoticeSeen();
                setVisible(false);
                onOpenPrivacy();
              }}
              className="inline-flex items-center gap-0.5 font-medium text-[#e5e5e5] dc-l-a transition hover:text-[#ffffff] dc-l-a"
            >
              {t("settings.legal.privacyPolicy")}
              <ExternalLink size={10} />
            </button>
          </p>
        </div>

        {/* Actions — pinned to bottom */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#242424] bg-[#121212] px-6 py-3 rounded-b-lg max-sm:px-4 max-sm:py-2.5">
          <button
            type="button"
            onClick={dismiss}
            className="rounded-md border border-[#333333] px-3.5 py-1.5 text-[12.5px] font-medium text-[#9a9a9a] transition hover:bg-[#242424] hover:text-[#d4d4d4]"
          >
            {t("common.dismiss")}
          </button>
          <button
            type="button"
            onClick={accept}
            className="flex items-center gap-1.5 rounded-md bg-[#3a3a3a] dc-l-ab px-4 py-1.5 text-[12.5px] font-medium text-white transition hover:bg-[#4a4a4a] dc-l-abh"
          >
            <Check size={14} strokeWidth={2.5} />
            {t("notice.accept")}
          </button>
        </div>
      </div>
    </div>
  );
}
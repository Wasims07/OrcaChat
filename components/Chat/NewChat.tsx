"use client";

import { useState, useEffect } from "react";
import { getTheme, resolveTheme, THEME_UPDATED_EVENT } from "@/lib/profile";
import { useT } from "@/lib/i18n";

/**
 * Capability badges for the empty state.
 *
 * Deliberately NOT generic marketing ("runs locally", "bring your own key",
 * "web search built-in"). Two reasons. First, "Runs 100% locally" is false for
 * this app as shipped: the server proxies every model request and the search
 * tier calls external engines, so nothing is fully local except persistence.
 * Second, the generic version told a visitor nothing they could not already
 * assume of any chat app.
 *
 * These name the parts that are genuinely unusual and that a first-time visitor
 * would otherwise never discover: a research pipeline that reads whole pages
 * rather than snippets, generated documents with an editable preview, and an
 * engine ladder that keeps working with no keys at all.
 *
 * Held as dictionary keys rather than copy, so the badge text is translated.
 */
const BADGES = [
  "newChat.badgeResearch",
  "newChat.badgeDocuments",
  "newChat.badgeEngines",
] as const;

export default function NewChat() {
  const t = useT();
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const t = setTimeout(() => {
      setMounted(true);
      setTheme(resolveTheme(getTheme()));
    }, 0);
    const onTheme = () => setTheme(resolveTheme(getTheme()));
    window.addEventListener(THEME_UPDATED_EVENT, onTheme);
    return () => {
      clearTimeout(t);
      window.removeEventListener(THEME_UPDATED_EVENT, onTheme);
    };
  }, []);

  return (
    <div className="flex flex-col items-center px-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/icon-dark.svg"
        alt="OrcaChat"
        draggable={false}
        className="mb-9 h-24 w-24 object-contain select-none hidden dark:block"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/icon-light.svg"
        alt="OrcaChat"
        draggable={false}
        className="mb-9 h-24 w-24 object-contain select-none block dark:hidden"
      />
      <h1 className="text-center text-[28px] font-semibold leading-[1.1] tracking-[-0.035em] text-[#f5f5f5] sm:text-[40px]">
        {t("newChat.title")}
      </h1>
      <p className="mt-3 max-w-md text-center text-[15px] leading-relaxed text-[#9a9a9a]">
        {t("newChat.subtitle")}
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
        {BADGES.map((b) => (
          <span
            key={b}
            className="rounded-full border border-[#333333] bg-[#121212] px-3.5 py-1.5 text-[12px] font-medium text-[#7a7a7a]"
          >
            {t(b)}
          </span>
        ))}
      </div>
    </div>
  );
}

"use client";

import { useState, useEffect } from "react";
import {
  Plus,
  PanelLeftClose,
  User,
  StickyNote,
  Settings as SettingsIcon,
} from "lucide-react";

import ChatHistory from "@/components/Sidebar/ChatHistory";
import ChatSearch from "@/components/Sidebar/ChatSearch";
import SettingsModal from "@/components/Settings/SettingsModal";
import { useT } from "@/lib/i18n";
import {
  getUserName,
  PROFILE_UPDATED_EVENT,
  getTheme,
  resolveTheme,
  THEME_UPDATED_EVENT,
} from "@/lib/profile";

type SidebarProps = {
  isOpen: boolean;
  onClose: () => void;
  activeChatId?: string | null;
  onNewChat?: () => void;
  onOpenNotes?: () => void;
  onSelectChat?: (chatId: string) => void;
  onSelectSearchHit?: (chatId: string, messageId: number) => void;
  onDeleteChat?: (chatId: string) => void;
  onRequestOpen?: () => void;
};

export default function Sidebar({
  isOpen,
  onClose,
  activeChatId,
  onNewChat,
  onOpenNotes,
  onSelectChat,
  onSelectSearchHit,
  onDeleteChat,
  onRequestOpen,
}: SidebarProps) {
  const t = useT();
  const [showSettings, setShowSettings] = useState(false);
  const [settingsLegalView, setSettingsLegalView] = useState<
    "terms" | "privacy" | null
  >(null);
  const [userName, setUserName] = useState(getUserName);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [mounted, setMounted] = useState(false);

  // ✅ Hydrate profile (SSR-safe) and stay in sync with edits
  useEffect(() => {
    if (typeof window === "undefined") return;
    // Defer the initial hydration read so SSR output and the first client
    // render stay identical (avoids a React hydration mismatch) while keeping
    // synchronous setState out of the effect body.
    const t = setTimeout(() => {
      setMounted(true);
      setTheme(resolveTheme(getTheme()));
    }, 0);
    const onProfile = () => {
      setUserName(getUserName());
    };
    const onTheme = () => setTheme(resolveTheme(getTheme()));
    window.addEventListener(PROFILE_UPDATED_EVENT, onProfile);
    window.addEventListener(THEME_UPDATED_EVENT, onTheme);
    return () => {
      clearTimeout(t);
      window.removeEventListener(PROFILE_UPDATED_EVENT, onProfile);
      window.removeEventListener(THEME_UPDATED_EVENT, onTheme);
    };
  }, []);

  // Open Settings directly into a legal view (e.g. from the Privacy Notice),
  // re-opening the sidebar if needed so the modal stays reachable.
  useEffect(() => {
    const openSettings = (e: Event) => {
      const detail = (e as CustomEvent).detail as
        | { view?: "terms" | "privacy" }
        | undefined;
      onRequestOpen?.();
      setSettingsLegalView(detail?.view ?? null);
      setShowSettings(true);
    };
    window.addEventListener("orcachat-open-settings", openSettings);
    return () =>
      window.removeEventListener("orcachat-open-settings", openSettings);
  }, [onRequestOpen]);

  // After choosing a chat on a narrow (mobile/tablet) screen, close the
  // overlay drawer so the chat fills the viewport. Desktops are unaffected
  // because the sidebar stays docked there.
  const closeOnMobile = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      onClose();
    }
  };

  const handleNewChatClick = () => {
    onNewChat?.();
    closeOnMobile();
  };

  const handleNotesClick = () => {
    onOpenNotes?.();
    closeOnMobile();
  };

  const handleSelectChat = (id: string) => {
    onSelectChat?.(id);
    closeOnMobile();
  };

  const handleSearchHit = (chatId: string, messageId: number) => {
    onSelectSearchHit?.(chatId, messageId);
    closeOnMobile();
  };

  if (!isOpen) {
    return null;
  }

  return (
    <>
      {/* Mobile backdrop — only visible under the lg breakpoint */}
      <div
        className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="
          dc-sidebar
          fixed
          inset-y-0
          left-0
          z-50
          flex
          w-[280px]
          max-w-[85vw]
          flex-col
          overflow-hidden
          border-r
          border-[#242424]
          bg-[#0a0a0a]
          shadow-2xl
          animate-in
          slide-in-from-left
          duration-200

          lg:relative
          lg:z-40
          lg:max-w-none
          lg:shrink-0
          lg:shadow-none
          lg:animate-none
        "
      >
        {/* =====================
            HEADER — BRAND
        ===================== */}

        <div className="relative flex h-[60px] shrink-0 items-center px-4 border-b border-[#242424]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/icon-dark.svg"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="mr-2.5 h-8 w-8 shrink-0 object-contain select-none hidden dark:block"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/icon-light.svg"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="mr-2.5 h-8 w-8 shrink-0 object-contain select-none block dark:hidden"
          />
          <div className="leading-none">
            <span className="block text-[16px] font-semibold tracking-[-0.01em] text-[#d4d4d4]">
              OrcaChat
            </span>
            <span className="mt-1 block text-[10px] font-medium uppercase tracking-[0.14em] text-[#9a9a9a]">
              {t("sidebar.workspace")}
            </span>
          </div>

          <button
            onClick={onClose}
            className="ml-auto flex h-8 w-8 items-center justify-center rounded-md text-[#9a9a9a] transition-all hover:bg-[#242424] hover:text-[#d4d4d4] active:scale-95"
            title={t("sidebar.close")}
          >
            <PanelLeftClose size={17} strokeWidth={1.6} />
          </button>
        </div>

        {/* =====================
            NEW CHAT
        ===================== */}

        <div className="px-3 pt-3">
          <button
            onClick={handleNewChatClick}
            className="dc-new-chat group relative flex h-[42px] w-full items-center gap-2.5 overflow-hidden rounded-md border border-[#333333] bg-[#242424] px-3.5 text-left text-[14px] font-medium text-[#d4d4d4] transition-all duration-200 hover:border-[#d4d4d4] dc-l-adh hover:bg-[#333333] active:scale-[0.99]"
          >
            <Plus size={17} strokeWidth={2} className="text-[#9a9a9a] transition-transform duration-200 group-hover:rotate-90 group-hover:text-[#d4d4d4]" />
            <span>{t("sidebar.newChat")}</span>
          </button>

          <button
            onClick={handleNotesClick}
            className="group mt-2 flex h-[42px] w-full items-center gap-2.5 rounded-md border border-transparent px-3.5 text-left text-[14px] font-medium text-[#9a9a9a] transition-all duration-200 hover:border-[#333333] hover:bg-[#121212] hover:text-[#d4d4d4] active:scale-[0.99]"
          >
            <StickyNote size={17} strokeWidth={2} className="text-[#9a9a9a] transition-colors duration-200 group-hover:text-[#d4d4d4]" />
            <span>{t("sidebar.notes")}</span>
          </button>
        </div>

        {/* DIVIDER */}

        <div className="mx-4 my-3 border-t border-[#242424]" />

        {/* =====================
            CHAT HISTORY + SEARCH
        ===================== */}

        <ChatSearch onOpenHit={handleSearchHit}>
          <ChatHistory
            onSelectChat={handleSelectChat}
            onDeleteChat={onDeleteChat}
            activeChatId={activeChatId}
          />
        </ChatSearch>

        {/* =====================
            USER SECTION
        ===================== */}

        <div className="relative shrink-0 border-t border-[#242424] bg-[#121212] p-2.5">
          <button
            onClick={() => setShowSettings(true)}
            title={t("sidebar.settings")}
            aria-label={t("sidebar.openSettings")}
            className="dc-profile-btn group flex h-[52px] w-full items-center gap-3 rounded-md px-2.5 text-left transition-all hover:bg-[#242424]"
          >
            {/* AVATAR */}
            <div className="relative shrink-0">
              <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[#242424] text-[#9a9a9a]">
                <User size={18} strokeWidth={2} />
              </div>
            </div>

            {/* USER INFO */}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium leading-5 text-[#d4d4d4]">
                {userName}
              </p>
              <p className="truncate text-[12px] leading-4 text-[#9a9a9a]">
                {t("sidebar.tagline")}
              </p>
            </div>

            {/* SETTINGS */}
            <span className="flex h-7 w-7 items-center justify-center rounded-md text-[#9a9a9a] transition-all group-hover:bg-[#242424] group-hover:text-[#d4d4d4]">
              <SettingsIcon size={16} strokeWidth={1.8} />
            </span>
          </button>
        </div>
      </aside>

      {/* Settings Modal */}
      <SettingsModal
        isOpen={showSettings}
        onClose={() => {
          setShowSettings(false);
          setSettingsLegalView(null);
        }}
        onOpenChat={onSelectChat}
        openLegalView={settingsLegalView}
      />
    </>
  );
}

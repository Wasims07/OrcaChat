"use client";

import { useState, useCallback, useEffect } from "react";
import dynamic from "next/dynamic";
import MainChat from "@/components/Chat/MainChat";
import PrivacyNotice from "@/components/Settings/PrivacyNotice";
import { deleteChatSession } from "@/lib/chatStorage";

// Lazy-load the sidebar (its children — chat history, models manager, settings —
// are large and only needed once the user interacts with it).
const Sidebar = dynamic(() => import("@/components/Sidebar/Sidebar"), {
  ssr: false,
  loading: () => <div className="h-full w-[260px] shrink-0 animate-pulse bg-[#121212]" />,
});

// Lazy-load the notes workspace — only fetched when the user opens Notes.
const Notes = dynamic(() => import("@/components/Notes/Notes"), {
  ssr: false,
});

export default function Home() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  // Message to scroll-to/flash in the chat pane (set when opening a search
  // result from the sidebar). Cleared by MainChat once the message is shown.
  const [focusMessageId, setFocusMessageId] = useState<number | null>(null);
  // "chat" for the normal chat workspace, "notes" for the notes workspace.
  const [view, setView] = useState<"chat" | "notes">("chat");
  // Increments on every "New Chat" click. Even when the user is already on an
  // internally-created chat (where selectedChatId is null and unchanged), this
  // forces MainChat to reset to a brand-new empty conversation.
  const [newChatNonce, setNewChatNonce] = useState(0);

  // Start with the sidebar docked on desktop, drawer-closed on mobile.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.innerWidth >= 1024) {
      const t = setTimeout(() => setSidebarOpen(true), 0);
      return () => clearTimeout(t);
    }
  }, []);

  const handleNewChat = () => {
    setSelectedChatId(null);
    setActiveChatId(null);
    setView("chat");
    setNewChatNonce((n) => n + 1);
  };

  const handleSelectChat = (chatId: string) => {
    setSelectedChatId(chatId);
    setActiveChatId(chatId);
    setView("chat");
  };

  const handleSearchHit = (chatId: string, messageId: number) => {
    setSelectedChatId(chatId);
    setActiveChatId(chatId);
    setView("chat");
    setFocusMessageId(messageId);
  };

  const handleOpenNotes = () => {
    setView("notes");
  };

  const handleDeleteChat = (chatId: string) => {
    void deleteChatSession(chatId).then(() => {
      void fetch(`/api/documents/chat/${chatId}`, { method: "DELETE" }).catch(() => {});
      if (selectedChatId === chatId) {
        setSelectedChatId(null);
        setActiveChatId(null);
      }
    });
  };

  // Open Settings directly into the Privacy Policy view (used by the
  // first-use Privacy Notice), re-opening the sidebar if it was closed.
  const openPrivacySettings = useCallback(() => {
    window.dispatchEvent(
      new CustomEvent("orcachat-open-settings", { detail: { view: "privacy" } })
    );
  }, []);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#0a0a0a] h-dvh">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onRequestOpen={() => setSidebarOpen(true)}
        onNewChat={handleNewChat}
        onOpenNotes={handleOpenNotes}
        onSelectChat={handleSelectChat}
        onSelectSearchHit={handleSearchHit}
        onDeleteChat={handleDeleteChat}
        activeChatId={activeChatId}
      />
      {view === "notes" ? (
        <Notes
          sidebarOpen={sidebarOpen}
          onOpenSidebar={() => setSidebarOpen(true)}
        />
      ) : (
        <MainChat
          key={newChatNonce}
          sidebarOpen={sidebarOpen}
          onOpenSidebar={() => setSidebarOpen(true)}
          onChatIdChange={setActiveChatId}
          chatId={selectedChatId}
          focusMessageId={focusMessageId}
          onFocusMessageHandled={() => setFocusMessageId(null)}
        />
      )}
      <PrivacyNotice onOpenPrivacy={openPrivacySettings} />
    </div>
  );
}
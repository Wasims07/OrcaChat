"use client";

import { useState, useEffect } from "react";
import type { ReactNode } from "react";
import { Search, X, MessageSquare, CornerDownRight } from "lucide-react";

import {
  ensureChatsLoaded,
  searchMessages,
  MessageSearchHit,
  ChatMessage,
} from "@/lib/chatStorage";
import { useT } from "@/lib/i18n";

type ChatSearchProps = {
  onOpenHit: (chatId: string, messageId: number) => void;
  children?: React.ReactNode;
};

export default function ChatSearch({ onOpenHit, children }: ChatSearchProps) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ q: string; hits: MessageSearchHit[] }>({
    q: "",
    hits: [],
  });

  useEffect(() => {
    const q = query.trim();
    const t = setTimeout(async () => {
      if (!q) return;
      await ensureChatsLoaded();
      setResults({ q, hits: searchMessages(q) });
    }, 180);
    return () => clearTimeout(t);
  }, [query]);

  const searching = query.trim().length > 0;
  const hits = results.q === query.trim() ? results.hits : [];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-3 pb-1">
        <div className="relative">
          <Search
            size={15}
            strokeWidth={1.8}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7a7a7a]"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search.allMessages")}
            spellCheck={false}
            className="h-[36px] w-full rounded-md border border-[#333333] bg-[#121212] pl-8 pr-8 text-[13px] text-[#d4d4d4] placeholder:text-[#7a7a7a] outline-none transition focus:border-[#d4d4d4] dc-l-ad focus:bg-[#1a1a1a]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              title={t("search.clear")}
              className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[#9a9a9a] transition hover:bg-[#242424] hover:text-[#d4d4d4]"
            >
              <X size={13} strokeWidth={2} />
            </button>
          )}
        </div>
      </div>

      {searching ? (
        <div className="chat-scrollbar min-h-0 flex-1 overflow-y-auto px-3 py-2">
          {hits.length === 0 ? (
            <div className="flex flex-col items-center px-4 py-10 text-center">
              <p className="text-[13px] text-[#9a9a9a]">{t("search.noMatches")}</p>
              <p className="mt-1 text-[12px] text-[#7a7a7a]">
                {t("search.tryDifferent")}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex h-[30px] items-center justify-between px-2 pb-1">
                <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#9a9a9a]">
                  <MessageSquare size={12} strokeWidth={2} />
                  {t("search.results")}
                </span>
                <span className="rounded-md border border-[#333333] bg-[#242424] px-1.5 py-0.5 text-[10px] font-medium text-[#9a9a9a]">
                  {hits.length}
                </span>
              </div>
              {hits.map((hit) => (
                <button
                  key={`${hit.chatId}-${hit.message.id}`}
                  type="button"
                  onClick={() => onOpenHit(hit.chatId, hit.message.id)}
                  className="group flex w-full min-w-0 flex-col gap-0.5 rounded-md border border-transparent px-2.5 py-2 text-left transition-all hover:border-[#333333] hover:bg-[#121212]"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <CornerDownRight
                      size={11}
                      strokeWidth={2}
                      className="shrink-0 text-[#7a7a7a]"
                    />
                    <span className="truncate text-[12.5px] font-medium text-[#d4d4d4]">
                      {hit.chatTitle || t("sidebar.newChat")}
                    </span>
                    <span className="shrink-0 rounded border border-[#333333] bg-[#242424] px-[5px] py-[1px] text-[9.5px] font-semibold uppercase tracking-wide text-[#9a9a9a]">
                      {hit.message.role}
                    </span>
                    <span className="ml-auto shrink-0 text-[10px] text-[#7a7a7a]">
                      {timeLabel(hit.message, t("history.today"))}
                    </span>
                  </span>
                  <span className="ml-[17px] line-clamp-2 text-[12px] leading-5 text-[#9a9a9a]">
                    {highlightSnippet(matchSnippet(hit.message.content, query), query)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        children
      )}
    </div>
  );
}

function matchSnippet(content: string, query: string): string {
  const text = content.replace(/\s+/g, " ").trim();
  const idx = text.toLowerCase().indexOf(query.trim().toLowerCase());
  if (idx < 0) return text.slice(0, 160);
  const start = Math.max(0, idx - 40);
  const end = Math.min(text.length, idx + query.trim().length + 80);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < text.length ? "…" : "";
  return `${prefix}${text.slice(start, end)}${suffix}`;
}

function highlightSnippet(text: string, query: string): ReactNode {
  const q = query.trim().toLowerCase();
  if (!q) return text;
  const lower = text.toLowerCase();
  const parts: ReactNode[] = [];
  let last = 0;
  let key = 0;
  let idx = lower.indexOf(q);
  while (idx !== -1) {
    if (idx > last) parts.push(<span key={key}>{text.slice(last, idx)}</span>);
    parts.push(
      <mark
        key={key + 1}
        className="rounded-[2px] bg-[#8a8a8a]/25 px-[1px] text-[#b8b8b8]"
      >
        {text.slice(idx, idx + q.length)}
      </mark>
    );
    key += 2;
    last = idx + q.length;
    idx = lower.indexOf(q, last);
  }
  if (last < text.length) parts.push(<span key={key}>{text.slice(last)}</span>);
  return parts;
}

function timeLabel(message: ChatMessage, todayLabel: string): string {
  const id = message.id;
  if (id > 1_000_000_000_000) {
    const d = new Date(id);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const ts = d.getTime();
    if (ts >= startOfToday) return todayLabel;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  return "";
}
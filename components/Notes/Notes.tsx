"use client";

import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  PanelLeft,
  Plus,
  StickyNote,
  Trash2,
} from "lucide-react";
import {
  loadNotes,
  persistNotes,
  blankNote,
  type Note,
} from "@/lib/notes";
import ConfirmDialog from "@/components/UI/ConfirmDialog";
import RichTextEditor from "@/components/Notes/RichTextEditor";
import { useT } from "@/lib/i18n";

type NotesProps = {
  sidebarOpen: boolean;
  onOpenSidebar?: () => void;
};

const SAVE_DELAY_MS = 400;

function formatWhen(iso: string, today: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const time = d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  return sameDay
    ? `${today}, ${time}`
    : `${d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      })}, ${time}`;
}

function countWords(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length;
}

export default function Notes({ sidebarOpen, onOpenSidebar }: NotesProps) {
  const t = useT();
  const [notes, setNotes] = useState<Note[]>([]);
  const [mounted, setMounted] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  // Hydrate from localStorage once (SSR-safe, mirrors chat hydration pattern).
  useEffect(() => {
    const t = setTimeout(() => {
      const loaded = loadNotes();
      setNotes(loaded);
      setActiveId(loaded[0]?.id ?? null);
      setMounted(true);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // Debounced autosave — notes stay on this device only.
  useEffect(() => {
    if (!mounted) return;
    const t = setTimeout(() => persistNotes(notes), SAVE_DELAY_MS);
    return () => clearTimeout(t);
  }, [notes, mounted]);

  const handleNewNote = useCallback(() => {
    const note = blankNote();
    setNotes((prev) => [note, ...prev]);
    setActiveId(note.id);
    // Focus the title input once the active note renders.
    setTimeout(() => titleRef.current?.focus(), 0);
  }, []);

  const updateActive = useCallback(
    (patch: Partial<Pick<Note, "title" | "content">>) => {
      setNotes((prev) =>
        prev.map((n) =>
          n.id === activeId
            ? { ...n, ...patch, updatedAt: new Date().toISOString() }
            : n
        )
      );
    },
    [activeId]
  );

  const handleDelete = useCallback(() => {
    setNotes((prev) => {
      const idx = prev.findIndex((n) => n.id === confirmDeleteId);
      const next = prev.filter((n) => n.id !== confirmDeleteId);
      if (activeId === confirmDeleteId) {
        const fallback = next[Math.max(0, idx - 1)] ?? next[0] ?? null;
        setActiveId(fallback?.id ?? null);
      }
      return next;
    });
    setConfirmDeleteId(null);
  }, [confirmDeleteId, activeId]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeId) ?? null,
    [notes, activeId]
  );

  const wordCount = activeNote ? countWords(activeNote.content) : 0;

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-[#0a0a0a]">
      {/* ── Header ── */}
      <header className="relative z-30 flex shrink-0 flex-col border-b border-[#242424]">
        <div className="flex min-h-[60px] items-center gap-3 px-2 sm:px-4">
          {onOpenSidebar && !sidebarOpen && (
            <button
              type="button"
              onClick={onOpenSidebar}
              className="group flex h-10 w-10 items-center justify-center rounded-md border border-[#333333] bg-[#121212] text-[#9a9a9a] transition-all hover:border-[#4d4d4d] hover:bg-[#242424] hover:text-[#d4d4d4]"
              title={t("notes.openSidebar")}
            >
              <PanelLeft size={19} strokeWidth={1.5} />
            </button>
          )}

          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#242424] text-[#9a9a9a]">
              <StickyNote size={18} strokeWidth={1.6} />
            </div>
            <div className="leading-none">
              <span className="block text-[15px] font-semibold text-[#d4d4d4]">
                {t("sidebar.notes")}
              </span>
              <span className="mt-1 block text-[11px] text-[#9a9a9a]">
                {notes.length === 1
                  ? t("notes.countOne")
                  : t("notes.countMany", { count: notes.length })}
              </span>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {/* Mobile-only note switcher */}
            {notes.length > 0 && (
              <div className="flex items-center gap-1.5 md:hidden">
                <select
                  aria-label={t("notes.select")}
                  value={activeId ?? ""}
                  onChange={(e) => {
                    setActiveId(e.target.value || null);
                  }}
                  className="h-9 max-w-[150px] rounded-md border border-[#333333] bg-[#121212] px-2 text-[13px] text-[#d4d4d4] outline-none transition hover:border-[#4d4d4d] focus:border-[#d4d4d4] dc-l-ad"
                >
                  {notes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title.trim() || t("notes.untitled")}
                    </option>
                  ))}
                </select>
                {activeNote && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activeNote.id)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#333333] bg-[#121212] text-[#9a9a9a] transition-all hover:border-[#d4d4d4] hover:bg-[#2f2f2f]/10 hover:text-[#f5f5f5]"
                    title={t("notes.delete")}
                    aria-label={t("notes.delete")}
                  >
                    <Trash2 size={15} strokeWidth={1.8} />
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleNewNote}
              className="group flex h-9 items-center gap-1.5 rounded-md border border-[#333333] bg-[#121212] px-3 text-[13px] font-medium text-[#9a9a9a] transition-all hover:border-[#d4d4d4] dc-l-adh hover:bg-[#242424] hover:text-[#d4d4d4]"
              title={t("notes.new")}
            >
              <Plus size={14} className="transition-transform duration-200 group-hover:rotate-90" />
              <span className="hidden sm:inline">{t("notes.new")}</span>
            </button>
          </div>
        </div>
      </header>

      {/* ── Body: note list + editor ── */}
      <div className="flex min-h-0 flex-1">
        {/* Note list (desktop) */}
        <aside className="hidden w-64 shrink-0 flex-col overflow-hidden border-r border-[#242424] bg-[#121212] md:flex">
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-2 [scrollbar-width:thin]">
            {notes.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 text-center text-[#9a9a9a]">
                <StickyNote size={22} strokeWidth={1.4} />
                <p className="text-[13px] leading-relaxed">
                  {t("notes.empty")}
                </p>
              </div>
            ) : (
              notes.map((n) => {
                const isActive = n.id === activeId;
                const snippet = n.content.trim().split("\n")[0] || "";
                return (
                  <div
                    key={n.id}
                    className={`group mb-1 flex w-full items-start gap-1 rounded-md border px-2.5 py-2 text-left transition-all ${
                      isActive
                        ? "border-[#333333] bg-[#242424]"
                        : "border-transparent hover:bg-[#242424]/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveId(n.id);
                      }}
                      className="min-w-0 flex-1 text-left"
                      title={n.title.trim() || t("notes.untitled")}
                    >
                      <span
                        className="block truncate text-[13.5px] font-medium"
                        style={{ color: isActive ? "#f5f5f5" : "#d4d4d4" }}
                      >
                        {n.title.trim() || t("notes.untitled")}
                      </span>
                      <span className="mt-0.5 block truncate text-[12px] text-[#9a9a9a]">
                        {snippet || formatWhen(n.updatedAt, t("history.today"))}
                      </span>
                      <span className="mt-1 block text-[10.5px] text-[#7a7a7a]">
                        {formatWhen(n.updatedAt, t("history.today"))}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(n.id)}
                      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#7a7a7a] transition-all hover:bg-[#2f2f2f]/15 hover:text-[#f5f5f5]"
                      title={t("notes.delete")}
                      aria-label={t("notes.deleteNamed", {
                        title: n.title.trim() || t("notes.untitled"),
                      })}
                    >
                      <Trash2 size={14} strokeWidth={1.8} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Editor */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          {!activeNote ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#333333] bg-[#121212] text-[#9a9a9a]">
                <StickyNote size={28} strokeWidth={1.4} />
              </div>
              <h2 className="text-[20px] font-semibold text-[#f5f5f5]">
                {t("notes.yourNotes")}
              </h2>
              <p className="max-w-sm text-center text-[14px] leading-relaxed text-[#9a9a9a]">
                {t("notes.emptyHint")}
              </p>
              <button
                type="button"
                onClick={handleNewNote}
                className="mt-2 flex h-10 items-center gap-2 rounded-md border border-[#333333] bg-[#242424] px-4 text-[14px] font-medium text-[#d4d4d4] transition-all hover:border-[#d4d4d4] dc-l-adh hover:bg-[#333333]"
              >
                <Plus size={16} />
                {t("notes.createFirst")}
              </button>
            </div>
          ) : (
            <>
              {/* Title */}
              <div className="flex shrink-0 items-center gap-3 border-b border-[#242424] px-4 pt-3 pb-2">
                <input
                  ref={titleRef}
                  type="text"
                  value={activeNote.title}
                  onChange={(e) => updateActive({ title: e.target.value })}
                  placeholder={t("notes.untitled")}
                  aria-label={t("notes.titlePlaceholder")}
                  className="min-w-0 flex-1 bg-transparent text-[20px] font-semibold text-[#f5f5f5] outline-none placeholder:text-[#7a7a7a]"
                />
              </div>

              <RichTextEditor
                key={activeNote.id}
                value={activeNote.content}
                onChange={(md) => updateActive({ content: md })}
                placeholder={t("notes.bodyPlaceholder")}
                autoFocus
              />

              {/* Footer stats */}
              <div className="flex shrink-0 items-center gap-4 overflow-x-auto border-t border-[#242424] px-4 py-1.5 text-[11px] text-[#7a7a7a] [scrollbar-width:none]">
                <span>
                  {t("notes.updated", {
                    when: formatWhen(activeNote.updatedAt, t("history.today")),
                  })}
                </span>
                <span>
                  {wordCount === 1
                    ? t("notes.wordsOne")
                    : t("notes.wordsMany", { count: wordCount })}
                </span>
                <span>
                  {activeNote.content.length === 1
                    ? t("notes.charactersOne")
                    : t("notes.charactersMany", {
                        count: activeNote.content.length,
                      })}
                </span>
                <span className="ml-auto hidden sm:inline">{t("notes.savedFormat")}</span>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Delete confirmation */}
      <ConfirmDialog
        isOpen={confirmDeleteId !== null}
        title={t("notes.deleteTitle")}
        message={t("notes.deleteMessage")}
        confirmText={t("common.delete")}
        cancelText={t("common.cancel")}
        danger
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
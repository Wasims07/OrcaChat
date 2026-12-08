"use client";

import { useState } from "react";
import { FileText, MoreHorizontal, Download as DownloadIcon, Check, Loader2 } from "lucide-react";
import { downloadDocument } from "@/lib/documents/clientDownload";

export type DocumentCardData = {
  id: string;
  title: string;
  format: "pdf" | "docx";
  pages?: number;
  size: number;
  version?: number;
};

export default function GeneratedDocumentCard({ doc, onOpen, menu, ariaLabel, selected }: { doc: DocumentCardData; onOpen?: () => void; menu?: React.ReactNode; ariaLabel?: string; selected?: boolean }) {
  const [state, setState] = useState<"idle" | "preparing" | "done">("idle");
  const [toast, setToast] = useState(false);

  const subtitle = `Document \u00b7 ${doc.format.toUpperCase()}${doc.version && doc.version > 1 ? ` \u00b7 v${doc.version}` : ""}`;

  const handleDownload = async (e: React.MouseEvent, format?: "pdf" | "docx") => {
    e.stopPropagation();
    const fmt = format || doc.format;
    setState("preparing");
    const r = await downloadDocument(doc.id, fmt, doc.title);
    if (r.ok) {
      setState("done");
      setToast(true);
      setTimeout(() => setToast(false), 3000);
      setTimeout(() => setState("idle"), 2000);
    } else {
      setState("idle");
    }
  };

  return (
    <div className="relative mt-3 w-full max-w-[520px]">
      <div
        onClick={onOpen}
        role="button"
        tabIndex={0}
        aria-label={ariaLabel || `Open preview for ${doc.title}`}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen?.(); } }}
        className={`group flex cursor-pointer items-center gap-3 rounded-[16px] border bg-[var(--surface)] p-4 shadow-sm transition hover:-translate-y-px hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${selected ? "border-[var(--accent)]" : "border-[var(--border)] hover:border-[var(--border-strong)]"}`}
      >
        <span className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent)] dark:bg-[#1C1C1C] dark:text-white">
          <FileText size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold text-[var(--text)]">{doc.title}</span>
          <span className="block truncate text-[12px] text-[var(--text-secondary)]">{subtitle}</span>
        </span>
        <button
          type="button"
          onClick={handleDownload}
          disabled={state === "preparing"}
          aria-label={`Download ${doc.title}`}
          className="flex h-[36px] shrink-0 items-center gap-1.5 rounded-[10px] bg-[var(--accent)] px-3 text-[13px] font-medium text-[var(--on-accent)] dark:bg-white dark:text-black disabled:opacity-60"
        >
          {state === "preparing" && <Loader2 size={14} className="animate-spin" />}
          {state === "done" && <Check size={14} />}
          {state === "idle" && <DownloadIcon size={14} />}
          {state === "preparing" ? "Preparing..." : "Download"}
        </button>
        {menu}
      </div>
      {toast && (
        <div className="fixed bottom-4 left-1/2 z-[400] -translate-x-1/2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-[13px] text-[var(--text)] shadow-md">
          Downloaded {doc.title}.{doc.format}
        </div>
      )}
    </div>
  );
}
"use client";

import { FileText } from "lucide-react";
import type { GeneratedDocument } from "@/lib/documents/artifact";
import type { DocumentFormat } from "@/lib/documents/download";

export type DocumentCardProps = {
  document: GeneratedDocument;
  onPreview?: (format: DocumentFormat, name: string) => void;
  disabled?: boolean;
};

export default function DocumentCard({ document, onPreview, disabled }: DocumentCardProps) {
  const title = document.title;
  return (
    <div className="mt-3 flex max-w-[520px] items-center gap-3 rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-sm">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[var(--surface-2)] text-[var(--text)]">
        <FileText size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold text-[var(--text)]">{title}</span>
        <span className="block truncate text-[12px] text-[var(--text-secondary)]">Document</span>
      </span>
      {onPreview && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onPreview("pdf" as any, title)}
          className="shrink-0 rounded-[10px] bg-[var(--accent)] px-3 py-2 text-[13px] font-medium text-[var(--on-accent)] disabled:opacity-50"
        >
          Preview
        </button>
      )}
    </div>
  );
}
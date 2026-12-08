"use client";

import { useEffect, useState } from "react";
import { Loader2, AlertTriangle, MoreHorizontal, Copy, Check, Trash2 } from "lucide-react";
import { extractDocumentJson } from "@/lib/documents/parseDocumentJson";
import { detectDocumentRequest } from "@/lib/documents/detect";
import { markdownToSpec } from "@/lib/documents/markdownToSpec";
import { specToPlainText } from "@/lib/documents/plainText";
import { downloadDocument } from "@/lib/documents/clientDownload";
import type { DocumentCardData } from "./GeneratedDocumentCard";
import GeneratedDocumentCard from "./GeneratedDocumentCard";

const cache = new Map<string, DocumentCardData>();

export default function StructuredDocumentRenderer({ messageId, content, isStreaming, userMessage, onPreview, openPreviewId, onPersistSpec, initialSpec }: { messageId: string; content: string; isStreaming: boolean; userMessage?: string; onPreview?: (d: { id: string; title: string; format: "pdf" | "docx" }) => void; openPreviewId?: string; onPersistSpec?: (spec: any) => void; initialSpec?: any }) {
  const [doc, setDoc] = useState<DocumentCardData | null>(cache.get(messageId) || null);
  const [spec, setSpec] = useState<any>(initialSpec || null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [expired, setExpired] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showText, setShowText] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (isStreaming) return;
    let parsed = extractDocumentJson(content);
    const looksLikeDocJson = /```document-json|```json|\"blocks\"\s*:/.test(content) || content.trim().startsWith("{");
    if (!parsed && userMessage && !looksLikeDocJson) {
      const req = detectDocumentRequest(userMessage);
      if (req) {
        const theme = /resume|cv/i.test(userMessage) ? "resume" : "professional";
        parsed = markdownToSpec(content, req.format, theme);
      }
    }
    setSpec(parsed);
    if (!parsed) return;
    if (cache.has(messageId)) {
      setDoc(cache.get(messageId)!);
      return;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const res = await fetch("/api/documents/render", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed),
        });
        if (!res.ok) throw new Error("Render failed");
        const data = await res.json();
        if (cancelled) return;
        const card: DocumentCardData = { id: data.id, title: parsed.title, format: parsed.format, pages: data.pages, size: data.size, version: 1 };
        cache.set(messageId, card);
        setDoc(card);
        onPersistSpec?.(parsed);
      } catch (e) {
        if (!cancelled) setError(String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [messageId, content, isStreaming, userMessage]);

  useEffect(() => {
    if (!doc) return;
    fetch(`/api/documents/${doc.id}`).then((r) => {
      if (r.status === 404) setExpired(true);
    }).catch(() => {});
  }, [doc]);

  if (isStreaming) {
    const parsed = extractDocumentJson(content) || (userMessage && detectDocumentRequest(userMessage) ? ({} as any) : null);
    if (!parsed) return null;
    return (
      <div className="mt-3 flex max-w-[520px] items-center gap-3 rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--text-secondary)]" />
        <span className="text-[13px] text-[var(--text-secondary)]">Writing document...</span>
      </div>
    );
  }

  const hasBlock = !!extractDocumentJson(content) || (userMessage && !!detectDocumentRequest(userMessage));
  if (hasBlock && !doc && !loading && error) {
    return (
      <div className="mt-3 max-w-[520px] rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-center gap-2 text-[13px] text-[var(--text)]">
          <AlertTriangle className="h-5 w-5 text-[var(--text-secondary)]" />
          <span>Could not render document. </span>
          <button type="button" onClick={() => setShowText((v) => !v)} className="text-[var(--accent)] underline">
            {showText ? "Hide text" : "Show text"}
          </button>
        </div>
        {showText && (
          <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap text-[12px] text-[var(--text-secondary)]">{content}</pre>
        )}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mt-3 flex max-w-[520px] items-center gap-3 rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--text-secondary)]" />
        <span className="text-[13px] text-[var(--text-secondary)]">Preparing document...</span>
      </div>
    );
  }

  if (!doc) return null;

  const handleCopy = async () => {
    if (!spec) return;
    await navigator.clipboard.writeText(specToPlainText(spec));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRegenerate = async () => {
    if (!spec) return;
    setExpired(false);
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/documents/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(spec),
      });
      if (!res.ok) throw new Error("Render failed");
      const data = await res.json();
      const card: DocumentCardData = { id: data.id, title: spec.title, format: spec.format, pages: data.pages, size: data.size, version: (doc.version || 1) };
      cache.set(messageId, card);
      setDoc(card);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = () => {
    cache.delete(messageId);
    setDoc(null);
    setConfirmDelete(false);
    setMenuOpen(false);
  };

  const menuNode = (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setMenuOpen((v) => !v); }}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:bg-[var(--surface-2)]"
        aria-label="Document menu"
      >
        <MoreHorizontal size={16} />
      </button>
      {menuOpen && (
        <div className="absolute right-0 top-12 z-20 w-44 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-1 shadow-md">
          <button type="button" onClick={() => { onPreview?.(doc); setMenuOpen(false); }} className="block w-full px-3 py-1.5 text-left text-[13px] text-[var(--text)] hover:bg-[var(--surface-2)]">Preview</button>
          <button type="button" onClick={async () => { setMenuOpen(false); await downloadDocument(doc.id, "pdf", doc.title); }} className="block w-full px-3 py-1.5 text-left text-[13px] text-[var(--text)] hover:bg-[var(--surface-2)]">Download as PDF</button>
          <button type="button" onClick={async () => { setMenuOpen(false); await downloadDocument(doc.id, "docx", doc.title); }} className="block w-full px-3 py-1.5 text-left text-[13px] text-[var(--text)] hover:bg-[var(--surface-2)]">Download as Word</button>
          <button type="button" onClick={() => { handleCopy(); setMenuOpen(false); }} className="block w-full px-3 py-1.5 text-left text-[13px] text-[var(--text)] hover:bg-[var(--surface-2)]">
            {copied ? "Copied" : "Copy text"}
          </button>
          <button type="button" onClick={() => { handleRegenerate(); setMenuOpen(false); }} className="block w-full px-3 py-1.5 text-left text-[13px] text-[var(--text)] hover:bg-[var(--surface-2)]">Regenerate</button>
          {!confirmDelete ? (
            <button type="button" onClick={() => setConfirmDelete(true)} className="block w-full px-3 py-1.5 text-left text-[13px] text-[var(--error)] hover:bg-[var(--surface-2)]">Delete</button>
          ) : (
            <button type="button" onClick={handleDelete} className="block w-full px-3 py-1.5 text-left text-[13px] text-[var(--error)] hover:bg-[var(--surface-2)]">Confirm delete</button>
          )}
        </div>
      )}
    </>
  );

  return (
    <>
      <div className="relative mt-3 max-w-[520px]">
        <GeneratedDocumentCard doc={doc} onOpen={() => onPreview?.(doc)} ariaLabel={`Open preview for ${doc.title}`} selected={openPreviewId === doc.id} menu={menuNode} />
        {expired && (
          <div className="mt-2 text-[12px] text-[var(--text-secondary)]">
            File no longer available.{" "}
            <button type="button" onClick={handleRegenerate} className="text-[var(--accent)] underline">Regenerate</button>
          </div>
        )}
      </div>
    </>
  );
}
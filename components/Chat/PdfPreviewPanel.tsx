"use client";

import { useEffect, useRef, useState } from "react";
import { Copy as CopyIcon, X as XIcon, Check, Download as DownloadIcon } from "lucide-react";
import { downloadDocument } from "@/lib/documents/clientDownload";
import * as pdfjsLib from "pdfjs-dist";

pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

export default function PdfPreviewPanel({ url, title, onClose, inline = false }: { url: string; title: string; onClose: () => void; inline?: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [doc, setDoc] = useState<any>(null);
  const [copied, setCopied] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  useEffect(() => {
    if (!downloadOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDownloadOpen(false); };
    const onClick = () => setDownloadOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("click", onClick); };
  }, [downloadOpen]);
  const renderTasksRef = useRef<Map<number, any>>(new Map());
  const renderedWidthRef = useRef<number>(0);
  const crispTimerRef = useRef<any>(null);
  const liveRafRef = useRef<any>(null);

  const handleCopy = async () => {
    const id = url.split("/")[3];
    if (!id) return;
    try {
      const res = await fetch(`/api/documents/${id}`);
      const data = await res.json();
      const { specToPlainText } = await import("@/lib/documents/plainText");
      await navigator.clipboard.writeText(specToPlainText(data.spec || data));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const d = await pdfjsLib.getDocument({ url }).promise;
        if (cancelled) return;
        setDoc(d);
        setNumPages(d.numPages);
        const page = await d.getPage(1);
        const vp = page.getViewport({ scale: 1 });
        const w = (containerRef.current?.clientWidth || 720) - 32;
        renderedWidthRef.current = w;
        setScale(Math.max(0.5, w / vp.width));
        setLoading(false);
      } catch (e) {
        if (!cancelled) { setError(String(e)); setLoading(false); }
      }
    })();
    return () => { cancelled = true; };
  }, [url]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !doc) return;
    const crispRender = () => {
      // cancel stale tasks
      renderTasksRef.current.forEach((t) => { try { t.cancel(); } catch {} });
      renderTasksRef.current.clear();
      (async () => {
        const page = await doc.getPage(1);
        const vp = page.getViewport({ scale: 1 });
        const w = el.clientWidth - 32;
        const newScale = Math.max(0.5, w / vp.width);
        renderedWidthRef.current = w;
        setScale(newScale);
        // reset transform
        el.querySelectorAll("canvas[data-page]").forEach((c: any) => { c.style.transform = ""; c.style.willChange = ""; });
      })();
    };
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      const w = entry.contentRect.width - 32;
      if (liveRafRef.current) cancelAnimationFrame(liveRafRef.current);
      liveRafRef.current = requestAnimationFrame(() => {
        const k = renderedWidthRef.current > 0 ? w / renderedWidthRef.current : 1;
        el.querySelectorAll("canvas[data-page]").forEach((c: any) => {
          c.style.willChange = "transform";
          c.style.transform = `scale(${k})`;
          c.style.transformOrigin = "top left";
        });
      });
      if (crispTimerRef.current) clearTimeout(crispTimerRef.current);
      crispTimerRef.current = setTimeout(crispRender, 120);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (crispTimerRef.current) clearTimeout(crispTimerRef.current);
      if (liveRafRef.current) cancelAnimationFrame(liveRafRef.current);
    };
  }, [doc]);

  useEffect(() => {
    if (!doc || !containerRef.current || scale === null) return;
    const container = containerRef.current;
    container.innerHTML = "";
    const dpr = window.devicePixelRatio || 1;
    const pages: HTMLCanvasElement[] = [];

    for (let i = 1; i <= doc.numPages; i++) {
      const wrapper = document.createElement("div");
      wrapper.className = "mb-4 flex justify-center";
      const canvas = document.createElement("canvas");
      canvas.dataset.page = String(i);
      canvas.style.boxShadow = "0 4px 16px rgba(0,0,0,0.15)";
      canvas.style.background = "#fff";
      wrapper.appendChild(canvas);
      // skeleton
      const sk = document.createElement("div");
      sk.className = "animate-pulse bg-[var(--surface)]";
      sk.style.width = "100%";
      sk.style.height = "200px";
      wrapper.appendChild(sk);
      container.appendChild(wrapper);
      pages.push(canvas);
    }

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const canvas = entry.target as HTMLCanvasElement;
        const pageNum = Number(canvas.dataset.page);
        if (!pageNum || renderTasksRef.current.has(pageNum)) continue;
        (async () => {
          const page = await doc.getPage(pageNum);
          const viewport = page.getViewport({ scale });
          canvas.width = viewport.width * dpr;
          canvas.height = viewport.height * dpr;
          canvas.style.width = `${viewport.width}px`;
          canvas.style.height = `${viewport.height}px`;
          const ctx = canvas.getContext("2d");
          if (!ctx) return;
          ctx.scale(dpr, dpr);
          const task = page.render({ canvasContext: ctx, viewport });
          renderTasksRef.current.set(pageNum, task);
          await task.promise;
          // remove skeleton
          const sk = canvas.parentElement?.querySelector(".animate-pulse");
          if (sk) sk.remove();
        })().catch(() => {});
      }
    }, { root: container, rootMargin: "200px" });

    container.querySelectorAll("canvas[data-page]").forEach((c) => observer.observe(c as Element));

    return () => {
      observer.disconnect();
      renderTasksRef.current.forEach((t) => { try { t.cancel(); } catch {} });
      renderTasksRef.current.clear();
    };
  }, [doc, scale]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || numPages === 0) return;
    const onScroll = () => {
      const canvases = Array.from(container.querySelectorAll("canvas[data-page]")) as HTMLCanvasElement[];
      const containerRect = container.getBoundingClientRect();
      let best = 1;
      let bestDist = Infinity;
      for (const c of canvases) {
        const r = c.getBoundingClientRect();
        const dist = Math.abs(r.top - containerRect.top);
        if (dist < bestDist) { bestDist = dist; best = Number(c.dataset.page); }
      }
      setCurrentPage(best);
    };
    container.addEventListener("scroll", onScroll, { passive: true });
    return () => container.removeEventListener("scroll", onScroll);
  }, [numPages, scale]);

  const fitWidth = async () => {
    if (!doc || !containerRef.current) return;
    const page = await doc.getPage(1);
    const vp = page.getViewport({ scale: 1 });
    const w = containerRef.current.clientWidth - 32;
    setScale(Math.max(0.5, w / vp.width));
  };

  return (
    <div className={inline ? "relative h-full w-full flex items-stretch" : "fixed inset-y-0 right-0 z-[600] flex items-stretch justify-end"} onClick={inline ? undefined : onClose}>
      <div className={inline ? "flex h-full w-full flex-col bg-[var(--surface)]" : "flex h-full w-full flex-col bg-[var(--surface)] shadow-lg lg:w-[45%] lg:max-w-[720px] lg:min-w-[420px]"} onClick={(e) => e.stopPropagation()}>
        <div className="flex h-14 items-center justify-between gap-2 border-b border-[var(--border)] px-4 whitespace-nowrap overflow-hidden">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[var(--text)]">📄</span>
            <span className="truncate text-[14px] font-semibold text-[var(--text)]">{title}</span>
            <span className="rounded bg-[var(--surface-2)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">PDF</span>
          </div>
          <div className="flex items-center gap-2 flex-none">
            <button type="button" onClick={handleCopy} className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text)] hover:bg-[var(--surface-2)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]" aria-label="Copy" title="Copy">
              {copied ? <Check size={16} /> : <CopyIcon size={16} />}
            </button>
            <div className="relative">
              <button type="button" onClick={() => setDownloadOpen((v) => !v)} className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--accent)] hover:bg-[var(--surface-2)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]" aria-label="Download" title="Download">
                <DownloadIcon size={16} />
              </button>
              {downloadOpen && (
                <div className="absolute right-0 top-10 z-10 w-44 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-1 shadow-md">
                  <button type="button" onClick={async () => { setDownloadOpen(false); const r = await downloadDocument(url.split("/")[3], "pdf", title); if (!r.ok) alert(r.error); }} className="block w-full px-3 py-1.5 text-left text-[13px] text-[var(--text)] hover:bg-[var(--surface-2)]">PDF document</button>
                  <button type="button" onClick={async () => { setDownloadOpen(false); const r = await downloadDocument(url.split("/")[3], "docx", title); if (!r.ok) alert(r.error); }} className="block w-full px-3 py-1.5 text-left text-[13px] text-[var(--text)] hover:bg-[var(--surface-2)]">Word document (.docx)</button>
                </div>
              )}
            </div>
            <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text)] hover:bg-[var(--surface-2)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]" aria-label="Close" title="Close"><XIcon size={16} /></button>
          </div>
        </div>
        {loading && <div className="p-4 text-[var(--text-secondary)]">Loading...</div>}
        {error && <div className="p-4 text-[var(--text)]">Preview failed: {error}</div>}
        <div ref={containerRef} className="flex-1 overflow-auto bg-[var(--surface-2)] p-4" />
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 shadow-md">
            <button type="button" onClick={() => setScale((s) => s ? Math.max(0.5, s - 0.2) : s)} className="text-[var(--text)]" aria-label="Zoom out">-</button>
            <span className="text-[12px] text-[var(--text-secondary)]">{scale ? Math.round(scale * 100) : 100}%</span>
            <button type="button" onClick={() => setScale((s) => s ? Math.min(3, s + 0.2) : s)} className="text-[var(--text)]" aria-label="Zoom in">+</button>
            <button type="button" onClick={fitWidth} className="text-[12px] text-[var(--text)]" aria-label="Fit width">Fit</button>
            <span className="text-[12px] text-[var(--text-secondary)]">{currentPage} / {numPages || "?"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
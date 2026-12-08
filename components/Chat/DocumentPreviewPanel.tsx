"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bold,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  FileText,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  X,
} from "lucide-react";

import type { DocumentFormat } from "@/lib/documents/download";
import { getTheme, THEME_UPDATED_EVENT, type Theme } from "@/lib/profile";
import type { GeneratedDocument } from "@/lib/documents/artifact";
import { buildPrintHtml } from "@/lib/export/pdf";
import { useT } from "@/lib/i18n";
import { Source } from "@/components/Chat/WebSearch/Sources";
import FilePreviewBody from "@/components/Chat/FilePreviewBody";

/* =========================================
   DOCUMENT PREVIEW PANEL
   =========================================
   A right-hand drawer showing the generated document as it will actually come
   out, so the user can check it before saving anything.

   The body is the *print* HTML in a sandboxed iframe, scaled to fit. That is
   deliberate: rendering the markdown again in React would drift from the real
   output the moment either side is restyled, and then the preview would be
   lying. Here the file the card downloads is guaranteed to match what is here.

   This panel is a viewer only. Saving belongs to the card's Download buttons,
   which own the filename the user typed; duplicating it here would mean two
   places to rename the same file.
   ========================================= */

/** A4 at 96dpi — the page size @page declares in lib/export/pdf. */
const PAGE_WIDTH = 794;

const PANEL_MIN = 360;
const PANEL_MAX = 820;
/** The chat column's own minimum (see main's sm:min-w-[440px] in MainChat). */
const MAIN_MIN_WIDTH = 440;
const WIDTH_KEY = "orcachat_document_preview_width";

/**
 * Page styling for the DOCX read-back. mammoth emits bare semantic HTML, so
 * this is what makes it read as a document on a white page rather than a dump.
 * Deliberately close to the print styles so both rows look like one product.
 */
const DOCX_PREVIEW_STYLES = `
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0;
    background: #0a0a0a; color: #111111;
    font-family: Calibri, Carlito, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    font-size: 11pt; line-height: 1.65;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .page {
    width: 174mm;
    min-height: 257mm;
    padding: 18mm;
    margin: 0 auto 16px;
    background: #ffffff;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.25);
    overflow: visible;
    page-break-after: always;
    break-after: page;
  }
  .page:last-child { page-break-after: auto; break-after: auto; margin-bottom: 0; }
  h1 { font-size: 20pt; margin: 0 0 10px; }
  h2 { font-size: 14pt; margin: 18px 0 8px; }
  h3 { font-size: 12pt; margin: 16px 0 6px; }
  h4, h5, h6 { font-size: 11pt; margin: 14px 0 6px; }
  p { margin: 0 0 10px; }
  ul, ol { margin: 0 0 10px; padding-left: 22px; }
  li { margin-bottom: 4px; }
  ul ul, ol ol, ul ol, ol ul { margin: 4px 0; }
  a { color: #2f5d8c; }
  strong, b { font-weight: 700; }
  table { border-collapse: collapse; margin: 0 0 12px; width: 100%; }
  th, td { border: 1px solid #cccccc; padding: 5px 8px; text-align: left; vertical-align: top; }
  th { background: #eeeeee; font-weight: 700; }
  blockquote { margin: 0 0 10px; padding-left: 12px; border-left: 3px solid #adc2d8; color: #252a31; }
  code { font-family: Consolas, "Liberation Mono", monospace; font-size: 0.92em; background: #eeeeee; padding: 1px 4px; border-radius: 3px; }
  pre { background: #f5f5f5; padding: 10px 12px; border-radius: 4px; overflow-x: auto; }
  pre code { background: none; padding: 0; }
  img { max-width: 100%; height: auto; }
  hr { border: 0; border-top: 1px solid #d4d4d4; margin: 16px 0; }
`;

/**
 * Wraps the read-back document in a standalone page for the sandboxed iframe.
 *
 * The HTML arrives already normalised by `docxToPreviewHtml`, so it has the
 * same shape as the print preview and the same edit-back path works for both
 * rows.
 */
const DOCX_PAGINATION_SCRIPT = `
<script>
(function() {
  function paginate() {
    var content = document.getElementById('content');
    if (!content) return;

    var mm = 96 / 25.4;
    var pageHeight = 297 * mm;
    var pageWidth = 210 * mm;
    var padding = 18 * mm;
    var contentHeight = pageHeight - padding * 2;

    var pages = [];
    var currentPage = document.createElement('div');
    currentPage.className = 'page';
    currentPage.style.width = pageWidth + 'px';
    currentPage.style.minHeight = pageHeight + 'px';
    currentPage.style.padding = padding + 'px';
    currentPage.style.margin = '0 auto 16px';
    currentPage.style.background = '#ffffff';
    currentPage.style.boxShadow = '0 2px 12px rgba(0, 0, 0, 0.25)';
    currentPage.style.overflow = 'visible';
    currentPage.style.pageBreakAfter = 'always';
    currentPage.style.breakAfter = 'page';

    var currentHeight = 0;
    var children = Array.prototype.slice.call(content.children);

    for (var i = 0; i < children.length; i++) {
      var child = children[i];
      var childHeight = child.offsetHeight || 0;

      if (currentHeight + childHeight > contentHeight && currentPage.children.length > 0) {
        pages.push(currentPage);
        currentPage = document.createElement('div');
        currentPage.className = 'page';
        currentPage.style.width = pageWidth + 'px';
        currentPage.style.minHeight = pageHeight + 'px';
        currentPage.style.padding = padding + 'px';
        currentPage.style.margin = '0 auto 16px';
        currentPage.style.background = '#ffffff';
        currentPage.style.boxShadow = '0 2px 12px rgba(0, 0, 0, 0.25)';
        currentPage.style.overflow = 'visible';
        currentPage.style.pageBreakAfter = 'always';
        currentPage.style.breakAfter = 'page';
        currentHeight = 0;
      }

      currentPage.appendChild(child);
      currentHeight += childHeight;
    }

    if (currentPage.children.length > 0) {
      pages.push(currentPage);
    }

    var container = document.getElementById('pages');
    if (container) {
      container.innerHTML = '';
      pages.forEach(function(page) {
        container.appendChild(page);
      });
    }
    content.style.display = 'none';
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', paginate);
  } else {
    paginate();
  }
})();
</script>
`;

function buildDocxPreviewHtml(body: string, title: string): string {
  const safeTitle = title.replace(/[&<>"]/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;"
  );
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${safeTitle}</title>
<style>${DOCX_PREVIEW_STYLES}</style>
${DOCX_PAGINATION_SCRIPT}
</head>
<body>
<div id="content">${body}</div>
<div id="pages"></div>
</body>
</html>`;
}

/* ---------- Editing toolbar ---------- */

/**
 * Formatting commands, applied with the browser's own editing commands.
 *
 * `execCommand` is deprecated but it is still the only rich text command API
 * every engine implements, undo history included. Hand-rolling the equivalent
 * for lists and block changes would be far more code for a worse result.
 */
const TOOL_COMMANDS = [
  "bold",
  "italic",
  "underline",
  "strikeThrough",
  "insertUnorderedList",
  "insertOrderedList",
] as const;

const TOOL_BUTTON =
  "flex h-7 w-7 shrink-0 items-center justify-center rounded transition disabled:opacity-40";
const TOOL_IDLE = "text-[#9a9a9a] hover:bg-[#242424] hover:text-[#d4d4d4]";
const TOOL_ACTIVE = "bg-[#3a3a3a]/25 dc-l-at text-[#ffffff] dc-l-a";

/** Heading buttons, one per level, in the order they are offered. */
const HEADING_CHOICES = [
  { value: "h1", label: "H1" },
  { value: "h2", label: "H2" },
  { value: "h3", label: "H3" },
] as const;

type ToolName = (typeof TOOL_COMMANDS)[number];

function ToolButton({
  title,
  active = false,
  onClick,
  className = "",
  children,
}: {
  title: string;
  active?: boolean;
  onClick: () => void;
  /** Widens the fixed square for the buttons that carry a text label. */
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      /* Keeping the mousedown default is what stops the click from pulling
         focus out of the page and collapsing the text selection. */
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`${TOOL_BUTTON} ${className} ${active ? TOOL_ACTIVE : TOOL_IDLE}`}
    >
      {children}
    </button>
  );
}

type DocumentPreviewPanelProps = {
  doc: GeneratedDocument | null;
  /** Which row the user clicked. The DOCX preview is the real .docx, read back. */
  format?: DocumentFormat;
  /** The stem typed into the card's name field, reused for the download. */
  name?: string;
  /**
   * An uploaded file. Uploads and generated documents share this one panel so
   * there is a single preview page rather than two competing ones; exactly one
   * of `doc` / `file` / `sources` is ever set.
   */
  file?: File | null;
  /** Web sources referenced by a message, shown in the same panel. */
  sources?: Source[] | null;
  onClose: () => void;
};

export default function DocumentPreviewPanel({
  doc,
  format = "pdf",
  name,
  file = null,
  sources = null,
  onClose,
}: DocumentPreviewPanelProps) {
  const t = useT();
  const [panelWidth, setPanelWidth] = useState<number>(() => {
    if (typeof window === "undefined") return 560;
    try {
      const stored = localStorage.getItem(WIDTH_KEY);
      const w = stored ? parseInt(stored, 10) : NaN;
      return !Number.isNaN(w) ? Math.min(PANEL_MAX, Math.max(PANEL_MIN, w)) : 560;
    } catch {
      return 560;
    }
  });
  const [isMobile, setIsMobile] = useState(false);
  const [theme, setTheme] = useState<Theme>("dark");
  const [mounted, setMounted] = useState(false);

  const frameRef = useRef<HTMLIFrameElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  const resizeRef = useRef<{ startX: number; startW: number; max: number } | null>(null);
  /** True only while the drag handle is held, so the iframe stops eating moves. */
  const [resizing, setResizing] = useState(false);
  /** Tucked away as a slim edge tab, leaving the chat full width. */
  const [collapsed, setCollapsed] = useState(false);
  /** Actual on-screen width of the scroll area, which drives the page scale. */
  const [availableWidth, setAvailableWidth] = useState(0);
  /** Width of the flex row this panel shares with the chat column. */
  const [rowWidth, setRowWidth] = useState(0);
  /** Edit mode: the page itself is a text field until toggled off. */
  const [editing, setEditing] = useState(false);
  /**
   * Which document the pending edits belong to. Derived rather than a plain
   * boolean so opening another row cannot inherit them, and so leaving edit
   * mode does not forget them: the edits are still on the page, and the
   * download still has to use them.
   */
  const [edit, setEdit] = useState<{ doc: GeneratedDocument; format: DocumentFormat } | null>(null);
  const [saving, setSaving] = useState(false);
  /** Bumped to force the iframe to remount, which is how Revert works. */
  const [reloadToken, setReloadToken] = useState(0);
  const editingRef = useRef(false);
  /** Read inside the iframe's event handlers, which outlive any one render. */
  const identityRef = useRef<{ doc: GeneratedDocument; format: DocumentFormat } | null>(null);
  const editListeners = useRef<AbortController | null>(null);
  /**
   * The last live selection. A toolbar click or a select dropdown can blur the
   * page and collapse the selection, so it is restored from here before every
   * command runs.
   */
  const savedRange = useRef<Range | null>(null);
  const [tools, setTools] = useState<Partial<Record<ToolName, boolean>>>({});
  const [blockTag, setBlockTag] = useState("p");
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  /**
   * Blob URL for the uploaded file, reported up by FilePreviewBody so the
   * header's Download button can hand back the original bytes.
   */
  const [fileObjectUrl, setFileObjectUrl] = useState<string | null>(null);
  /**
   * One panel, three payloads. Uploads and web sources are not editable
   * markdown documents, so they never enter edit mode.
   */
  const isUpload = file !== null;
  const isSources = !isUpload && sources !== null && sources.length > 0;
  const isDocument = !isUpload && !isSources;
  /**
   * Only a document can be edited. Deriving this rather than reading `editing`
   * directly means switching the panel over to an upload or a source list can
   * never leave a hidden edit mode switched on, waiting to greet the next
   * document that opens already in edit mode.
   */
  const editingActive = editing && isDocument;
  const edited =
    isDocument && edit !== null && doc !== null && edit.doc === doc && edit.format === format;
  const setUploadObjectUrl = useCallback((url: string | null) => {
    setFileObjectUrl(url);
  }, []);

  useEffect(() => {
    const el = bodyRef.current;
    // Skipped while collapsed: the body is unmounted then, and a stale
    // measurement would survive the re-expand and scale the page wrongly.
    if (!el || collapsed || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      setAvailableWidth(entry.contentRect.width);
    });
    observer.observe(el);
    setAvailableWidth(el.clientWidth);
    return () => observer.disconnect();
  }, [collapsed]);

  // The row narrows when the chat sidebar opens, so it is watched rather than
  // read once: the panel has to give way *before* the layout starts squeezing
  // it unpredictably.
  useEffect(() => {
    const row = asideRef.current?.parentElement;
    if (!row || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      setRowWidth(entry.contentRect.width);
    });
    observer.observe(row);
    setRowWidth(row.clientWidth);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // The Orca mark is drawn for the dark canvas, so the light theme has to flip
  // it or it disappears. Read after mount, matching the sidebar, so the server
  // and the first client render agree.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const read = () => {
      setMounted(true);
      setTheme(getTheme());
    };
    const t = setTimeout(read, 0);
    window.addEventListener(THEME_UPDATED_EVENT, read);
    return () => {
      clearTimeout(t);
      window.removeEventListener(THEME_UPDATED_EVENT, read);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  /**
   * What the iframe shows.
   *
   * PDF and DOCX are previewed differently on purpose. A PDF can only be
   * produced through the browser's print dialog, so there is no file to read
   * back: its preview is the print HTML, which is exactly what that dialog
   * renders. A DOCX *is* a file, so it is built and then read back with mammoth
   * — the preview is the genuine .docx, not a second rendering of the markdown
   * that could disagree with the download.
   *
   * The fetched HTML is tagged with the document it belongs to and matched
   * during render, so switching rows or documents falls back to loading without
   * clearing state inside the effect.
   */
  const [docx, setDocx] = useState<{ doc: GeneratedDocument; html: string } | null>(null);
  const [docxFailure, setDocxFailure] = useState<{ doc: GeneratedDocument; message: string } | null>(null);
  const wantDocx = format === "docx";

  useEffect(() => {
    if (format !== "docx" || !doc) return;

    let cancelled = false;

    (async () => {
      const { docxToPreviewHtml } = await import("@/lib/export/docxPreview");
      setDocx({ doc, html: await docxToPreviewHtml(doc.asChat, { document: true }) });
    })().catch((err: unknown) => {
      if (cancelled) return;
      setDocxFailure({
        doc,
        message: err instanceof Error ? err.message : t("doc.wordUnreadable"),
      });
    });

    return () => {
      cancelled = true;
    };
  }, [doc, format, t]);

  const docxHtml = wantDocx && docx?.doc === doc ? docx.html : null;
  const docxError = wantDocx && docxFailure?.doc === doc ? docxFailure.message : null;

  /**
   * Makes the rendered page editable, or not.
   *
   * The page lives in a same-origin sandboxed iframe, so its body can be
   * reached directly — no postMessage and no injected script, which the
   * sandbox forbids anyway. Listeners are attached to the *current* body
   * because every reload replaces it, and an AbortController takes the old
   * ones with it so a reload cannot leave two handlers marking edits.
   */
  /**
   * Reflects the current selection so the toolbar can show what is already
   * applied. State is only replaced when something actually changed, otherwise
   * every caret movement would re-render the panel.
   */
  const refreshTools = useCallback(() => {
    const frame = frameRef.current;
    const pageDocument = frame?.contentDocument;
    const selection = frame?.contentWindow?.getSelection();
    if (!pageDocument || !selection) return;

    if (selection.rangeCount) savedRange.current = selection.getRangeAt(0).cloneRange();

    const next: Partial<Record<ToolName, boolean>> = {};
    for (const command of TOOL_COMMANDS) {
      try {
        next[command] = pageDocument.queryCommandState(command);
      } catch {
        next[command] = false;
      }
    }

    let block = "p";
    const anchor = selection.anchorNode;
    if (anchor) {
      const element = anchor.nodeType === 1 ? (anchor as Element) : anchor.parentElement;
      const heading = element?.closest("h1, h2, h3, h4, h5, h6");
      if (heading) block = heading.tagName.toLowerCase();
      else if (element?.closest("blockquote")) block = "p";
    }
    // A reply can contain a level the toolbar does not offer; reporting it
    // would light up no button at all.
    if (!HEADING_CHOICES.some((choice) => choice.value === block)) block = "p";

    setTools((current) => {
      const same = TOOL_COMMANDS.every((command) => current[command] === next[command]);
      return same ? current : next;
    });
    setBlockTag((current) => (current === block ? current : block));
  }, []);

  const syncEditable = useCallback(() => {
    const page = frameRef.current?.contentDocument;
    const body = page?.body;
    editListeners.current?.abort();
    editListeners.current = null;
    if (!body || !page) return;

    const active = editingRef.current;
    // The page is a document, not React state: making it editable means writing
    // to the iframe's own body, which is the only way to reach it — the sandbox
    // forbids script inside the frame, so no postMessage either.
    /* eslint-disable react-hooks/immutability -- editing a DOM node reached through a ref */
    body.contentEditable = active ? "true" : "false";
    body.spellcheck = active;
    /* eslint-enable react-hooks/immutability */
    if (!active) return;

    const controller = new AbortController();
    const { signal } = controller;
    editListeners.current = controller;

    body.addEventListener("input", () => {
      const identity = identityRef.current;
      if (identity) setEdit(identity);
    }, { signal });

    // Keeps the toolbar's pressed states and the saved selection in step with
    // the caret.
    page.addEventListener("selectionchange", refreshTools, { signal });
    // Pasted rich text arrives as styled markup that would survive into the
    // document as stray formatting, so only the plain text is inserted.
    body.addEventListener(
      "paste",
      (event: ClipboardEvent) => {
        const text = event.clipboardData?.getData("text/plain");
        const frame = frameRef.current;
        if (text == null || !frame?.contentDocument || !frame.contentWindow) return;
        event.preventDefault();
        const selection = frame.contentWindow.getSelection();
        if (!selection?.rangeCount) return;
        const range = selection.getRangeAt(0);
        range.deleteContents();
        range.insertNode(frame.contentDocument.createTextNode(text));
        range.collapse(false);
        selection.removeAllRanges();
        selection.addRange(range);
      },
      { signal }
    );
  }, [refreshTools]);

  useEffect(() => {
    editingRef.current = editingActive;
    identityRef.current = doc ? { doc, format } : null;
    syncEditable();
    if (editingActive) frameRef.current?.contentDocument?.body?.focus();
  }, [editingActive, syncEditable, reloadToken, doc, format]);

  /**
   * Throws the typed changes away and puts the original document back on the
   * page. Bumping the token is what remounts the iframe, so the edits are gone
   * from the DOM rather than merely un-flagged.
   */
  const discardChanges = useCallback(() => {
    setEdit(null);
    setReloadToken((token) => token + 1);
  }, []);

  /**
   * Runs an editing command against the page.
   *
   * The selection is put back first: focusing a toolbar control collapses it,
   * and a command with no selection would insert instead of format. Afterwards
   * focus returns to the page so typing continues where the user left off.
   */
  const runCommand = useCallback(
    (command: string, value?: string) => {
      const frame = frameRef.current;
      const pageDocument = frame?.contentDocument;
      const selection = frame?.contentWindow?.getSelection();
      if (!pageDocument || !selection) return;

      // The saved range belongs to the page that was on screen when it was
      // taken. After a reload or a format switch the iframe holds a new
      // document, and re-adding a range from the old one throws, so it is
      // checked before use.
      const range = savedRange.current;
      if (range && range.commonAncestorContainer.ownerDocument === pageDocument) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
      try {
        pageDocument.execCommand(command, false, value);
      } catch {
        return;
      }
      pageDocument.body.focus();
      refreshTools();
    },
    [refreshTools]
  );

  const applyBlock = useCallback(
    (tag: string) => {
      // The engine expects the tag wrapped in angle brackets.
      runCommand("formatBlock", `<${tag}>`);
    },
    [runCommand]
  );

  const applyLink = useCallback(() => {
    const url = linkUrl.trim();
    setLinkOpen(false);
    setLinkUrl("");
    if (!url) return;
    const href = /^[a-z][\w+.-]*:/i.test(url) || url.startsWith("#") ? url : `https://${url}`;
    runCommand("createLink", href);
  }, [linkUrl, runCommand]);

  /** Removes inline marks and turns a heading back into ordinary text. */
  const clearFormatting = useCallback(() => {
    runCommand("removeFormat");
    applyBlock("p");
  }, [runCommand, applyBlock]);

  const srcDoc = useMemo(() => {
    if (!doc) return "";
    if (format === "pdf") return buildPrintHtml(doc.asChat, { document: true });
    return docxHtml ? buildDocxPreviewHtml(docxHtml, doc.title) : "";
  }, [doc, format, docxHtml]);

  /**
   * Downloads what is on screen.
   *
   * If the page was edited, it is converted back to markdown and the document
   * is rebuilt from that, so the file matches the preview. Reusing the original
   * reply instead would quietly ignore every edit.
   */
  const handleDownload = useCallback(async () => {
    // An upload is handed back exactly as it came in — the panel shows the
    // original file, so re-encoding it through the document pipeline would
    // only risk mangling it.
    if (file) {
      if (!fileObjectUrl) return;
      const a = document.createElement("a");
      a.href = fileObjectUrl;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }

    if (!doc) return;
    let target = doc;

    if (edited) {
      const body = frameRef.current?.contentDocument?.body;
      const html = body?.innerHTML ?? "";
      const { previewHtmlToMarkdown } = await import("@/lib/export/htmlToMarkdown");
      const markdown = previewHtmlToMarkdown(html);
      // An empty result means the page was cleared; downloading a blank file
      // would look like data loss, so the original is kept instead.
      if (markdown) {
        const { toGeneratedDocument } = await import("@/lib/documents/artifact");
        target = toGeneratedDocument({ type: doc.type, markdown });
      }
    }

    const { downloadGeneratedDocument } = await import("@/lib/documents/download");
    setSaving(true);
    try {
      await downloadGeneratedDocument(target, format, { name });
    } finally {
      setSaving(false);
    }
  }, [doc, edited, format, name, file, fileObjectUrl]);

  // The measured height is stored against the HTML it was measured from, so
  // opening a different document reads as "not measured yet" without needing an
  // effect to clear it.
  const [measured, setMeasured] = useState<{ src: string; height: number }>({ src: "", height: 0 });
  const pageHeight = measured.src === srcDoc ? measured.height : 0;

  const measure = useCallback(() => {
    const body = frameRef.current?.contentDocument?.body;
    if (!body) return;
    const next = Math.max(body.scrollHeight, 400);
    // Guard against a feedback loop: the wrapper height changes, but the
    // iframe's own document height does not, so this settles after one pass.
    setMeasured((current) =>
      current.src === srcDoc && Math.abs(current.height - next) <= 8 ? current : { src: srcDoc, height: next }
    );
  }, [srcDoc]);

  /**
   * The width the user dragged to, and how much of it is actually usable.
   *
   * `panelWidth` is a preference, not a command. The chat column beside it has
   * a hard minimum, so the panel only takes what is genuinely free: opening the
   * left sidebar narrows the row, and the panel keeps its full width as long as
   * the chat can still hold its minimum, shrinking only when it truly has to.
   */
  const maxAllowedWidth = Math.max(PANEL_MIN, (rowWidth || PANEL_MAX) - MAIN_MIN_WIDTH);
  const appliedWidth = Math.min(panelWidth, maxAllowedWidth);
  const width = isMobile ? undefined : appliedWidth;
  // Fit the page to the space actually available rather than to the stored
  // panel width: on mobile the drawer is full-screen, and on desktop the window
  // can resize without the stored width changing.
  const scale = Math.min(1, Math.max(0.35, (availableWidth - 40) / PAGE_WIDTH));

  function startResize(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    // Start from what is on screen, not from the stored preference: after the
    // row narrowed, those differ, and a drag from the stale value jumps.
    resizeRef.current = {
      startX: e.clientX,
      startW: appliedWidth,
      max: maxAllowedWidth,
    };
    setResizing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onResize(e: React.PointerEvent<HTMLDivElement>) {
    const drag = resizeRef.current;
    if (!drag) return;
    // The panel is docked right and the handle sits on its LEFT edge, so
    // dragging the handle towards the left has to widen it. This matches the
    // gesture users already had in the upload preview this panel absorbed.
    const delta = drag.startX - e.clientX;
    setPanelWidth(Math.min(drag.max, Math.max(PANEL_MIN, drag.startW + delta)));
  }

  function endResize() {
    if (!resizeRef.current) return;
    resizeRef.current = null;
    setResizing(false);
    try {
      localStorage.setItem(WIDTH_KEY, String(panelWidth));
    } catch {}
  }

  if (!doc && !file && !isSources) return null;

  /*
   * Generated documents are named by their format. The document's own title is
   * already on the page as its first heading, so repeating it up here said the
   * same thing twice, and the type label ("Resume") was a third piece of chrome
   * describing a file the user just clicked.
   *
   * An upload has no generated title at all, so the format label would say
   * nothing useful ("IMAGE" tells you nothing you cannot see). Its own name is
   * the only label that identifies it, and it is the name the user's file
   * manager knows it by.
   */
  const headerLabel = isSources
    ? t("sources.heading")
    : isUpload
      ? file.name
      : format === "docx"
        ? "DOCX"
        : "PDF";

  // Collapsed: tuck into a slim tab on the right edge so the chat stays fully
  // visible. Uploads and sources collapse into the same tab.
  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        className="fixed inset-y-0 right-0 z-50 flex w-11 flex-col items-center gap-3 border-l border-[#333333] bg-[#121212] py-4 text-[#9a9a9a] transition-colors hover:text-[#d4d4d4]"
        title={t("doc.open")}
      >
        <ChevronLeft size={18} />
        <FileText size={16} className="shrink-0" />
        <span className="text-[10px] font-medium uppercase tracking-widest [writing-mode:vertical-rl]">
          {isSources
            ? t("sources.heading")
            : isUpload
              ? t("common.file")
              : t("common.document")}
        </span>
      </button>
    );
  }

  return (
    <aside
      ref={asideRef}
      className="
        relative z-40 h-full shrink-0 flex flex-col
        max-w-none w-full
        bg-[#121212] border-l border-[#333333]
        shadow-2xl
        animate-in slide-in-from-right duration-300

        max-md:fixed max-md:inset-0 max-md:z-50 max-md:w-auto max-md:max-w-none
        md:max-w-[92vw] md:w-auto
      "
      style={{ width }}
      aria-label={t("doc.preview")}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        onPointerDown={startResize}
        onPointerMove={onResize}
        onPointerUp={endResize}
        onPointerCancel={endResize}
        /* Without this the drag survives a lost capture and the next stray
           pointer move keeps resizing the panel from a stale origin. */
        onLostPointerCapture={endResize}
        className="absolute left-0 top-0 z-10 hidden h-full w-[8px] cursor-ew-resize touch-none select-none transition-colors hover:bg-white/[0.05] md:block"
        title={t("doc.resize")}
      >
        <span className="absolute left-[2.5px] top-1/2 h-10 w-[3px] -translate-y-1/2 rounded-full bg-white/15" />
      </div>

      <div className="flex flex-shrink-0 items-center justify-between gap-2 border-b border-[#333333] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/icon-dark.svg"
            alt="OrcaChat"
            draggable={false}
            className="h-7 w-7 shrink-0 select-none object-contain hidden dark:block"
          />
          <img
            src="/brand/icon-light.svg"
            alt="OrcaChat"
            draggable={false}
            className="h-7 w-7 shrink-0 select-none object-contain block dark:hidden"
          />
          <h3
            className="truncate text-sm font-medium text-[#d4d4d4]"
            title={headerLabel}
          >
            {headerLabel}
          </h3>
        </div>
        <div className="flex items-center gap-1">
          {/*
            Editing is driven by two buttons rather than an Edit/Done pair. The X
            puts the page back the way it was, and the tick keeps what was typed
            and leaves edit mode, which is what the Download then uses. A single
            toggling button could not say which of the two it would do.

            Uploads and web sources are shown, not authored, so they get neither
            button.
          */}
          {isDocument && editingActive && edited && (
            <button
              type="button"
              onClick={discardChanges}
              title={t("doc.discard")}
              aria-label={t("doc.discard")}
              className="dc-preview-btn rounded-md p-1.5 text-[#9a9a9a] transition hover:bg-[#242424] hover:text-[#d4d4d4]"
            >
              <X size={16} />
            </button>
          )}

          {isDocument &&
            (editingActive ? (
              <button
                type="button"
                onClick={() => setEditing(false)}
                title={t("doc.saveAndFinish")}
                aria-label={t("doc.saveAndFinish")}
                className="dc-preview-btn inline-flex items-center gap-1.5 rounded-md bg-[#3a3a3a]/20 dc-l-at px-2 py-1.5 text-xs text-[#ffffff] dc-l-a transition hover:bg-[#3a3a3a]/30 dc-l-ath"
              >
                <Check size={15} />
                <span className="hidden sm:inline">{t("doc.save")}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setEditing(true)}
                title={t("doc.editOnPage")}
                className="dc-preview-btn inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-[#9a9a9a] transition hover:bg-[#242424] hover:text-[#d4d4d4]"
              >
                <span className="hidden sm:inline">{t("doc.edit")}</span>
              </button>
            ))}
          {!isSources && (
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={saving}
              title={
                isUpload
                  ? t("doc.downloadFile", { name: file.name })
                  : t(
                      edited ? "doc.downloadFormatEdited" : "doc.downloadFormat",
                      { format: format.toUpperCase() }
                    )
              }
              className="dc-preview-btn inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-[#9a9a9a] transition hover:bg-[#242424] hover:text-[#d4d4d4] disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              <span className="hidden sm:inline">{t("common.download")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title={t("doc.collapse")}
            className="dc-preview-btn hidden rounded-md p-1.5 text-[#9a9a9a] transition hover:bg-[#242424] hover:text-[#d4d4d4] md:inline-flex"
          >
            <ChevronRight size={18} />
          </button>
          <button
            type="button"
            onClick={onClose}
            title={t("doc.close")}
            className="dc-preview-btn rounded-md p-1.5 text-[#9a9a9a] transition hover:bg-[#242424] hover:text-[#d4d4d4]"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      <div
        ref={bodyRef}
        className={`min-h-0 flex-1 overflow-auto ${isDocument ? "bg-[#0a0a0a]" : "bg-[#121212]"}`}
      >
        {/*
          Uploads and sources fill the panel edge to edge. The scaled 816px page
          below is for the document only: it exists to reproduce printed paper
          for export, and wrapping a photo or a source list in it would just add
          a white border and shrink the content.
        */}
        {!isDocument ? (
          <FilePreviewBody
            file={file}
            sources={isSources ? sources : null}
            onObjectUrl={setUploadObjectUrl}
          />
        ) : (
          <div className="mx-auto w-fit px-5 py-5">
            {/* The DOCX has to be built and read back before there is anything to
                show, so that row loads rather than flashing a blank page. */}
            {format === "docx" && (!docxHtml || docxError) ? (
                <div
                  role="status"
                  className="flex w-[794px] flex-col items-center justify-center gap-2 rounded-sm bg-white px-8 py-16 text-center shadow-2xl"
                >
                {docxError ? (
                  <>
                    <p className="text-sm font-medium text-[#555555]">{t("doc.wordUnreadable")}</p>
                    <p className="text-xs text-[#5a5a5a]">{docxError}</p>
                  </>
                ) : (
                  <>
                    <Loader2 size={20} className="animate-spin text-[#5a5a5a]" />
                    <p className="text-sm text-[#5a5a5a]">{t("doc.wordOpening")}</p>
                  </>
                )}
              </div>
            ) : (
              <div
                className={`relative overflow-hidden rounded-sm bg-white shadow-2xl ring-offset-0 ${
                  editingActive ? "ring-2 ring-[#d4d4d4] dc-l-ar" : ""
                }`}
                style={{
                  width: PAGE_WIDTH * scale,
                  height: pageHeight ? pageHeight * scale : 600 * scale,
                }}
              >
                <iframe
                  ref={frameRef}
                  key={reloadToken}
                  title={doc?.title ?? t("common.document")}
                  srcDoc={srcDoc}
                  onLoad={() => {
                    measure();
                    // The reload replaced the body, so edit mode has to be
                    // re-applied to the new one.
                    syncEditable();
                  }}
                  /* No scripts: the print HTML is static, and a document is
                     model-generated text, so it never needs to execute anything. */
                  sandbox="allow-same-origin allow-scripts"
                  className="absolute left-0 top-0 origin-top-left border-0 bg-white"
                  style={{
                    width: PAGE_WIDTH,
                    height: pageHeight || 1123,
                    transform: `scale(${scale})`,
                    // An iframe is its own browsing context: once the drag passes
                    // over the page, pointer moves stop reaching the handle and the
                    // resize stalls or selects the document text instead.
                    pointerEvents: resizing ? "none" : "auto",
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {isDocument && editingActive && (
        <div className="flex-shrink-0 border-t border-[#333333] bg-[#121212]">
          {linkOpen && (
            <div className="flex items-center gap-2 border-b border-[#333333] px-3 py-2">
              <Link2 size={13} className="shrink-0 text-[#9a9a9a]" />
              <input
                autoFocus
                value={linkUrl}
                onChange={(event) => setLinkUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") applyLink();
                  if (event.key === "Escape") {
                    // Escape closes this field, not the whole preview: the
                    // panel-level handler would otherwise throw away the edit.
                    event.stopPropagation();
                    setLinkOpen(false);
                    setLinkUrl("");
                  }
                }}
                placeholder="https://example.com"
                aria-label={t("doc.linkAddress")}
                className="min-w-0 flex-1 rounded border border-[#333333] bg-[#0a0a0a] px-2 py-1 text-xs text-[#d4d4d4] outline-none placeholder:text-[#4d4d4d] focus:border-[#d4d4d4] dc-l-ad"
              />
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={applyLink}
                className="rounded bg-[#3a3a3a] dc-l-ab px-2 py-1 text-xs font-medium text-white transition hover:bg-[#4a4a4a] dc-l-abh"
              >
                {t("common.apply")}
              </button>
            </div>
          )}

          <div
            role="toolbar"
            aria-label={t("doc.textFormatting")}
            className="flex flex-wrap items-center gap-0.5 px-2 py-1.5"
          >
            {HEADING_CHOICES.map((choice) => (
              <ToolButton
                key={choice.value}
                title={t("doc.heading", { level: choice.label })}
                className="w-9 text-[11px] font-bold"
                active={blockTag === choice.value}
                onClick={() => applyBlock(choice.value)}
              >
                {choice.label}
              </ToolButton>
            ))}

            <span className="mx-1 h-5 w-px bg-[#333333]" />

            <ToolButton title={t("doc.bold")} active={tools.bold} onClick={() => runCommand("bold")}>
              <Bold size={14} />
            </ToolButton>
            <ToolButton title={t("doc.italic")} active={tools.italic} onClick={() => runCommand("italic")}>
              <Italic size={14} />
            </ToolButton>
            <ToolButton
              title={t("doc.underline")}
              active={tools.underline}
              onClick={() => runCommand("underline")}
            >
              <Underline size={14} />
            </ToolButton>
            <ToolButton
              title={t("doc.strikethrough")}
              active={tools.strikeThrough}
              onClick={() => runCommand("strikeThrough")}
            >
              <Strikethrough size={14} />
            </ToolButton>

            <span className="mx-1 h-5 w-px bg-[#333333]" />

            <ToolButton
              title={t("doc.bulletList")}
              active={tools.insertUnorderedList}
              onClick={() => runCommand("insertUnorderedList")}
            >
              <List size={14} />
            </ToolButton>
            <ToolButton
              title={t("doc.numberedList")}
              active={tools.insertOrderedList}
              onClick={() => runCommand("insertOrderedList")}
            >
              <ListOrdered size={14} />
            </ToolButton>
            <ToolButton
              title={t("doc.link")}
              active={linkOpen}
              onClick={() => setLinkOpen((open) => !open)}
            >
              <Link2 size={14} />
            </ToolButton>

            <span className="mx-1 h-5 w-px bg-[#333333]" />

            <ToolButton title={t("doc.undo")} onClick={() => runCommand("undo")}>
              <Undo2 size={14} />
            </ToolButton>
            <ToolButton title={t("doc.redo")} onClick={() => runCommand("redo")}>
              <Redo2 size={14} />
            </ToolButton>
            <ToolButton title={t("doc.clearFormatting")} onClick={clearFormatting}>
              <Eraser size={14} />
            </ToolButton>
          </div>
        </div>
      )}
    </aside>
  );
}
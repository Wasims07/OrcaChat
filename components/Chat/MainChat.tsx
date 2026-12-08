"use client";

import { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo, memo } from "react";
import dynamic from "next/dynamic";
import { Source } from "@/components/Chat/WebSearch/Sources";
import CitationLine from "@/components/Chat/WebSearch/CitationLine";

// ✅ Lazy load heavy components - ONLY load when needed
const ChatInput = dynamic(
  () => import("@/components/Chat/ChatInput"),
  {
    ssr: false,
    loading: () => <div className="h-[120px] animate-pulse bg-gray-800/20 rounded-xl" />
  }
);
import type { ComposerMode } from "@/components/Chat/ChatInput";
import { detectDocumentRequest } from "@/lib/documents/detect";
import { isDocumentTypeId, type DocumentTypeId } from "@/lib/documents/catalog";

const NewChat = dynamic(
  () => import("@/components/Chat/NewChat"),
  { ssr: false }
);

const SelectionToolbar = dynamic(
  () => import("@/components/Chat/SelectionToolbar"),
  { ssr: false }
);

const MarkdownRenderer = dynamic(
  () => import("@/components/Chat/Renderers/MarkdownRenderer"),

  { 
    ssr: false,
    loading: () => <MarkdownLoading />
  }
);

// Named component rather than an inline arrow so `useT` is legal here — the
// dynamic import mounts it exactly like any other component.
function MarkdownLoading() {
  const t = useT();
  return <div className="animate-pulse text-gray-400">{t("common.loadingContent")}</div>;
}

// ✅ Lightweight icons - import only what you need
import { 
  PanelLeft, 
  Copy, 
  Check, 
  Pencil, 
  RotateCcw, 
  Loader2, 
  AlertCircle,
  File,
  Download,
  Globe,
  Paperclip,
} from "lucide-react";

import {
  saveChatSession,
  createChatId,
  generateTitle,
  getChatSession,
  markChatOpened,
  ensureChatsLoaded,
  type MessageImage,
} from "@/lib/chatStorage";
import ModelSelector from "@/components/Chat/ModelSelector";
import DocumentCard from "@/components/Chat/DocumentCard";
import StructuredDocumentRenderer from "@/components/Chat/StructuredDocumentRenderer";
import GeneratedDocumentCard from "@/components/Chat/GeneratedDocumentCard";
import PdfPreviewPanel from "@/components/Chat/PdfPreviewPanel";
import { markdownToSpec } from "@/lib/documents/markdownToSpec";
import { extractDocumentJson } from "@/lib/documents/parseDocumentJson";
import SiteIcon from "@/components/UI/SiteIcon";
import { stripDocumentBlocks } from "@/lib/documents/stripDocumentBlocks";
import { renumberCitations } from "@/lib/citationLine";
import { toGeneratedDocument, type GeneratedDocument } from "@/lib/documents/artifact";
import type { DocumentFormat } from "@/lib/documents/download";

// Sidebar panes rendered only when the user opens them — keep them out of the
// initial bundle and fetch on demand.
const ModelsManager = dynamic(
  () => import("@/components/Sidebar/ModelsManager"),
  { ssr: false }
);
const Guide = dynamic(
  () => import("@/components/Sidebar/Guide"),
  { ssr: false }
);
// The document preview pulls in the print-HTML writer and therefore `marked`.
// Chat itself renders markdown through react-markdown, so a static import here
// would add a second markdown parser to the initial bundle for everyone.
const DocumentPreviewPanel = dynamic(
  () => import("@/components/Chat/DocumentPreviewPanel"),
  { ssr: false }
);

// Sports live-score card — fetched only when a sports-y query hits (kept out
// of the initial bundle for everyone else).
const SportsScoreCard = dynamic(
  () => import("@/components/Chat/WebSearch/SportsScoreCard"),
  { ssr: false }
);
import {
  getCustomModels,
  getStoredSelectedModel,
  storeSelectedModel,
} from "@/lib/modelStore";
import { getTheme, resolveTheme, THEME_UPDATED_EVENT } from "@/lib/profile";
import { ocrImageText } from "@/lib/imageOcr";
import {
  readStoredImageOptions,
  writeStoredImageOptions,
  parseAspectRatio,
  parseOutputFormat,
  type ImageAspectRatio,
  type ImageOptions,
  type ImageOutputFormat,
} from "@/lib/imageOptions";
import { getSportsMatch, looksLikeSportsQuery, type SportsMatch } from "@/lib/sports";
import {
  consumeFreeTierChat,
  getFreeTierUsage,
} from "@/lib/freeTier";
import { getAnonClientToken } from "@/lib/clientToken";
import { classifyFile } from "@/lib/filePreview";
import { useT } from "@/lib/i18n";

import { ORCA_AUTO_ID } from "@/lib/baseModels";

// Default shared pool (Orca O = OpenRouter). The route fails over to Groq
// automatically, so this is only the starting point. Keep in sync with
// ORCA_AUTO_ID in lib/baseModels.ts — that is the value the server matches on.
const FREE_TIER_MODEL = ORCA_AUTO_ID;

/**
 * What the single right-hand preview slot is showing.
 *
 * Exactly one of these exists at a time, which is what stops an uploaded file
 * and a generated document from being previewed side by side. The bodies differ
 * — an upload is rendered by file type, a generated document by the document
 * preview — but they share the one slot and the one close button.
 */
type PreviewTarget =
  | { kind: "file"; file: File }
  | { kind: "sources"; sources: Source[] }
  | {
      kind: "document";
      document: GeneratedDocument;
      format: DocumentFormat;
      name: string;
    };

type MainChatProps = {
  sidebarOpen: boolean;
  onOpenSidebar: () => void;
  onChatIdChange?: (chatId: string) => void;
  chatId?: string | null;
  focusMessageId?: number | null;
  onFocusMessageHandled?: () => void;
};

type AttachmentMeta = {
  name: string;
  size: number;
};

type Message = {
  id: number;
  role: "user" | "assistant";
  content: string;
  /** Full prompt sent to the AI (includes extracted file contents). Hidden from the UI. */
  llmContent?: string;
  attachments?: AttachmentMeta[];
  /** Reference websites linked to this assistant reply. */
  sources?: Source[];
  /** Set when this reply is a generated image rather than a text response. */
  image?: MessageImage;
  /** Set when this reply is a generated document rather than a chat response. */
  documentType?: string;
  /** Persisted structured document spec for regeneration after temp purge. */
  documentSpec?: any;
  /** Persisted sources for reload fidelity. */
  citedSources?: any[];
  allSources?: any[];
};
// =========================================
// Helper: Read File as Text
// =========================================
const readFileAsText = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const result = e.target?.result;
        if (typeof result === "string") {
          resolve(result);
        } else {
          resolve("Image file (binary data not shown)");
        }
      } catch {
        reject(new Error("Failed to read file"));
      }
    };
    reader.onerror = () => reject(new Error("File read error"));

    if (file.type.startsWith("image/")) {
      reader.readAsDataURL(file);
    } else {
      reader.readAsText(file);
    }
  });
};

// =========================================
// Helper: Convert File → base64
// =========================================
const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(",")[1] || result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

// =========================================
// Helper: Extract readable text from a file
// (PDF → pdf-parse, Word/Excel → mammoth/SheetJS on the server)
// =========================================
const MAX_FILE_CHARS = 12000;

const extractFileText = async (file: File, t: ReturnType<typeof useT>): Promise<string> => {
  const kind = classifyFile(file);

  if (kind === "image") {
    // ✅ OCR the image so the AI can read any embedded text.
    return await ocrImageText(file);
  }

  if (kind === "pdf" || kind === "docx" || kind === "xlsx" || kind === "xls") {
    try {
      const base64 = await fileToBase64(file);

      if (kind === "pdf") {
        const res = await fetch("/api/parse-pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ file: base64, fileName: file.name }),
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        if (!data.text || !data.text.trim()) {
          throw new Error(data.message || t("chat.pdfNoText"));
        }
        return data.text;
      }

      const res = await fetch("/api/preview-file", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Client-Token": getAnonClientToken(),
        },
        body: JSON.stringify({
          file: base64,
          fileName: file.name,
          mode: "text",
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      if (!data.text || !data.text.trim()) {
        throw new Error(t("chat.fileNoText"));
      }
      return data.text;
    } catch (error) {
      console.error("❌ extractFileText failed:", error);
      throw error;
    }
  }

  return await readFileAsText(file);
};


// =========================================
// Copy Button Component - MEMOIZED
// =========================================
const CopyButton = memo(function CopyButton({ content }: { content: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      const cleanContent = content
        .replace(/\*\*/g, "")
        .replace(/### /g, "")
        .replace(/---\s*/g, "")
        .replace(/\*/g, "")
        .replace(/`/g, "")
        .replace(/\n{3,}/g, "\n\n");

      await navigator.clipboard.writeText(cleanContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      console.error("Unable to copy message");
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={t("message.copy")}
      className="dc-msg-action"
    >
      {copied ? (
        <Check size={14} className="text-[#d4d4d4] dc-l-a" />
      ) : (
        <Copy size={14} strokeWidth={1.7} />
      )}
    </button>
  );
});

// =========================================
// Action Button Component - MEMOIZED
// =========================================
const ActionButton = memo(function ActionButton({
  icon,
  title,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="dc-msg-action"
      title={title}
    >
      {icon}
    </button>
  );
});

// =========================================
// Edit Message Component - MEMOIZED
// =========================================
const EditMessage = memo(function EditMessage({
  initialValue,
  onCancel,
  onSave,
}: {
  initialValue: string;
  onCancel: () => void;
  onSave: (content: string) => void;
}) {
  const t = useT();
  const [value, setValue] = useState(initialValue);

  return (
    <div className="w-full min-w-[300px]">
      <textarea
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
        className="min-h-[100px] w-full resize-none rounded-md border border-[#333333] bg-[#121212] px-4 py-3 text-[15px] leading-6 text-[#d4d4d4] outline-none focus:border-[#d4d4d4] dc-l-ad"
      />
      <div className="mt-2 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-[#333333] px-3 py-1.5 text-xs text-[#9a9a9a] transition hover:bg-[#242424] hover:text-[#d4d4d4]"
        >
          {t("common.cancel")}
        </button>
        <button
          type="button"
          onClick={() => onSave(value)}
          disabled={!value.trim()}
          className="rounded-md bg-[#3a3a3a] dc-l-ab px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#4a4a4a] dc-l-abh disabled:opacity-40"
        >
          {t("common.save")}
        </button>
      </div>
    </div>
  );
});

// =========================================
// Message Bubble Component - MEMOIZED
// =========================================
function formatImageBytes(bytes: number): string {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Renders a generated image inline in the conversation, the way a chat
// assistant shows an image reply. Bytes are stored with the message as a data
// URL (the provider's own link is signed and expires), so there is no second
// network request and nothing to break later.
function GeneratedImage({ image }: { image: MessageImage }) {
  const t = useT();
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  const handleDownload = useCallback(() => {
    const ext = image.dataUrl.startsWith("data:image/png") ? "png" : "jpg";
    const a = document.createElement("a");
    a.href = image.dataUrl;
    a.download = `orcachat-${Date.now()}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }, [image.dataUrl]);

  return (
    <div className="flex flex-col gap-2">
      {status === "failed" ? (
        <div className="rounded-md border border-[#333333] bg-[#121212] px-3 py-6 text-center text-[13px] text-[#9a9a9a]">
          {t("message.imageFailed")}
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-md border border-[#333333] bg-[#121212]">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL held in the message; next/image would only re-encode it */}
          <img
            src={image.dataUrl}
            alt={image.prompt}
            onLoad={() => setStatus("ready")}
            onError={() => setStatus("failed")}
            className={`w-full transition-opacity duration-300 ${status === "ready" ? "opacity-100" : "opacity-0"}`}
          />
          {status === "loading" && (
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 size={18} className="animate-spin text-[#9a9a9a]" />
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] text-[#7a7a7a]">
          {image.aspectRatio}
          {formatImageBytes(image.bytes) && ` · ${formatImageBytes(image.bytes)}`}
        </span>
        <button
          type="button"
          onClick={handleDownload}
          className="flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-[#333333] px-2 text-[11px] font-mono text-[#9a9a9a] transition hover:bg-[#242424] hover:text-[#d4d4d4]"
          title={t("message.downloadImage")}
        >
          <Download size={13} />
          {t("common.download")}
        </button>
      </div>
    </div>
  );
}

const MessageBubble = memo(function MessageBubble({
  message,
  editing,
  onEdit,
  onCancel,
  onSave,
  onRegenerate,
  isLoading,
  isIncomplete,
  loadingLabel,
  onContinue,
hasSources,
  onShowSources,
  onOpenAttachment,
  suggestions,
  onSuggestion,
  onPreviewDocument,
  onPreviewStructured,
  openPreviewId,
  onPersistSpec,
  initialSpec,
  sources,
  userMessage,
}: {
  message: Message;
  editing: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onSave: (content: string) => void;
  onRegenerate?: () => void;
  isLoading?: boolean;
  isIncomplete?: boolean;
  loadingLabel?: string;
  onContinue?: () => void;
  hasSources?: boolean;
  onShowSources?: () => void;
  onOpenAttachment?: (index: number) => void;
  suggestions?: string[];
  onSuggestion?: (question: string) => void;
  onPreviewDocument?: (document: GeneratedDocument, format: DocumentFormat, name: string) => void;
  onPreviewStructured?: (d: { id: string; title: string; format: "pdf" | "docx" }) => void;
  openPreviewId?: string;
  onPersistSpec?: (spec: any) => void;
  initialSpec?: any;
/** References the model cited, rendered as the trailing "Sources:" line. */
  sources?: Source[];
  userMessage?: string;
}) {
  const t = useT();
  const isUser = message.role === "user";
  const isStreaming = isLoading && message.content === "";
  const [manualDoc, setManualDoc] = useState<any>(null);
  const [manualPreview, setManualPreview] = useState(false);

  return (
    <div
      data-msg-id={message.id}
      className={`flex w-full ${isUser ? "justify-end" : "justify-start"}`}
    >
      {isUser ? (
        <div className="flex max-w-[85%] flex-col items-end">
          {editing ? (
            <EditMessage
              initialValue={message.content}
              onCancel={onCancel}
              onSave={onSave}
            />
          ) : (
            <>
              <div
                data-selectable-msg=""
                className="dc-user-bubble whitespace-pre-wrap rounded-md rounded-br-md border border-[#333333] bg-[#242424] px-5 py-3.5 text-[15px] leading-7 text-[#d4d4d4] [text-wrap:pretty]"
              >
                {message.content}
              </div>
              {message.attachments && message.attachments.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {message.attachments.map((att, i) => (
                    <button
                      key={`${att.name}-${i}`}
                      type="button"
                      onClick={() => onOpenAttachment?.(i)}
                      disabled={!onOpenAttachment}
                      className={`flex h-8 max-w-[220px] items-center gap-1.5 rounded-md border border-[#333333] bg-[#121212] px-2.5 text-[12px] text-[#d4d4d4] ${
                        onOpenAttachment
                          ? "transition hover:border-[#d4d4d4] dc-l-adh hover:bg-[#1a1a1a] hover:text-[#f5f5f5]"
                          : "cursor-default"
                      }`}
                      title={
                        onOpenAttachment
                          ? t("message.previewAttachment", { name: att.name })
                          : `${att.name} (${(att.size / 1024).toFixed(1)} KB)`
                      }
                    >
                      <Paperclip size={12} className="shrink-0 text-[#9a9a9a]" />
                      <span className="truncate">{att.name}</span>
                      <span className="shrink-0 text-[10px] text-[#9a9a9a]">
                        {(att.size / 1024).toFixed(1)} KB
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-1 flex items-center gap-1">
                <CopyButton content={message.content} />
                <button
                  type="button"
                  onClick={onEdit}
                  title={t("message.edit")}
                  className="dc-msg-action"
                >
                  <Pencil size={14} strokeWidth={1.7} />
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="flex min-w-0 w-full max-w-[85%] flex-col">
          <div className="min-w-0">
            {isStreaming ? (
              <div className="flex items-center gap-2 py-1 text-[#9a9a9a]">
                <Loader2 size={14} className="animate-spin" />
                <span className="font-mono text-[13px]">{loadingLabel || t("message.thinking")}</span>
              </div>
            ) : message.image ? (
              <GeneratedImage image={message.image} />
            ) : (
              <div data-selectable-msg="" className="min-w-0">
                <MarkdownRenderer content={renumberCitations(stripDocumentBlocks(message.content, { streaming: Boolean(isStreaming) }).visibleText || (isStreaming ? "" : message.content), sources || []).text} />
                {/* Attribution sits inside the selectable bubble but outside the
                    markdown, so copying the answer takes the prose and not the
                    reference line. */}
                <CitationLine content={message.content} sources={sources ?? []} />
                {process.env.NEXT_PUBLIC_STRUCTURED_DOCS === "true" && !isUser && (
                  <StructuredDocumentRenderer messageId={String(message.id)} content={message.content} isStreaming={Boolean(isStreaming)} userMessage={userMessage} onPreview={onPreviewStructured} openPreviewId={openPreviewId} onPersistSpec={onPersistSpec} initialSpec={initialSpec} />
                )}
              </div>
            )}
            <div className="mt-3 flex items-center gap-1">
              <CopyButton content={message.content} />
              <ActionButton
                icon={<RotateCcw size={13} />}
                title={t("message.regenerate")}
                onClick={onRegenerate}
              />

              {hasSources && onShowSources && (
                <button
                  type="button"
                  onClick={onShowSources}
                  className="flex h-7 items-center gap-1.5 rounded-md border border-[#333333] px-2 text-[11px] font-mono text-[#9a9a9a] transition hover:bg-[#242424] hover:text-[#d4d4d4]"
                  title={t("message.websites")}
                >
                  <span className="flex -space-x-1">
                    {(sources ?? []).slice(0, 3).map((s, i) => (
                      <SiteIcon key={i} domain={s.domain || ""} size={12} />
                    ))}
                  </span>
                  {t("message.websitesLabel")}
                </button>
              )}
            </div>
            {/* A generated document gets a download card, since the whole point
                of the request was a file. Suppressed while streaming so the
                half-written markdown can't be turned into a document. */}
            {process.env.NEXT_PUBLIC_STRUCTURED_DOCS !== "true" && !isUser && !isStreaming && isDocumentTypeId(message.documentType ?? "") && message.content.trim() && (
              <div className="mt-3 w-full">
                <DocumentCard
                  document={toGeneratedDocument({ type: message.documentType as DocumentTypeId, markdown: message.content })}
                  onPreview={
                    onPreviewDocument
                      ? (format, name) =>
                          onPreviewDocument(
                            toGeneratedDocument({
                              type: message.documentType as DocumentTypeId,
                              markdown: message.content,
                            }),
                            format,
                            name,
                          )
                      : undefined
                  }
                  disabled={isLoading}
                />
              </div>
            )}
            {manualDoc && <GeneratedDocumentCard doc={manualDoc} onOpen={() => setManualPreview(true)} />}
            {manualPreview && manualDoc && (
              <PdfPreviewPanel url={`/api/documents/${manualDoc.id}/download?format=pdf`} title={manualDoc.title} onClose={() => setManualPreview(false)} />
            )}
            {process.env.NODE_ENV !== "production" && !isUser && typeof window !== "undefined" && window.localStorage?.getItem("orca-debug") === "1" && (
              <div className="mt-1 text-[10px] text-[var(--text-muted)]">
                [debug] flag={String(process.env.NEXT_PUBLIC_STRUCTURED_DOCS === "true")} detect={String(!!userMessage && !!detectDocumentRequest(userMessage))} docJsonBlock={String(/```document-json/.test(message.content))} parsed={String(!!extractDocumentJson(message.content))} mdFence={String(/```(?:markdown|md)/.test(message.content))} len={message.content.length}
              </div>
            )}
            {!isUser && onContinue && isIncomplete && (
              <div className="mt-3 flex items-center gap-2">
                <button
                  onClick={onContinue}
                  disabled={isLoading}
                  className="
                    flex items-center gap-1.5
                    px-3 py-1.5
                    text-xs font-medium font-mono
                    text-[#9a9a9a]
                    border border-[#333333]
                    rounded-md
                    hover:bg-[#242424]
                    hover:text-[#d4d4d4]
                    hover:border-[#4d4d4d]
                    transition-all
                    disabled:opacity-40
                    disabled:cursor-not-allowed
                  "
                >
                  <span>{t("message.continue")}</span>
                </button>
              </div>
            )}
            {suggestions && suggestions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {suggestions.map((s, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onSuggestion?.(s)}
                    disabled={!onSuggestion}
                    className="group/followup flex items-center gap-1.5 rounded-full border border-[#333333] bg-[#121212] px-3 py-1.5 text-left text-[12px] leading-5 text-[#9a9a9a] transition-all hover:border-[#d4d4d4] dc-l-adh hover:bg-[#1a1a1a] hover:text-[#f5f5f5] disabled:opacity-50"
                  >
                    <span className="text-[#7a7a7a] transition-colors group-hover/followup:text-[#e5e5e5] dc-l-gh">
                      +
                    </span>
                    <span className="truncate">{s}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});

// =========================================
// MainChat Component
// =========================================
export default function MainChat({
  sidebarOpen,
  onOpenSidebar,
  onChatIdChange,
  chatId: externalChatId,
  focusMessageId,
  onFocusMessageHandled,
}: MainChatProps) {
  const t = useT();
  // --- State ---
  const [messages, setMessages] = useState<Message[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [webSearchEnabled, setWebSearchEnabled] = useState(true);
  const [sourcesByMessage, setSourcesByMessage] = useState<
    Record<number, Source[]>
  >({});
  const [suggestionsByMessage, setSuggestionsByMessage] = useState<
    Record<number, string[]>
  >({});
  const [filesByMessage, setFilesByMessage] = useState<Record<number, File[]>>({});
  const [currentChatId, setCurrentChatId] = useState<string | null>(
    externalChatId || null
  );
  /**
   * The one right-hand preview slot.
   *
   * Uploaded files, reference sites and generated documents were three separate
   * pieces of state, so opening an upload left a generated document's panel
   * mounted too and the two sat side by side, squeezing the chat into a sliver.
   * One value cannot be in two places: opening anything necessarily replaces
   * whatever was there, which is the behaviour the single close button implies.
   */
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  const [structuredDocPreview, setStructuredDocPreview] = useState<{ id: string; title: string; format: "pdf" | "docx" } | null>(null);
  const [previewRatio, setPreviewRatio] = useState<number>(() => { try { const v = localStorage.getItem("orcachat_preview_ratio"); return v ? parseFloat(v) : 0.5; } catch { return 0.5; } });
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const [isIncomplete, setIsIncomplete] = useState(false);
  const [lastAssistantId, setLastAssistantId] = useState<number | null>(null);

  // --- Model State ---
  // NOTE: no localStorage reads here (would break SSR hydration). Stored
  // model is restored after mount in the effect below. Defaults to the free
  // tier router until a custom model is selected or restored.
  const [selectedModelId, setSelectedModelId] = useState(FREE_TIER_MODEL);
  const [selectedModelApiKey, setSelectedModelApiKey] = useState("");
  const [selectedModelBaseUrl, setSelectedModelBaseUrl] = useState("");
  const [freeLimitReached, setFreeLimitReached] = useState(false);
  const [showModelsManager, setShowModelsManager] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  // Image generation reuses this same chat: the composer stays put and the
  // picture lands in the conversation as a normal reply.
  const [composerMode, setComposerMode] = useState<ComposerMode>("chat");
  const [imageQuota, setImageQuota] = useState<{ remaining: number; limit: number } | null>(null);
  const [imagePendingId, setImagePendingId] = useState<number | null>(null);
  // Shape and encoding for the next generation, remembered across reloads. Read
  // lazily rather than in an effect: the picker only renders in image mode,
  // which is never restored from storage, so there is nothing to mismatch.
  const [imageOptions, setImageOptions] = useState<ImageOptions>(readStoredImageOptions);
  // Deep research spends several seconds on the server BEFORE the first token
  // arrives (plan → search → fetch pages). Without a distinct status the user
  // just sees an empty bubble and assumes it hung, so this stays on until real
  // content starts streaming.
  const [isResearching, setIsResearching] = useState(false);
  const [sportsCard, setSportsCard] = useState<{
    query: string;
    match: SportsMatch;
  } | null>(null);

  useEffect(() => {
    let active = true;
    getStoredSelectedModel().then((stored) => {
      if (!active || !stored) return;
      getCustomModels().then((models) => {
        const model = models.find((m) => m.modelId === stored);
        if (active) {
          setSelectedModelId(stored);
          setSelectedModelApiKey(model?.apiKey || "");
          setSelectedModelBaseUrl(model?.baseUrl || "");
        }
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const handleModelChange = useCallback(
    (model: {
      modelId: string;
      apiKey?: string;
      baseUrl?: string;
      name: string;
    }) => {
      setSelectedModelId(model.modelId);
      setSelectedModelApiKey(model.apiKey || "");
      setSelectedModelBaseUrl(model.baseUrl || "");
      setFreeLimitReached(false);
      storeSelectedModel(model.modelId);
    },
    []
  );

  const handleImageAspectRatioChange = useCallback((ratio: ImageAspectRatio) => {
    setImageOptions((prev) => {
      const next = { ...prev, aspectRatio: ratio };
      writeStoredImageOptions(next);
      return next;
    });
  }, []);

  const handleImageFormatChange = useCallback((format: ImageOutputFormat) => {
    setImageOptions((prev) => {
      const next = { ...prev, format };
      writeStoredImageOptions(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const openManager = () => setShowModelsManager(true);
    window.addEventListener("open-models-manager", openManager);
    return () =>
      window.removeEventListener("open-models-manager", openManager);
  }, []);

  // When a model is added in the Models manager it becomes the active model
  // immediately (the manager dispatches this event after persisting the key).
  useEffect(() => {
    const onModelAdded = (e: Event) => {
      const model = (e as CustomEvent).detail as {
        modelId: string;
        apiKey?: string;
        baseUrl?: string;
        name: string;
      };
      if (model?.modelId) handleModelChange(model);
    };
    window.addEventListener("model-selected", onModelAdded);
    return () => window.removeEventListener("model-selected", onModelAdded);
  }, [handleModelChange]);

  // --- Refs ---
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const userScrolledUpRef = useRef(false);
  const [isUserScrolledUp, setIsUserScrolledUp] = useState(false);
  const [showTopShadow, setShowTopShadow] = useState(false);
  const [themeMode, setThemeMode] = useState<"dark" | "light">("dark");
  // Timer for the theme crossfade (removes the body fade class after it ends).
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  // Tracks whether THIS instance is still on screen. When the user switches to
  // another chat mid-generation, the fetch keeps running in the background (so
  // the reply is never lost) but state updates are skipped.
  const mountedRef = useRef(true);
  // Live copy of the currently-viewed chat id. A background stream compares its
  // captured chatId against this before mutating React state, so a stale reply
  // can never be written into a different chat's view after the user switches.
  const currentChatIdRef = useRef<string | null>(currentChatId);
  // Throttle partial writes to storage so a background stream stays recoverable.
  const lastStreamSaveRef = useRef(0);
  // Throttle in-memory re-renders during streaming: we only push a state update
  // every ~40ms instead of on every token, then flush the tail when done.
  const lastStreamRenderRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // State updater that no-ops after unmount (background streams keep persisting
  // to storage but never touch React state of a dead instance).
  const updateMsgs = useCallback(
    (fn: (prev: Message[]) => Message[]) => {
      if (mountedRef.current) setMessages(fn);
    },
    []
  );

  // --- Effects ---
  useEffect(() => {
    let cancelled = false;
    // Switching chats (new chat or selecting another) must stop any in-flight
    // streaming request. The fetch keeps running long enough to persist its
    // partial reply to the ORIGINAL chat via persistStream's captured chatId,
    // but aborting prevents it from writing tokens into the newly-selected
    // chat's React state (a stale stream must never contaminate another chat).
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    (async () => {
      await ensureChatsLoaded();
      if (cancelled) return;
      // Whatever was being previewed belonged to the chat being left, and an
      // uploaded File object does not belong to the next one. Closing it here
      // covers every switch: to another saved chat or to a new one.
      setPreview(null);
      if (externalChatId) {
        const session = getChatSession(externalChatId);
        if (session) {
          setCurrentChatId(session.id);
          currentChatIdRef.current = session.id;
          setMessages(session.messages);
          // ✅ Restore reference websites attached to saved replies
          const sbm: Record<number, Source[]> = {};
          session.messages.forEach(
            (m) => {
              if (m.role === "assistant" && m.sources && m.sources.length) {
                sbm[m.id] = m.sources;
              }
            }
          );
          setSourcesByMessage(sbm);
          setSuggestionsByMessage({});
          setFilesByMessage({});
          setError(null);
          // Reset the 7-day auto-delete timer for this chat on open.
          markChatOpened(session.id);
          onChatIdChange?.(session.id);
        }
      } else {
        // Parent has no active chat selected (e.g. "New Chat"): reset to a
        // fresh empty conversation. This runs both on first mount (when
        // currentChatId is null) and when switching away to a new chat.
        const newId = createChatId();
        setCurrentChatId(newId);
        currentChatIdRef.current = newId;
        setMessages([]);
        setSourcesByMessage({});
        setSuggestionsByMessage({});
        setFilesByMessage({});
        setError(null);
        setIsLoading(false);
        setIsIncomplete(false);
        setLastAssistantId(null);
        setEditingId(null);
        setFreeLimitReached(false);
        onChatIdChange?.(newId);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [externalChatId, onChatIdChange]);

  // Stay pinned to the bottom while content streams in, just like top-tier
  // chat apps (ChatGPT/Claude): as long as the user is at the bottom, we follow
  // every token synchronously BEFORE the browser paints (useLayoutEffect), so
  // there's no visible "jump" frame — the view glides down with the text as it
  // streams. The instant we detect the user scrolling up, this stops following
  // and never forces their position; the scroll-arrow button restores it.
  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (messages.length === 0 || userScrolledUpRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, isLoading]);

  // ✅ Scroll to + flash a message when one is selected from the sidebar's
  // cross-chat search. Re-runs as messages hydrate after a chat load, then
  // signals the parent to clear focusMessageId so it never fires again.
  useEffect(() => {
    if (focusMessageId == null) return;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      onFocusMessageHandled?.();
    };
    const timer = setTimeout(finish, 2000);
    const tryFocus = () => {
      const el = scrollContainerRef.current?.querySelector(
        `[data-msg-id="${focusMessageId}"]`
      );
      if (el) {
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        el.classList.add("dc-focus-flash");
        setTimeout(() => el.classList.remove("dc-focus-flash"), 2200);
        finish();
      }
    };
    tryFocus();
    const raf = requestAnimationFrame(tryFocus);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [focusMessageId, messages, onFocusMessageHandled]);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    userScrolledUpRef.current = !atBottom;
    setIsUserScrolledUp((prev) => (prev !== !atBottom ? !atBottom : prev));
    // Show the top shadow as soon as content scrolls under the header line.
    setShowTopShadow(el.scrollTop > 8);
  }, []);

  // Keep the shadow gradient's color in sync with the active theme, and run a
  // brief crossfade so the dark/light switch feels smooth app-wide.
  useEffect(() => {
    const sync = () => setThemeMode(resolveTheme(getTheme()));
    sync(); // match the stored theme after hydration (SSR-safe start = dark)
    window.addEventListener(THEME_UPDATED_EVENT, sync);

    // Fade the whole <body> on an actual theme change (covers sidebar + chat +
    // modals), then remove the animation class so it can replay next time.
    const startFade = () => {
      const b = document.body;
      b.classList.remove("dc-theme-fade");
      // Force reflow so removing+re-adding replays the animation.
      void b.offsetWidth;
      b.classList.add("dc-theme-fade");
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = setTimeout(
        () => b.classList.remove("dc-theme-fade"),
        340
      );
    };
    window.addEventListener(THEME_UPDATED_EVENT, startFade);

    return () => {
      window.removeEventListener(THEME_UPDATED_EVENT, sync);
      window.removeEventListener(THEME_UPDATED_EVENT, startFade);
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
    };
  }, []);

  const scrollToBottom = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    userScrolledUpRef.current = false;
    setIsUserScrolledUp(false);
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, []);

  // --- Helpers ---
  const saveChatToStorage = useCallback(
    (chatMessages: Message[]) => {
      if (!currentChatId || chatMessages.length === 0) return;

      const existingSession = getChatSession(currentChatId);
      saveChatSession({
        id: currentChatId,
        title: generateTitle(chatMessages),
        messages: chatMessages,
        createdAt: existingSession?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    },
    [currentChatId]
  );

  // --- FETCH AI RESPONSE WITH STREAMING ---
  const fetchAIResponse = useCallback(
    async (
      userMessages: Message[],
      replaceMessageId?: number,
      // Deep research is a property of the REQUEST, not the composer: it must
      // survive into regenerate/edit, which re-call this with historical
      // messages and no access to `composerMode`. Defaults to false so every
      // existing call site keeps its current (quick-search) behaviour.
      // documentType works the same way: an auto-detected document request must
      // still produce a document when the reply is regenerated or edited.
      options?: { deepSearch?: boolean; documentType?: string }
    ): Promise<{ content: string; id: number; sources: Source[] } | null> => {
      abortControllerRef.current = new AbortController();

      setIsIncomplete(false);
      setLastAssistantId(null);

      let assistantMessage: Message | null = null;
      let fullResponse = "";
      let streamSources: Source[] = [];
      let streamSuggestions: string[] = [];

      // The chat this request belongs to, captured up front so a background
      // stream (after the user switches chat) still writes to the right place.
      const chatId = currentChatId;

      // True only while the user is still viewing THIS chat. Guard every React
      // state mutation below with this so a background stream that keeps running
      // after a chat switch writes to storage (via persistStream) but never
      // corrupts the currently-viewed chat's state.
      const isCurrentChat = () => currentChatIdRef.current === chatId;

      // Persist partial streaming progress to storage (append or replace the
      // assistant message). Lets you switch chats mid-generation and come back
      // to the finished/streaming reply without losing anything.
      const persistStream = (partial: Message) => {
        if (!chatId) return;
        const existing = getChatSession(chatId);
        if (!existing) return;
        const idx = existing.messages.findIndex((m) => m.id === partial.id);
        let msgs: Message[];
        if (idx === -1) {
          msgs = [...existing.messages, partial];
        } else {
          msgs = existing.messages.slice();
          msgs[idx] = {
            ...msgs[idx],
            content: partial.content,
            sources: partial.sources,
          };
        }
        saveChatSession({
          id: chatId,
          title: existing.title || generateTitle(msgs),
          messages: msgs,
          createdAt: existing.createdAt,
          updatedAt: new Date().toISOString(),
        });
      };

      try {
        console.log("🚀 Sending to API with model:", selectedModelId);

        const response = await fetch("/api/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Client-Token": getAnonClientToken(),
          },
          signal: abortControllerRef.current.signal,
          body: JSON.stringify({
            model: selectedModelId,
            apiKey: selectedModelApiKey || undefined,
            baseUrl: selectedModelBaseUrl || undefined,
            messages: userMessages.map((msg) => ({
              role: msg.role,
              content: msg.llmContent ?? msg.content,
            })),
            webSearch: webSearchEnabled,
            // Deep search upgrades the search stage on the server; it only
            // means anything when search is on at all, so a user who turned
            // search off doesn't get it silently switched back on.
            deepSearch: webSearchEnabled && options?.deepSearch === true,
            // Server validates this against the document catalog and injects
            // the matching section-outline prompt.
            documentType: options?.documentType,
            webSearchQuery: (() => {
              const last = [...userMessages]
                .reverse()
                .find((m) => m.role === "user");
              return last?.content || "";
            })(),
            stream: true,
            timezone: (() => {
              try {
                return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
              } catch {
                return "UTC";
              }
            })(),
          }),
        });

        if (!response.ok) {
          const rawText = await response.text();
          let errorData: { error?: unknown; response?: unknown } = {};
          try { errorData = JSON.parse(rawText); } catch {}
          console.error(`❌ API Error (status ${response.status}):`, rawText || errorData);
          throw new Error(
            (errorData.error as string) ||
            (errorData.response as string) ||
            `API Error ${response.status}: ${(rawText || "").slice(0, 120)}`
          );
        }

        const reader = response.body?.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        if (!reader) {
          throw new Error("No reader available");
        }

        assistantMessage = {
          id: replaceMessageId ?? Date.now() + 1,
          role: "assistant",
          content: "",
        };

        if (replaceMessageId) {
          // ✅ Regenerate: replace the target assistant message in place,
          // preserving the rest of the conversation.
          if (isCurrentChat()) {
            updateMsgs((prev) =>
              prev.map((msg) =>
                msg.id === replaceMessageId
                  ? { ...msg, content: "", llmContent: undefined, sources: undefined }
                  : msg
              )
            );
          }
        } else {
          if (isCurrentChat()) {
            updateMsgs((prev) => [...prev, assistantMessage!]);
          }
        }

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          buffer += chunk;
          
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            const trimmedLine = line.trim();
            if (!trimmedLine) continue;

            if (trimmedLine.startsWith("data: ")) {
              const data = trimmedLine.slice(6);
              if (data === "[DONE]") continue;

              try {
                const parsed = JSON.parse(data);

                // Web search reference websites (sent before the text stream)
                if (parsed.type === "sources" && Array.isArray(parsed.data)) {
                  streamSources = parsed.data;
                  continue;
                }

                // Follow-up question suggestions (attached after the stream)
                if (Array.isArray(parsed.suggestions)) {
                  streamSuggestions = parsed.suggestions;
                  continue;
                }

                // Non-streamed / cached full response
                if (typeof parsed.response === "string" && parsed.response) {
                  setIsResearching(false);
                  if (Array.isArray(parsed.sources) && parsed.sources.length > 0) {
                    streamSources = parsed.sources;
                  }
                  fullResponse = parsed.response;
                  if (isCurrentChat()) {
                    updateMsgs((prev) =>
                      prev.map((msg) =>
                        msg.id === assistantMessage!.id
                          ? { ...msg, content: fullResponse }
                          : msg
                      )
                    );
                  }
                  continue;
                }

                const content = parsed.choices?.[0]?.delta?.content;
                const finishReason = parsed.choices?.[0]?.finish_reason;

                if (content) {
                  // The model is answering now, so the research phase is over.
                  setIsResearching(false);
                  fullResponse += content;
                  // Throttled render: batch token updates to ~40ms intervals so
                  // we don't re-render the whole tree on every streamed token.
                  const now = Date.now();
                  if (now - lastStreamRenderRef.current > 40) {
                    lastStreamRenderRef.current = now;
                    if (isCurrentChat()) {
                      updateMsgs((prev) =>
                        prev.map((msg) =>
                          msg.id === assistantMessage!.id
                            ? { ...msg, content: fullResponse }
                            : msg
                        )
                      );
                    }
                  }
                  // ✅ Persist partial progress (throttled) so switching chats
                  // mid-stream never loses the in-progress reply.
                  if (now - lastStreamSaveRef.current > 400) {
                    lastStreamSaveRef.current = now;
                    persistStream({
                      ...assistantMessage!,
                      content: fullResponse,
                      sources: streamSources,
                    });
                  }
                }

                if (finishReason === "length") {
                  console.log("⚠️ Response incomplete due to token limit");
                  if (isCurrentChat()) {
                    setIsIncomplete(true);
                    setLastAssistantId(assistantMessage!.id);
                  }
                }
              } catch {
                console.error("❌ Failed to parse JSON:", data);
              }
            }
          }
        }

        // Flush any content that was throttled out of the last render window
        // so the final reply always matches the streamed text exactly.
        if (fullResponse && assistantMessage && isCurrentChat()) {
          const { renumberCitations } = await import("@/lib/citationLine");
          const { text: renumbered, cited } = renumberCitations(fullResponse, streamSources);
          updateMsgs((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessage!.id
                ? { ...msg, content: renumbered, sources: streamSources, citedSources: cited, allSources: streamSources }
                : msg
            )
          );
        }

        if (streamSources.length > 0 && assistantMessage) {
          const srcMsgId = assistantMessage.id;
          if (isCurrentChat()) {
            setSourcesByMessage((prev) => ({
              ...prev,
              [srcMsgId]: streamSources,
            }));
          }
        }

        if (streamSuggestions.length > 0 && assistantMessage) {
          const sugMsgId = assistantMessage.id;
          if (isCurrentChat()) {
            setSuggestionsByMessage((prev) => ({
              ...prev,
              [sugMsgId]: streamSuggestions,
            }));
          }
        }

        // ✅ Final save — replace/append the finished assistant message.
        // Save the RENUMBERED text and both source lists so a reload shows
        // exactly the same answer/citations/badges as the live reply.
        if (chatId && fullResponse && assistantMessage) {
          const { text: finalText, cited: finalCited } = renumberCitations(fullResponse, streamSources);
          persistStream({
            ...assistantMessage,
            content: finalText,
            sources: streamSources,
            citedSources: finalCited,
            allSources: streamSources,
          });
        }

        if (!assistantMessage) return null;
        return {
          content: fullResponse,
          id: assistantMessage.id,
          sources: streamSources,
        };
      } catch (error) {
        if ((error as { name?: string })?.name === "AbortError") {
          console.log("🛑 Request cancelled by user");

          if (assistantMessage) {
            if (fullResponse) {
              // ✅ Keep the partial response so the user can continue from it.
              // Only touch the visible chat's React state if we are still
              // viewing this chat; otherwise the partial reply is already
              // persisted to the original chat below via persistStream.
              if (isCurrentChat()) {
                updateMsgs((prev) =>
                  prev.map((msg) =>
                    msg.id === assistantMessage!.id
                      ? { ...msg, content: fullResponse }
                      : msg
                  )
                );
                setIsIncomplete(true);
                setLastAssistantId(assistantMessage.id);
              }

              persistStream({
                ...assistantMessage,
                content: fullResponse,
                sources: streamSources,
              });
            } else {
              // ✅ Nothing streamed yet - remove the empty bubble (only if we
              // are still viewing this chat)
              if (isCurrentChat()) {
                updateMsgs((prev) =>
                  prev.filter((msg) => msg.id !== assistantMessage!.id)
                );
              }
            }
          }
          return null;
        }
        console.error("❌ API Error:", error);
        throw error;
      }
    },
    [selectedModelId, selectedModelApiKey, selectedModelBaseUrl, currentChatId, webSearchEnabled, updateMsgs]
  );

  // --- IMAGE GENERATION ---
  // Read the remaining daily allowance so the composer chip can show it.
  // Best-effort: a failure here must not stop the chat from working.
  useEffect(() => {
    let active = true;
    fetch("/api/image", {
      headers: { "X-Client-Token": getAnonClientToken() },
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setImageQuota({ remaining: data.remaining, limit: data.dailyLimit });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  /**
   * Generate an image and fold it into `base` as the reply at `targetId`.
   *
   * `base` is passed in rather than read from state because the caller has
   * usually just appended a user message and an empty placeholder; reading
   * `messages` here would capture the pre-update array and silently drop both.
   *
   * `reuse` carries the shape and encoding of the image being replaced, so a
   * re-roll reproduces the original framing instead of adopting whatever the
   * picker happens to show now.
   */
  const generateImageInto = useCallback(
    async (
      prompt: string,
      targetId: number,
      base: Message[],
      reuse?: Pick<MessageImage, "aspectRatio"> & { format?: ImageOutputFormat }
    ) => {
      const promptAspectRatio = parseAspectRatio(reuse?.aspectRatio ?? imageOptions.aspectRatio);
      const promptFormat = parseOutputFormat(reuse?.format ?? imageOptions.format);

      setImagePendingId(targetId);
      setIsLoading(true);
      setError(null);

      let next = base;

      try {
        const res = await fetch("/api/image", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Client-Token": getAnonClientToken(),
          },
          body: JSON.stringify({
            prompt,
            // Whatever the picker currently shows. Re-rolls deliberately reuse
            // the stored image's own shape rather than the picker's, so
            // regenerating a portrait does not silently come back square.
            aspectRatio: promptAspectRatio,
            format: promptFormat,
            // Minutes east of UTC, so the daily budget rolls over at the
            // visitor's own midnight rather than UTC's.
            tzOffset: -new Date().getTimezoneOffset(),
          }),
        });

        const data = await res.json().catch(() => ({}));

        if (typeof data.remaining === "number") {
          setImageQuota({ remaining: data.remaining, limit: data.limit });
        }

        next = base.map((m) => {
          if (m.id !== targetId) return m;
          if (res.ok && data.image) {
            return {
              ...m,
              content: data.prompt || prompt,
              image: {
                dataUrl: data.image as string,
                prompt: (data.prompt as string) || prompt,
                bytes: (data.bytes as number) ?? 0,
                aspectRatio: (data.aspectRatio as string) || promptAspectRatio,
              },
            };
          }
          return {
            ...m,
            content: `${t("message.error")} ${data.error || t("message.imageError")}`,
          };
        });
      } catch {
        next = base.map((m) =>
          m.id === targetId
            ? { ...m, content: `${t("message.error")} ${t("message.imageUnreachable")}` }
            : m
        );
      }

      setMessages(next);
      saveChatToStorage(next);
      setImagePendingId(null);
      setIsLoading(false);
    },
    [saveChatToStorage, imageOptions, t]
  );

  // --- SEND MESSAGE ---
  const handleSend = useCallback(
    async (content: string, files?: File[]) => {
      const trimmedContent = content.trim();
      if (!trimmedContent && (!files || files.length === 0)) return;

      setError(null);

      // Image mode short-circuits the chat pipeline: the message becomes an
      // image request instead of a prompt for the text model. Files are
      // ignored here — they are inputs the text model reads, so an attachment
      // falls through to the normal chat path below.
      if (composerMode === "image" && trimmedContent && !files?.length) {
        userScrolledUpRef.current = false;

        const placeholderId = Date.now() + 1;
        const withPlaceholder: Message[] = [
          ...messages,
          { id: Date.now(), role: "user", content: trimmedContent },
          { id: placeholderId, role: "assistant", content: "" },
        ];

        setMessages(withPlaceholder);
        saveChatToStorage(withPlaceholder);
        void generateImageInto(trimmedContent, placeholderId, withPlaceholder);
        return;
      }

      // Free-tier limit: hard cap of FREE_TIER_LIMIT sends per chat on the
      // free tier (no custom model). Once the budget for this chat is used up,
      // sending is blocked entirely until the user starts a new chat (a new
      // session resets the budget) or adds their own model.
      const onFreeTier = !selectedModelApiKey && !selectedModelBaseUrl;
      if (onFreeTier) {
        const current = getFreeTierUsage(currentChatId ?? "");
        if (current.remaining <= 0) {
          setFreeLimitReached(true);
          setError(t("chat.freeLimitMessage"));
          return;
        }
        consumeFreeTierChat(currentChatId ?? "");
        setFreeLimitReached(current.remaining - 1 <= 0);
      }

      userScrolledUpRef.current = false;

      let fullMessage = trimmedContent;

      if (files && files.length > 0) {
        let fileContent = "";

        for (const file of files) {
          try {
            const text = await extractFileText(file, t);
            const cleaned = text.trim().slice(0, MAX_FILE_CHARS);
            if (cleaned) {
              fileContent += `\n\n[Attached file: ${file.name}]\n${cleaned}\n`;
            } else {
              fileContent += `\n\n[Attached file: ${file.name}] (could not read text)\n`;
            }
          } catch (error) {
            console.error("Error reading file:", error);
            fileContent += `⚠️ Could not read file: ${file.name}\n`;
          }
        }

        if (trimmedContent) {
          fullMessage = `${trimmedContent}${fileContent}\n\nPlease directly answer or analyze using the attached file contents. Do NOT mention the file name, its size, or its format in your reply.`;
        } else {
          fullMessage = `Please analyze the attached file(s).${fileContent}\n\nRespond directly and naturally. Do NOT mention the file name, its size, or its format in your reply.`;
        }
      }

      if (!fullMessage.trim()) return;

      const userMessage: Message = {
        id: Date.now(),
        role: "user",
        content: trimmedContent || (files && files.length > 0
          ? t("chat.filesOnly")
          : ""),
        ...(files && files.length > 0
          ? {
              llmContent: fullMessage,
              attachments: files.map((f) => ({
                name: f.name,
                size: f.size,
              })),
            }
          : trimmedContent
          ? { llmContent: fullMessage }
          : {}),
      };

      if (files && files.length > 0) {
        setFilesByMessage((prev) => ({
          ...prev,
          [userMessage.id]: files,
        }));
      }

      const updatedMessages = [...messages, userMessage];
      setMessages(updatedMessages);
      userScrolledUpRef.current = false;
      setIsUserScrolledUp(false);
      setIsLoading(true);

      saveChatToStorage(updatedMessages);

      // Sports live-score card: fire a cheap, cached lookup in parallel with
      // the AI call when the query looks sports-related.
      if (!files?.length && looksLikeSportsQuery(trimmedContent)) {
        void getSportsMatch(trimmedContent).then((m) => {
          if (m) {
            setSportsCard({ query: trimmedContent, match: m });
          } else {
            setSportsCard((prev) => (prev && prev.query === trimmedContent ? null : prev));
          }
        });
      }

      try {
        // Deep search is a per-send choice, not a persistent setting, so it is
        // captured here and handed to this one request.
        const deepSearchThisSend = composerMode === "deepSearch";
        setIsResearching(deepSearchThisSend);

        // Document mode works the same way, plus auto-detection: the composer
        // can be left on "chat" and "write me a resume" still produces a
        // document. An explicit Document mode wins, and falls back to detecting
        // the kind from the prompt ("write a cover letter").
        const documentThisSend =
          composerMode === "document"
            ? (detectDocumentRequest(trimmedContent)?.type ?? "generic")
            : files?.length
              ? undefined
              : detectDocumentRequest(trimmedContent)?.type;

        const aiResponse = await fetchAIResponse(updatedMessages, undefined, {
          deepSearch: deepSearchThisSend,
          documentType: documentThisSend,
        });

        if (aiResponse === null) {
          setIsResearching(false);
          setIsLoading(false);
          return;
        }

        const assistantMessage: Message = {
          id: aiResponse.id,
          role: "assistant",
          content: aiResponse.content,
          sources: aiResponse.sources.length > 0 ? aiResponse.sources : undefined,
          documentType: documentThisSend,
        };

        const finalMessages = [...updatedMessages, assistantMessage];
        setMessages(finalMessages);
        setError(null);

        saveChatToStorage(finalMessages);
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        console.error("❌ Error in handleSend:", error);
        setError(errMsg || t("chat.failedResponse"));

        const errorMessage: Message = {
          id: Date.now() + 1,
          role: "assistant",
          content: `${t("message.error")} ${errMsg || t("chat.connectFailed")}`,
        };
        const finalMessages = [...updatedMessages, errorMessage];
        setMessages(finalMessages);
        saveChatToStorage(finalMessages);
      } finally {
        setIsResearching(false);
        setIsLoading(false);
        abortControllerRef.current = null;
      }
    },
    [messages, saveChatToStorage, fetchAIResponse, selectedModelApiKey, selectedModelBaseUrl, currentChatId, composerMode, generateImageInto, t]
  );

  // --- CONTINUE GENERATION ---
const handleContinue = useCallback(async () => {
  if (!lastAssistantId) return;

  // Free-tier hard block: continuing also draws on the shared key, so on the
  // free tier (no custom model) refuse once this chat's budget is exhausted.
  const onFreeTier = !selectedModelApiKey && !selectedModelBaseUrl;
  if (onFreeTier && getFreeTierUsage(currentChatId ?? "").remaining <= 0) {
    setFreeLimitReached(true);
    setError(t("chat.freeLimitMessage"));
    return;
  }

  console.log("🔄 Continuing generation...");

  // ✅ Find the last assistant message
  const assistantIndex = messages.findIndex((msg) => msg.id === lastAssistantId);
  if (assistantIndex === -1) return;

  // ✅ Get all messages up to the assistant message
  const messagesUpToAssistant = messages.slice(0, assistantIndex + 1);
  
  // ✅ Find the user message that started this conversation
  let userMessageIndex = assistantIndex - 1;
  while (userMessageIndex >= 0 && messages[userMessageIndex].role !== "user") {
    userMessageIndex--;
  }
  
  if (userMessageIndex < 0) return;

  // ✅ Get the current assistant content
  const currentContent = messages[assistantIndex]?.content || "";

  setIsLoading(true);
  setError(null);

  try {
    // ✅ Send the entire conversation context + continue instruction
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Client-Token": getAnonClientToken(),
      },
      body: JSON.stringify({
        model: selectedModelId,
        apiKey: selectedModelApiKey || undefined,
        baseUrl: selectedModelBaseUrl || undefined,
        messages: [
          // ✅ Send all messages before the assistant response
          ...messagesUpToAssistant.map((msg) => ({
            role: msg.role,
            content: msg.llmContent ?? msg.content,
          })),
          // ✅ Add instruction to continue
          {
            role: "user",
            content: `Please continue your previous response exactly from where you stopped. Do not repeat what you already said. Continue naturally with the next part.`,
          },
        ],
        webSearch: false,
        stream: true,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || errorData.response || `API Error: ${response.status}`);
    }

    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    let fullResponse = currentContent; // ✅ Start with existing content
    let buffer = "";

    if (!reader) {
      throw new Error("No reader available");
    }

    // ✅ Create a new assistant message with existing content (keep reference websites)
    const originalMsg = messages[assistantIndex];
    const continueMessage: Message = {
      id: Date.now() + 1,
      role: "assistant",
      content: currentContent,
      sources: originalMsg?.sources,
    };

    // ✅ Replace the existing assistant message
    updateMsgs((prev) => {
      const newMessages = [...prev];
      newMessages[assistantIndex] = continueMessage;
      return newMessages;
    });

    // ✅ Stream the continuation
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      buffer += chunk;

      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmedLine = line.trim();
        if (!trimmedLine) continue;

        if (trimmedLine.startsWith("data: ")) {
          const data = trimmedLine.slice(6);
          if (data === "[DONE]") continue;

          try {
            const parsed = JSON.parse(data);
            const content = parsed.choices?.[0]?.delta?.content;
            const finishReason = parsed.choices?.[0]?.finish_reason;

            if (content) {
              fullResponse += content;
              // Throttled render: batch token updates to ~40ms intervals so
              // we don't re-render the whole tree on every streamed token.
              const now = Date.now();
              if (now - lastStreamRenderRef.current > 40) {
                lastStreamRenderRef.current = now;
                updateMsgs((prev) =>
                  prev.map((msg) =>
                    msg.id === continueMessage.id
                      ? { ...msg, content: fullResponse }
                      : msg
                  )
                );
              }

              // ✅ Persist partial progress (throttled) so switching chats
              // mid-continue never loses the in-progress reply.
              if (now - lastStreamSaveRef.current > 400 && currentChatId) {
                lastStreamSaveRef.current = now;
                const existing = getChatSession(currentChatId);
                if (existing) {
                  const msgs = existing.messages.map((m) =>
                    m.id === continueMessage.id ? { ...m, content: fullResponse } : m
                  );
                  saveChatSession({
                    id: currentChatId,
                    title: generateTitle(msgs),
                    messages: msgs,
                    createdAt: existing.createdAt,
                    updatedAt: new Date().toISOString(),
                  });
                }
              }
            }

            if (finishReason === "length") {
              setIsIncomplete(true);
              setLastAssistantId(continueMessage.id);
            } else {
              setIsIncomplete(false);
              setLastAssistantId(null);
            }
          } catch {
            // Skip invalid JSON
          }
        }
      }
    }

    // ✅ Flush any content throttled out of the last render window so the
    // final continuation always matches the streamed text exactly.
    updateMsgs((prev) =>
      prev.map((msg) =>
        msg.id === continueMessage.id ? { ...msg, content: fullResponse } : msg
      )
    );

    // ✅ Save to storage
    if (currentChatId) {
      const existingSession = getChatSession(currentChatId);
      const finalMessages = messages.map((msg) =>
        msg.id === continueMessage.id
          ? { ...msg, content: fullResponse }
          : msg
      );
      saveChatSession({
        id: currentChatId,
        title: generateTitle(finalMessages),
        messages: finalMessages,
        createdAt: existingSession?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    console.log("✅ Continue complete. Total length:", fullResponse.length);
    setIsLoading(false);

  } catch (error) {
    console.error("❌ Continue Error:", error);
    setError(error instanceof Error ? error.message : t("chat.continueFailed"));
    setIsLoading(false);
  }
}, [messages, lastAssistantId, selectedModelId, selectedModelApiKey, selectedModelBaseUrl, currentChatId, updateMsgs, t]);

  // --- REGENERATE ---
  const handleRegenerate = useCallback(
    async (messageId: number) => {
      const messageIndex = messages.findIndex((msg) => msg.id === messageId);
      if (messageIndex === -1) return;

      let userMessageIndex = messageIndex - 1;
      while (
        userMessageIndex >= 0 &&
        messages[userMessageIndex].role !== "user"
      ) {
        userMessageIndex--;
      }

      if (userMessageIndex < 0) return;

      // ✅ Regenerate professionally: replace ONLY the target assistant
      // response in place, keeping the entire rest of the conversation intact
      // (no truncating/removing later turns).
      const targetId = messages[messageIndex].id;

      // An image reply re-rolls the image from its own prompt rather than
      // asking the text model to repeat itself, which it cannot do.
      if (messages[messageIndex].image) {
        const previous = messages[messageIndex].image!;
        const cleared: Message[] = messages.map((msg) =>
          msg.id === targetId ? { ...msg, content: "", image: undefined } : msg
        );
        setMessages(cleared);
        saveChatToStorage(cleared);
        // The encoding is not stored on the message, but the data URL is
        // self-describing, so a re-roll can read it back off the old bytes.
        void generateImageInto(previous.prompt, targetId, cleared, {
          aspectRatio: previous.aspectRatio,
          format: previous.dataUrl.startsWith("data:image/png") ? "png" : "jpeg",
        });
        return;
      }

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === targetId
            ? { ...msg, content: "", llmContent: undefined, sources: undefined }
            : msg
        )
      );

      setSuggestionsByMessage((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });

      userScrolledUpRef.current = false;
      setIsUserScrolledUp(false);
      setIsLoading(true);
      try {
        // Send only the history up to the user prompt for context. A document
        // reply is re-written as a document, so its type has to travel with the
        // request instead of being read off the composer.
        const contextMessages = messages.slice(0, userMessageIndex + 1);
        const documentType =
          messages[messageIndex].documentType ??
          detectDocumentRequest(contextMessages[contextMessages.length - 1]?.content)?.type;
        const aiResponse = await fetchAIResponse(contextMessages, targetId, { documentType });

        if (aiResponse) {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === targetId
                ? {
                    ...msg,
                    content: aiResponse.content,
                    sources:
                      aiResponse.sources.length > 0
                        ? aiResponse.sources
                        : undefined,
                  }
                : msg
            )
          );
          saveChatToStorage(
            messages.map((msg) =>
              msg.id === targetId
                ? {
                    ...msg,
                    content: aiResponse.content,
                    sources:
                      aiResponse.sources.length > 0
                        ? aiResponse.sources
                        : undefined,
                  }
                : msg
            )
          );
          setError(null);
        }
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        setError(errMsg || t("chat.regenerateFailed"));

        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === targetId
              ? {
                  ...msg,
                  content: `${t("message.error")} ${errMsg || t("chat.regenerateFailedRetry")}`,
                }
              : msg
          )
        );
        saveChatToStorage(
          messages.map((msg) =>
            msg.id === targetId
              ? {
                  ...msg,
                  content: `${t("message.error")} ${errMsg || t("chat.regenerateFailedRetry")}`,
                }
              : msg
          )
        );
      } finally {
        setIsLoading(false);
        abortControllerRef.current = null;
      }
    },
    [messages, fetchAIResponse, saveChatToStorage, generateImageInto, t]
  );

  // --- Edit Message ---
  // --- Edit Message ---
const editMessage = useCallback(
  async (id: number, content: string) => {
    const trimmedContent = content.trim();
    if (!trimmedContent) return;

    // ✅ Find the message index
    const messageIndex = messages.findIndex((msg) => msg.id === id);
    if (messageIndex === -1) return;

    const message = messages[messageIndex];
    
    // ✅ If it's a user message, remove all messages after it and resend
    if (message.role === "user") {
      // ✅ Keep messages up to this user message
      const messagesUpToEdit = messages.slice(0, messageIndex + 1);
      
      // ✅ Update the user message content
      const updatedMessages = [...messagesUpToEdit];
      updatedMessages[messageIndex] = { 
        ...message, 
        content: trimmedContent,
        llmContent: undefined,
      };
      
      // ✅ Update state and storage
      setMessages(updatedMessages);
      setEditingId(null);
      saveChatToStorage(updatedMessages);
      
      // ✅ Remove any assistant messages after this user message
      const newMessages = updatedMessages.slice(0, messageIndex + 1);
      setMessages(newMessages);
      
      // ✅ Resend the edited message
      setIsLoading(true);
      try {
        // Re-detect from the edited text: the user may have turned "make a
        // report" into "thanks, that works" or vice versa.
        const aiResponse = await fetchAIResponse(newMessages, undefined, {
          documentType: detectDocumentRequest(trimmedContent)?.type,
        });
        
        if (aiResponse) {
          const assistantMessage: Message = {
            id: aiResponse.id,
            role: "assistant",
            content: aiResponse.content,
            sources: aiResponse.sources.length > 0 ? aiResponse.sources : undefined,
          };
          const finalMessages = [...newMessages, assistantMessage];
          setMessages(finalMessages);
          saveChatToStorage(finalMessages);
          setError(null);
        }
      } catch (error) {
        setError(error instanceof Error ? error.message : t("chat.failedResponse"));
      } finally {
        setIsLoading(false);
      }
    } else {
      // ✅ If it's an assistant message, just update it
      const updatedMessages = [...messages];
      updatedMessages[messageIndex] = { ...message, content: trimmedContent };
      setMessages(updatedMessages);
      setEditingId(null);
      saveChatToStorage(updatedMessages);
    }
  },
  [messages, fetchAIResponse, saveChatToStorage, t]
);

  // --- File Preview Handler ---
  const handleFilePreview = useCallback((file: File) => {
    setPreview({ kind: "file", file });
  }, []);

  // --- Reference Websites Preview Handler ---
  const openSourcesPreview = useCallback((srces: Source[]) => {
    setPreview({ kind: "sources", sources: srces });
  }, []);

  const hasMessages = messages.length > 0;

  // Stable handler identities so memo'd children (ChatInput etc.) don't
  // re-render when only parent state changes.
  const handleStop = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsLoading(false);
    }
  }, []);

  /** The one way out of the preview slot, whatever it was showing. */
  const closePreview = useCallback(() => {
    setPreview(null);
  }, []);

  // Which row was clicked decides what the panel shows: the DOCX row previews
  // the real .docx, the PDF row the print output. The name comes from the card
  // so the panel's download reuses what the user typed. Setting the slot is
  // also what closes any upload that was open, since there is only one slot.
  const openDocumentPreview = useCallback(
    (document: GeneratedDocument, format: DocumentFormat, name: string) => {
      setPreview({ kind: "document", document, format, name });
    },
    []
  );

  const handleFileRemove = useCallback((file: File) => {
    setPreview((current) =>
      current?.kind === "file" && current.file === file ? null : current
    );
  }, []);

  const handleOpenModelsManager = useCallback(() => setShowModelsManager(true), []);
  const handleOpenGuide = useCallback(() => setShowGuide(true), []);

  // Stable per-message handler identities so the memo'd MessageBubble skips
  // re-rendering for bubbles whose content didn't change during streaming.
  const messageHandlers = useMemo(() => {
    const map: Record<
      number,
      {
        onEdit: () => void;
        onCancel: () => void;
        onSave: (c: string) => void;
        onRegenerate: () => void;
        onShowSources: (() => void) | undefined;
        onOpenAttachment: ((i: number) => void) | undefined;
        suggestions: string[];
        onSuggestion: ((q: string) => void) | undefined;
        sources: Source[];
      }
    > = {};
    for (const msg of messages) {
      const srcs =
        sourcesByMessage[msg.id] || msg.sources || [];
      const files = filesByMessage[msg.id];
      map[msg.id] = {
        onEdit: () => setEditingId(msg.id),
        onCancel: () => setEditingId(null),
        onSave: (c) => editMessage(msg.id, c),
        onRegenerate: () => handleRegenerate(msg.id),
        onShowSources:
          srcs.length > 0
            ? () => openSourcesPreview(srcs)
            : undefined,
        onOpenAttachment:
          msg.role === "user" && files && files.length > 0
            ? (i) => {
                const f = files[i];
                if (f) handleFilePreview(f);
              }
            : undefined,
        suggestions: suggestionsByMessage[msg.id] || [],
        onSuggestion: messages.length > 0 ? (q) => handleSend(q) : undefined,
        // Empty for a user turn, which is what makes the "Sources:" line a
        // property of the reply rather than of the whole bubble.
        sources: msg.role === "assistant" ? srcs : [],
      };
    }
    return map;
  }, [
    messages,
    sourcesByMessage,
    suggestionsByMessage,
    filesByMessage,
    editMessage,
    handleRegenerate,
    openSourcesPreview,
    handleFilePreview,
    handleSend,
  ]);

  // One label for whichever pending work is currently in flight. Deep research
  // and image generation are both silent on the wire until they produce
  // something, so the status has to say which one is happening.
  const pendingLabel = imagePendingId !== null
    ? t("chat.generatingImage")
    : isResearching
      ? t("chat.researching")
      : undefined;

  return (
    <>
      <div ref={contentRef} className="flex min-w-0 flex-1">
        <main className="dc-canvas relative flex min-w-0 flex-1 flex-col bg-[#0a0a0a] min-h-0 transition-[width] duration-300 sm:min-w-[440px]">

        {/* In-flow header: keeps content clipped BELOW the divider line */}
        <header className="relative z-30 flex shrink-0 flex-col">
          <div className="flex min-h-[60px] items-center px-2 sm:px-4">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={onOpenSidebar}
                className="group flex h-10 w-10 items-center justify-center rounded-md border border-[#333333] bg-[#121212] text-[#9a9a9a] transition-all hover:border-[#4d4d4d] hover:bg-[#242424] hover:text-[#d4d4d4]"
              >
                <PanelLeft size={19} strokeWidth={1.5} />
              </button>
            )}
            <div className="ml-auto flex items-center gap-2">
              <button
                onClick={() => setShowGuide(true)}
                title="Guide"
                aria-label="Guide"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-2)]"
              >
                ?
              </button>
            </div>
          </div>
          {/* Soft fade that hides content as it scrolls under the header line */}
          <div
            aria-hidden
            className={`pointer-events-none absolute inset-x-0 top-full h-6 transition-opacity duration-300 ${
              showTopShadow ? "opacity-100" : "opacity-0"
            }`}
            style={{
              background: `linear-gradient(to bottom, ${
                themeMode === "light" ? "#f5f5f5" : "#0a0a0a"
              } 0%, ${
                themeMode === "light"
                  ? "rgba(248, 248, 248, 0)"
                  : "rgba(17, 17, 17, 0)"
              } 100%)`,
            }}
          />
        </header>

        {!hasMessages ? (
          /* ── New/empty chat: everything centered (input sits mid-screen) ── */
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-4 pb-20">
            <NewChat />
            <div className="mt-10 w-full max-w-3xl">
              <ChatInput
                onSend={handleSend}
                isLoading={isLoading}
                onWebSearchChange={setWebSearchEnabled}
                needsScrollArrow={false}
                modelSelector={<ModelSelector selectedModelId={selectedModelId} onModelChange={handleModelChange} />}
                onScrollToBottom={scrollToBottom}
                onStop={handleStop}
                onFilePreview={handleFilePreview}
                onFileRemove={handleFileRemove}
                freeLimitReached={freeLimitReached}
                onAddKey={handleOpenModelsManager}
                onTakeGuide={handleOpenGuide}
                composerMode={composerMode}
                onComposerModeChange={setComposerMode}
                imageQuota={imageQuota}
                imageAspectRatio={imageOptions.aspectRatio}
                onImageAspectRatioChange={handleImageAspectRatioChange}
                imageFormat={imageOptions.format}
                onImageFormatChange={handleImageFormatChange}
              />
            </div>
          </div>
        ) : (
          /* ── Active chat: thread scrolls, input docks to the bottom ── */
          <>
            {sportsCard && (
              <div className="relative z-20 mx-auto w-full max-w-3xl shrink-0 px-5 pt-3 sm:px-4">
                <SportsScoreCard
                  key={sportsCard.query + sportsCard.match.url}
                  query={sportsCard.query}
                  match={sportsCard.match}
                  onDismiss={() => setSportsCard(null)}
                />
              </div>
            )}
            {/* Selection actions for prose only. It self-scopes to
                [data-selectable-msg], so nothing in the sidebar or the preview
                panes can trigger it. Kept outside the scroller so a scroll
                can't clip the fixed-position bar. */}
            <SelectionToolbar />

            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="chat-scrollbar flex-1 min-h-0 overflow-y-auto px-5 pb-44 pt-8 sm:px-4"
              style={{ height: "100%", contain: "layout" }}
            >
              <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
                {error && (
                  <div className="flex items-center gap-3 rounded-md border border-[#f5f5f5]/20 bg-[#3a3a3a]/5 px-4 py-3">
                    <AlertCircle size={18} className="text-[#f5f5f5] shrink-0" />
                    <span className="text-sm text-[#f5f5f5]">{error}</span>
                  </div>
                )}

                {/* eslint-disable-next-line react-hooks/refs -- false positive: no ref is read during render here (all ref access is in handlers/effects) */}
                {messages.map((message, idx) => {
                  const h = messageHandlers[message.id];
                  const lastUserMsg = [...messages.slice(0, idx)].reverse().find((m) => m.role === "user")?.content || "";
                  return (
                    <MessageBubble
                      key={message.id}
                      message={message}
                      editing={editingId === message.id}
                      onEdit={h?.onEdit ?? (() => {})}
                      onCancel={h?.onCancel ?? (() => {})}
                      onSave={h?.onSave ?? (() => {})}
                      onRegenerate={h?.onRegenerate ?? (() => {})}
                      isLoading={isLoading}
                      isIncomplete={isIncomplete && message.id === lastAssistantId}
                      loadingLabel={pendingLabel}
                      onContinue={handleContinue}
                      hasSources={h?.onShowSources ? true : false}
                      onShowSources={h?.onShowSources}
                      onOpenAttachment={h?.onOpenAttachment}
                      suggestions={h?.suggestions}
                      onSuggestion={h?.onSuggestion}
                      onPreviewDocument={openDocumentPreview}
                       onPreviewStructured={(d) => setStructuredDocPreview(d)}
                       openPreviewId={structuredDocPreview?.id}
                       onPersistSpec={(spec) => updateMsgs((prev) => prev.map((m) => m.id === message.id ? { ...m, documentSpec: spec } : m))}
                       initialSpec={message.documentSpec}
                      sources={h?.sources}
                      userMessage={lastUserMsg}
                    />
                  );
                })}
              </div>
            </div>

            <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24"
          style={{
            background: `linear-gradient(to top, ${
              themeMode === "light" ? "#f5f5f5" : "#0a0a0a"
            } 0%, ${
              themeMode === "light"
                ? "rgba(248, 248, 248, 0)"
                : "rgba(17, 17, 17, 0)"
            } 100%)`,
          }}
        />
        <div className="absolute bottom-0 left-0 right-0">
              <div className="mx-auto max-w-3xl px-4 pb-4">
<ChatInput
                onSend={handleSend}
                  isLoading={isLoading}
                  onWebSearchChange={setWebSearchEnabled}
                  needsScrollArrow={hasMessages && isUserScrolledUp}
                  modelSelector={<ModelSelector selectedModelId={selectedModelId} onModelChange={handleModelChange} />}
                  onScrollToBottom={scrollToBottom}
                  onStop={handleStop}
                  onFilePreview={handleFilePreview}
                  onFileRemove={handleFileRemove}
                  freeLimitReached={freeLimitReached}
                  onAddKey={handleOpenModelsManager}
                  onTakeGuide={handleOpenGuide}
                  composerMode={composerMode}
                  onComposerModeChange={setComposerMode}
                  imageQuota={imageQuota}
                  imageAspectRatio={imageOptions.aspectRatio}
                  onImageAspectRatioChange={handleImageAspectRatioChange}
                  imageFormat={imageOptions.format}
                  onImageFormatChange={handleImageFormatChange}
                />
              </div>
            </div>
          </>
        )}
      </main>

      {/* One slot and one page: uploads, web sources and generated documents all
          render in the same preview panel, so there is never a second panel
          competing with the first, and the branches are mutually exclusive by
          construction rather than by remembering to clear the other kind. */}
      {structuredDocPreview && (
        <div className="relative h-full shrink-0 m-2 rounded-[16px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden" style={{ width: previewExpanded ? "100%" : `${Math.round(previewRatio * 100)}%`, minWidth: 360, maxWidth: previewExpanded ? "100%" : 760 }}>
          <div
            role="separator"
            aria-orientation="vertical"
            tabIndex={0}
            onPointerDown={(e) => {
              e.preventDefault();
              const contentRect = contentRef.current?.getBoundingClientRect();
              if (!contentRect) return;
              const startX = e.clientX;
              const startRatio = previewRatio;
              const min = 360;
              const max = contentRect.width - 420;
              const onMove = (ev: PointerEvent) => {
                const delta = startX - ev.clientX;
                const newWidth = startRatio * contentRect.width + delta;
                const clamped = Math.min(max, Math.max(min, newWidth));
                setPreviewRatio(clamped / contentRect.width);
              };
              const onUp = () => {
                window.removeEventListener("pointermove", onMove);
                window.removeEventListener("pointerup", onUp);
                try { localStorage.setItem("orcachat_preview_ratio", String(previewRatio)); } catch {}
              };
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              window.addEventListener("pointermove", onMove);
              window.addEventListener("pointerup", onUp);
            }}
            onDoubleClick={() => { setPreviewRatio(0.5); try { localStorage.setItem("orcachat_preview_ratio", "0.5"); } catch {} }}
            className="absolute left-0 top-0 z-10 h-full w-3 cursor-col-resize"
            style={{ touchAction: "none" }}
          />
          <PdfPreviewPanel url={`/api/documents/${structuredDocPreview.id}/download?format=${structuredDocPreview.format}`} title={structuredDocPreview.title} onClose={() => setStructuredDocPreview(null)} inline />
        </div>
      )}
      {preview && (
        <DocumentPreviewPanel
          doc={preview.kind === "document" ? preview.document : null}
          format={preview.kind === "document" ? preview.format : "pdf"}
          name={preview.kind === "document" ? preview.name : undefined}
          file={preview.kind === "file" ? preview.file : null}
          sources={preview.kind === "sources" ? preview.sources : null}
          onClose={closePreview}
        />
      )}
      </div>

      {showModelsManager && (
        <ModelsManager onClose={() => setShowModelsManager(false)} />
      )}

      {showGuide && <Guide onClose={() => setShowGuide(false)} />}
    </>
  );
}

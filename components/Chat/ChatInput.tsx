"use client";

import {
  useState,
  useRef,
  useEffect,
  forwardRef,
  useImperativeHandle,
} from "react";

import {
  Plus,
  Mic,
  ArrowUp,
  ArrowDown,
  Search,
  Paperclip,
  Globe,
  Maximize2,
  Minimize2,
  FileText,
  X,
  File,
  Image as ImageIcon,
  Loader2,
  Upload,
  Languages,
  ShieldOff,
} from "lucide-react";

import { detectLanguage, speechLangTag } from "@/lib/detectLanguage";
import { looksLikeNewsQuery } from "@/lib/newsIntent";
import { getAnonClientToken } from "@/lib/clientToken";
import { useT } from "@/lib/i18n";
import {
  ASPECT_RATIO_LABELS,
  IMAGE_ASPECT_RATIOS,
  IMAGE_OUTPUT_FORMATS,
  OUTPUT_FORMAT_LABELS,
  parseAspectRatio,
  parseOutputFormat,
  type ImageAspectRatio,
  type ImageOutputFormat,
} from "@/lib/imageOptions";
import { LinkPreview } from "./LinkPreview";

// Speech input language options. The top entry (auto) detects the language from
// text already typed, or falls back to the browser's UI language.
//
// Endonyms, not copy: these strings are matched against lib/detectLanguage and
// persisted in localStorage, so they must stay language-neutral identifiers.
const SPEECH_LANGUAGES = [
  "Auto",
  "Arabic",
  "Bengali",
  "Chinese",
  "English",
  "French",
  "German",
  "Hindi",
  "Irish",
  "Italian",
  "Japanese",
  "Korean",
  "Malayalam",
  "Portuguese",
  "Russian",
  "Spanish",
  "Tamil",
  "Thai",
  "Turkish",
  "Vietnamese",
] as const;

// Minimal structural types for the Web Speech API (not in the DOM lib).
type SpeechRecognitionEventLike = {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
};

type SpeechRecognitionError = { error?: string };

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionError) => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as Record<string, unknown>;
  const ctor = w.SpeechRecognition || w.webkitSpeechRecognition || w.mozSpeechRecognition;
  return (typeof ctor === "function" ? ctor : undefined) as
    | SpeechRecognitionCtor
    | undefined;
}

/**
 * Tools selectable from the chevron next to "+". Only one is active at a time;
 * "chat" is the absence of a tool.
 */
export type ComposerMode = "chat" | "image" | "deepSearch" | "document";

/** Dictionary keys for the three tool modes, in the order the "+" menu lists them. */
const MODE_LABEL_KEYS: Record<
  Exclude<ComposerMode, "chat">,
  "composer.modeImage" | "composer.modeDeepSearch" | "composer.modeDocument"
> = {
  image: "composer.modeImage",
  deepSearch: "composer.modeDeepSearch",
  document: "composer.modeDocument",
};

type ChatInputProps = {
  onSend: (message: string, files?: File[]) => void;
  onStop?: () => void;
  isLoading?: boolean;
  onFilePreview?: (file: File) => void;  // ✅ Added
  onFileRemove?: (file: File) => void;  // ✅ Notify when a pending file is removed
  onWebSearchChange?: (enabled: boolean) => void;  // ✅ Sync web search toggle
  needsScrollArrow?: boolean;
  onScrollToBottom?: () => void;
  freeLimitReached?: boolean;
  onAddKey?: () => void;
  onTakeGuide?: () => void;
  /**
   * Which tool the next send will use. "chat" is the default text reply.
   * The chevron next to + opens a menu listing these; the active one is shown
   * as a label above the chatbar.
   */
  composerMode?: ComposerMode;
  onComposerModeChange?: (mode: ComposerMode) => void;
  /** Remaining daily image allowance, or null while it is still being fetched. */
  imageQuota?: { remaining: number; limit: number } | null;
  /** Output shape and encoding for the next generation, in image mode only. */
  imageAspectRatio?: ImageAspectRatio;
  onImageAspectRatioChange?: (ratio: ImageAspectRatio) => void;
  imageFormat?: ImageOutputFormat;
  onImageFormatChange?: (format: ImageOutputFormat) => void;
  /** Optional node rendered in the composer's bottom-right action row (e.g. model selector). */
  modelSelector?: React.ReactNode;
};

export type ChatInputHandle = {
  setInput: (value: string) => void;
};

type LinkPreviewData = {
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string | null;
  favicon: string | null;
  /**
   * Set by the server when the adult-content filter matched. The preview is
   * then simply not rendered — no error, no banner. The URL itself is still
   * sent normally when the message goes out.
   */
  skipped?: boolean;
};

const URL_REGEX = /(https?:\/\/[^\s]+)/i;

function extractUrl(text: string): string | null {
  const match = text.match(URL_REGEX);
  if (!match) return null;
  let url = match[1];
  url = url.replace(/[.,;:!?)\]}'"]+$/, "");
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    return url;
  } catch {
    return null;
  }
}

/**
 * Pull a specific URL out of the draft, leaving readable text behind.
 *
 * Used when the adult-content filter blocks a link: the composer should not
 * still be holding the URL the app just declined to open.
 *
 * Only the URL that was actually flagged is removed — a blanket regex replace
 * would also delete a second link the filter never inspected, which is not the
 * user's decision to lose. Whitespace is tidied afterwards so
 * "look at https://x.com please" becomes "look at please" and not
 * "look at  please".
 */
function stripUrlFromText(text: string, url: string): string {
  if (!url) return text;
  // The extracted URL has sentence punctuation trimmed off it, so "see X." has
  // the full stop sitting just outside the match. Consume any run of trailing
  // punctuation along with the URL, or it is orphaned into the draft.
  const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`${escaped}[.,;:!?)\\]}'"]*`, "g");
  return text
    .replace(pattern, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+$/gm, "")
    .trim();
}

// File type icons
const getFileIcon = (fileName: string) => {
  const ext = fileName.split('.').pop()?.toLowerCase();
  
  // Images
  if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico'].includes(ext || '')) {
    return <ImageIcon size={16} className="text-neutral-400" />;
  }
  
  // PDF
  if (['pdf'].includes(ext || '')) {
    return <FileText size={16} className="text-neutral-400" />;
  }
  
  // Word documents
  if (['doc', 'docx'].includes(ext || '')) {
    return <FileText size={16} className="text-neutral-400" />;
  }
  
  // Excel
  if (['xls', 'xlsx', 'csv'].includes(ext || '')) {
    return <FileText size={16} className="text-neutral-400" />;
  }
  
  // Code files
  if (['js', 'jsx', 'ts', 'tsx', 'py', 'java', 'html', 'css', 'json', 'xml'].includes(ext || '')) {
    return <FileText size={16} className="text-neutral-400" />;
  }
  
  // Text files
  if (['txt', 'md', 'rtf'].includes(ext || '')) {
    return <FileText size={16} className="text-gray-400" />;
  }
  
  // Default
  return <File size={16} className="text-gray-400" />;
};

// Format file size
const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
};

// =========================================
// File Preview Modal Component
// =========================================
function FilePreviewModal({
  file,
  onClose,
  isOpen,
}: {
  file: File | null;
  onClose: () => void;
  isOpen: boolean;
}) {
  const t = useT();
  const [content, setContent] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect -- intentional reset of
     the loading/content state whenever a new file is opened; the actual load
     completes asynchronously via the FileReader callbacks below. */
  useEffect(() => {
    if (file && isOpen) {
      setIsLoading(true);
      const reader = new FileReader();
      reader.onload = (e) => {
        const result = e.target?.result;
        if (typeof result === "string") {
          const preview = result.length > 5000 
            ? result.substring(0, 5000) + "\n\n" + t("common.truncated")
            : result;
          setContent(preview);
        } else {
          setContent(t("composer.imageNoPreview"));
        }
        setIsLoading(false);
      };
      reader.onerror = () => {
        setContent(t("composer.fileReadError"));
        setIsLoading(false);
      };
      
      if (file.type.startsWith("image/")) {
        reader.readAsDataURL(file);
      } else {
        reader.readAsText(file);
      }
    }
  }, [file, isOpen, t]);
  /* eslint-enable react-hooks/set-state-in-effect */

  if (!isOpen || !file) return null;

  const isImage = file.type.startsWith("image/");

  return (
    <div
      className="
        fixed inset-0 z-50 flex items-center justify-center
        bg-black/70 backdrop-blur-sm
        animate-in fade-in duration-200
      "
      onClick={onClose}
    >
      <div
        className="
          relative max-w-3xl w-full max-h-[90vh] mx-4
          bg-[#121212] border border-[#333333]
          rounded-md shadow-2xl
          overflow-hidden
          animate-in zoom-in-95 duration-200
        "
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#333333]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-md bg-[#242424] flex items-center justify-center flex-shrink-0">
              {isImage ? (
                <ImageIcon size={18} className="text-[#e5e5e5] dc-l-a" />
              ) : (
                <FileText size={18} className="text-[#9a9a9a]" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-medium text-[#d4d4d4] truncate">
                {file.name}
              </h3>
              <p className="text-xs text-[#9a9a9a]">
                {(file.size / 1024).toFixed(1)} KB • {file.type || t("composer.unknownType")}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="
              p-1.5 rounded-md
              text-[#9a9a9a] hover:text-[#d4d4d4]
              hover:bg-[#242424]
              transition
            "
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[70vh]">
          {/* eslint-disable @next/next/no-img-element -- image previews are rendered from local data URLs, not next/image */}
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 size={24} className="animate-spin text-[#d4d4d4] dc-l-a" />
              <span className="ml-3 text-[#9a9a9a]">{t("composer.loadingPreview")}</span>
            </div>
          ) : isImage && content.startsWith('data:image') ? (
            <img
              src={content}
              alt={file.name}
              className="max-w-full max-h-[60vh] object-contain rounded-md"
            />
          ) : (
            <div className="
              bg-[#121212] rounded-md p-4
              font-mono text-xs text-[#d4d4d4]
              whitespace-pre-wrap break-words
              max-h-[60vh] overflow-y-auto
              border border-[#333333]
            ">
              {content || t("composer.noContent")}
            </div>
          )}
          {/* eslint-enable @next/next/no-img-element */}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[#333333] bg-[#121212]">
          <p className="text-xs text-[#9a9a9a]">
            {isImage ? t("composer.imagePreviewFooter") : t("composer.textPreviewFooter")}
          </p>
        </div>
      </div>
    </div>
  );
}

const ChatInput = forwardRef<ChatInputHandle, ChatInputProps>(
  ({ onSend, onStop, isLoading = false, onFilePreview, onFileRemove, onWebSearchChange, needsScrollArrow = false, onScrollToBottom, freeLimitReached = false, onAddKey, onTakeGuide, composerMode = "chat", onComposerModeChange, imageQuota = null, imageAspectRatio, onImageAspectRatioChange, imageFormat, onImageFormatChange, modelSelector }, ref) => {
    const t = useT();
    const [plusMenuOpen, setPlusMenuOpen] = useState(false);
    const [plusMenuClosing, setPlusMenuClosing] = useState(false);
    const [message, setMessage] = useState("");
    const [webSearch, setWebSearch] = useState<boolean>(() => {
      if (typeof window === "undefined") return true;
      try {
        const stored = localStorage.getItem("orcachat_web_search");
        return stored !== "0";
      } catch {
        return true;
      }
    });
    const [composerWidth, setComposerWidth] = useState<number | null>(() => {
      if (typeof window === "undefined") return null;
      try {
        const stored = localStorage.getItem("orcachat_composer_width");
        const w = stored ? parseInt(stored, 10) : NaN;
        return !Number.isNaN(w) ? w : null;
      } catch {
        return null;
      }
    });
    const [resizing, setResizing] = useState(false);
    const [unavailableMessage, setUnavailableMessage] = useState<string | null>(null);
    const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
    const [isReadingFiles, setIsReadingFiles] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [imagePreviews, setImagePreviews] = useState<string[]>([]);
    const [previewFile, setPreviewFile] = useState<File | null>(null);
    const [isPreviewOpen, setIsPreviewOpen] = useState(false);
    const [isListening, setIsListening] = useState(false);
    const [queued, setQueued] = useState<{ text: string; files: File[] } | null>(null);
    const [speechLang, setSpeechLang] = useState<string>(() => {
      if (typeof window === "undefined") return "Auto";
      try {
        return localStorage.getItem("orcachat_speech_lang") || "Auto";
      } catch {
        return "Auto";
      }
    });
    const [voiceLangOpen, setVoiceLangOpen] = useState(false);
    const [flipToRight, setFlipToRight] = useState(false);
    const [detectedUrl, setDetectedUrl] = useState<string | null>(null);
    const [linkPreviewData, setLinkPreviewData] = useState<LinkPreviewData | null>(null);
  /**
   * Set when the server's adult-content filter matched. Replaces the preview
   * card entirely — deliberately, so that the "open link" and "check if this
   * site is safe" affordances do not exist at all rather than merely being
   * hidden. The link stays in the composer text so the user can decide what to
   * do with it; nothing is auto-removed from their message.
   */
  const [linkPreviewBlocked, setLinkPreviewBlocked] = useState(false);
  const blockedNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [linkPreviewLoading, setLinkPreviewLoading] = useState(false);
    const [linkPreviewError, setLinkPreviewError] = useState<string | null>(null);
    const linkPreviewAbortRef = useRef<AbortController | null>(null);
    const linkPreviewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const menuRef = useRef<HTMLDivElement>(null);
    const plusBtnRef = useRef<HTMLButtonElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
    const speechStoppedRef = useRef(false);
    const closePlusMenuRef = useRef<() => void>(() => {});

    useImperativeHandle(ref, () => ({
      setInput: (value: string) => {
        setMessage(value);
        setTimeout(() => {
          textareaRef.current?.focus();
        }, 0);
      },
    }));

    useEffect(() => {
      function handleOutsideClick(event: MouseEvent) {
        if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
          closePlusMenuRef.current();
        }
      }

      if (plusMenuOpen) {
        document.addEventListener("mousedown", handleOutsideClick);
      }

      return () => {
        document.removeEventListener("mousedown", handleOutsideClick);
      };
    }, [plusMenuOpen]);



    useEffect(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.style.height = "auto";
      const maxHeight = 240;
      textarea.style.height = `${Math.min(textarea.scrollHeight, maxHeight)}px`;
    }, [message]);

    // ✅ Warm the news cache while the user is still typing.
    //
    // GDELT is slow (>8s measured) and heavily rate-limited, so the chat request
    // cannot wait for it. Debouncing here means the slow fetch happens during
    // the pause between composing and sending, and the chat route then reads a
    // warm cache and gets dated headlines without spending any of its 2.5s
    // search budget.
    //
    // Guarded tightly: web search must be on, the text must look like a news
    // question, and one in-flight request is allowed at a time so holding down a
    // key cannot fan out into a dozen fetches.
    useEffect(() => {
      if (!webSearch) return;
      const text = message.trim();
      if (text.length < 12) return;
      if (!looksLikeNewsQuery(text)) return;

      const timer = setTimeout(() => {
        fetch(`/api/news?q=${encodeURIComponent(text.slice(0, 200))}`, {
          headers: { "X-Client-Token": getAnonClientToken() },
        }).catch(() => {
          /* Prefetch is best-effort; the reply path degrades on its own. */
        });
      }, 900);

      return () => clearTimeout(timer);
    }, [message, webSearch]);

    useEffect(() => {
      if (!unavailableMessage) return;
      const timer = setTimeout(() => setUnavailableMessage(null), 2200);
      return () => clearTimeout(timer);
    }, [unavailableMessage]);

    // Persist the web search preference (client-only).
    useEffect(() => {
      try {
        localStorage.setItem("orcachat_web_search", webSearch ? "1" : "0");
      } catch {}
    }, [webSearch]);

    // Persist the speech input language.
    useEffect(() => {
      try {
        localStorage.setItem("orcachat_speech_lang", speechLang);
      } catch {}
    }, [speechLang]);

    // ✅ Sync web search state to parent (initial + on every toggle)
    useEffect(() => {
      onWebSearchChange?.(webSearch);
    }, [webSearch, onWebSearchChange]);

    // ✅ Detect URLs in the message and fetch link preview
    useEffect(() => {
      if (linkPreviewTimerRef.current) {
        clearTimeout(linkPreviewTimerRef.current);
      }
      if (linkPreviewAbortRef.current) {
        linkPreviewAbortRef.current.abort();
        linkPreviewAbortRef.current = null;
      }

      const url = extractUrl(message);
      if (!url) {
        setDetectedUrl(null);
        setLinkPreviewData(null);
        setLinkPreviewError(null);
        setLinkPreviewLoading(false);
        // NOTE: linkPreviewBlocked is intentionally NOT cleared here. Removing
        // a blocked URL from the draft re-enters this branch with no URL, and
        // clearing it would kill the notice on the very same frame it was set.
        // It clears on its own timer, or when an allowed link previews.
        return;
      }

      setDetectedUrl(url);
      setLinkPreviewLoading(true);
      setLinkPreviewError(null);
      // A newly pasted link supersedes any stale refusal notice straight away,
      // so its preview can render immediately instead of waiting out the
      // notice timer. If this link turns out to be blocked too, the notice is
      // raised again below.
      setLinkPreviewBlocked(false);
      if (blockedNoticeTimerRef.current) {
        clearTimeout(blockedNoticeTimerRef.current);
        blockedNoticeTimerRef.current = null;
      }

      linkPreviewTimerRef.current = setTimeout(async () => {
        const controller = new AbortController();
        linkPreviewAbortRef.current = controller;

        try {
          const res = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`, {
            signal: controller.signal,
          });
          if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            throw new Error(body.error || `Failed to fetch preview (${res.status})`);
          }
          const data: LinkPreviewData = await res.json();

          // Adult filter matched. Remove the URL from the draft as well as
          // declining to preview it — the composer should not be left holding
          // the link the app just refused to open. The notice is transient
          // (auto-cleared below) so it cannot outlive the edit that caused it.
          if (data.skipped) {
            setLinkPreviewData(null);
            setMessage((prev) => stripUrlFromText(prev, url));
            setDetectedUrl(null);
            setLinkPreviewBlocked(true);
            setLinkPreviewError(null);
            if (blockedNoticeTimerRef.current) {
              clearTimeout(blockedNoticeTimerRef.current);
            }
            blockedNoticeTimerRef.current = setTimeout(
              () => setLinkPreviewBlocked(false),
              6000
            );
            return;
          }

          setLinkPreviewData(data);
          setLinkPreviewBlocked(false);
          setLinkPreviewError(null);
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setLinkPreviewData(null);
          setLinkPreviewBlocked(false);
          setLinkPreviewError(err instanceof Error ? err.message : "Failed to load preview");
        } finally {
          setLinkPreviewLoading(false);
          linkPreviewAbortRef.current = null;
        }
      }, 400);

      return () => {
        if (linkPreviewTimerRef.current) {
          clearTimeout(linkPreviewTimerRef.current);
        }
        // NOTE: blockedNoticeTimerRef is deliberately NOT cleared here. This
        // effect re-runs on every keystroke, and stripping the blocked URL
        // itself calls setMessage — so clearing it here killed the auto-dismiss
        // on the same frame the notice was raised, leaving linkPreviewBlocked
        // stuck true and suppressing every later preview. Its cleanup lives in
        // a separate unmount-only effect instead.
      };
    }, [message]);

    // Unmount-only cleanup for the refusal notice timer.
    useEffect(() => {
      return () => {
        if (blockedNoticeTimerRef.current) {
          clearTimeout(blockedNoticeTimerRef.current);
        }
      };
    }, []);

    function sendMessage() {
      // ✅ Stop voice dictation when sending (and block late speech results)
      if (isListening) {
        speechStoppedRef.current = true;
        try {
          recognitionRef.current?.stop();
        } catch {}
        setIsListening(false);
      }

      const text = message.trim();
      if (!text && attachedFiles.length === 0) return;

      // ✅ While a reply is still generating, hold the draft in the box and
      // auto-send it as soon as the current response finishes.
      if (isLoading) {
        setQueued({ text, files: [...attachedFiles] });
        return;
      }

      onSend(text, attachedFiles);
      setMessage("");
      setAttachedFiles([]);
      setImagePreviews([]);
      setDetectedUrl(null);
      setLinkPreviewData(null);
      setLinkPreviewError(null);
      setLinkPreviewBlocked(false);
      setLinkPreviewLoading(false);
    }

    // ✅ Auto-send a queued draft the moment the current reply completes.
    useEffect(() => {
      if (isLoading || !queued) return;
      const draft = queued;
      if (!draft.text.trim() && draft.files.length === 0) return;

      // Flush on the next tick so the queued state can be committed cleanly.
      const timer = setTimeout(() => {
        setQueued(null);
        setMessage("");
        setAttachedFiles([]);
        setImagePreviews([]);
        onSend(draft.text, draft.files);
        setTimeout(() => textareaRef.current?.focus(), 0);
      }, 0);

      return () => clearTimeout(timer);
    }, [isLoading, queued, onSend]);

    // ✅ Speech-to-text (Web Speech API - Chrome/Edge/Safari)
    function toggleSpeech() {
      if (typeof window === "undefined") return;

      // Stop if already listening
      if (isListening) {
        recognitionRef.current?.stop();
        speechStoppedRef.current = true;
        setIsListening(false);
        return;
      }

      const SpeechRecognitionCtor = getSpeechRecognitionCtor();

      if (!SpeechRecognitionCtor) {
        setUnavailableMessage(t("composer.voiceUnsupported"));
        return;
      }

      try {
        const recognition = new SpeechRecognitionCtor();
        const initial = message.trim(); // text typed before dictation starts
        let final = "";

        // ✅ Choose the speech language: explicit picker beats auto. In "Auto",
        // detect from text already typed, else fall back to the browser's UI
        // language so non-English speakers get transcription without setup.
        let langTag = "en-US";
        if (speechLang !== "Auto") {
          langTag =
            speechLangTag(speechLang) ||
            (typeof navigator !== "undefined" ? navigator.language : "en-US");
        } else {
          const detected = detectLanguage(initial);
          langTag =
            speechLangTag(detected || "") ||
            (typeof navigator !== "undefined"
              ? navigator.language || "en-US"
              : "en-US");
        }

        recognition.lang = langTag;
        recognition.continuous = true;
        recognition.interimResults = true;

        speechStoppedRef.current = false;

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          // ✅ Ignore results arriving after the user already sent/stopped
          if (speechStoppedRef.current) return;
          final = "";
          for (let i = 0; i < event.results.length; i++) {
            if (event.results[i].isFinal) {
              final += event.results[i][0].transcript;
            }
          }
          const interim = Array.from(event.results)
            .filter((r) => !r.isFinal)
            .map((r) => r[0].transcript)
            .join("");
          const spoken = `${final}${interim}`.trim();
          setMessage([initial, spoken].filter(Boolean).join(" "));
        };

        recognition.onerror = (event: SpeechRecognitionError) => {
          console.error("Speech error:", event.error);
          if (event.error === "not-allowed" || event.error === "service-not-allowed") {
            setUnavailableMessage(
              typeof window !== "undefined" && !window.isSecureContext
                ? t("composer.micInsecure")
                : t("composer.micDenied")
            );
          }
          setIsListening(false);
        };

        recognition.onend = () => setIsListening(false);

        recognitionRef.current = recognition;
        recognition.start();
        setIsListening(true);
        textareaRef.current?.focus();
      } catch (error) {
        console.error("Failed to start speech recognition:", error);
        setIsListening(false);
      }
    }

    function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
      }
    }

    function handleMessageChange(event: React.ChangeEvent<HTMLTextAreaElement>) {
      const value = event.target.value;
      setMessage(value);
    }

    function openFileExplorer() {
      fileInputRef.current?.click();
      closePlusMenu();
    }

    function removeFile(index: number) {
      const removed = attachedFiles[index];
      if (removed && onFileRemove) onFileRemove(removed);
      // If this was the previewed file, close the preview too.
      if (removed && previewFile === removed) {
        setPreviewFile(null);
        setIsPreviewOpen(false);
      }
      setAttachedFiles(prev => prev.filter((_, i) => i !== index));
      setImagePreviews(prev => prev.filter((_, i) => i !== index));
    }

    function handleFileClick(file: File) {
      console.log("📄 File clicked:", file.name);
      if (onFilePreview) {
        onFilePreview(file);
      } else {
        setPreviewFile(file);
        setIsPreviewOpen(true);
      }
    }

    function handleFiles(event: React.ChangeEvent<HTMLInputElement>) {
      const files = event.target.files;
      if (!files || files.length === 0) return;

      const newFiles = Array.from(files);
      
      const maxSize = 100 * 1024 * 1024;
      const oversizedFiles = newFiles.filter(file => file.size > maxSize);
      
      if (oversizedFiles.length > 0) {
        const names = oversizedFiles.map(f => f.name).join(', ');
        setUnavailableMessage(t("composer.fileTooLarge", { names }));
        event.target.value = "";
        return;
      }

      setIsReadingFiles(true);

      const previews: string[] = [];
      newFiles.forEach(file => {
        if (file.type.startsWith('image/')) {
          const reader = new FileReader();
          reader.onload = (e) => {
            previews.push(e.target?.result as string);
            if (previews.length === newFiles.filter(f => f.type.startsWith('image/')).length) {
              setImagePreviews(prev => [...prev, ...previews]);
            }
          };
          reader.readAsDataURL(file);
        }
      });

      setTimeout(() => {
        setAttachedFiles(prev => [...prev, ...newFiles]);
        setIsReadingFiles(false);
        
        setTimeout(() => {
          textareaRef.current?.focus();
        }, 100);
      }, 300);

      event.target.value = "";
    }

    // =========================================
    // Drag and Drop Handlers
    // =========================================
    function handleDragEnter(e: React.DragEvent) {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(true);
    }

    function handleDragLeave(e: React.DragEvent) {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
    }

    function handleDragOver(e: React.DragEvent) {
      e.preventDefault();
      e.stopPropagation();
      if (!isDragging) setIsDragging(true);
    }

    function handleDrop(e: React.DragEvent) {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);

      const files = e.dataTransfer.files;
      if (!files || files.length === 0) return;

      const newFiles = Array.from(files);
      
      const maxSize = 100 * 1024 * 1024;
      const oversizedFiles = newFiles.filter(file => file.size > maxSize);
      
      if (oversizedFiles.length > 0) {
        const names = oversizedFiles.map(f => f.name).join(', ');
        setUnavailableMessage(t("composer.fileTooLarge", { names }));
        return;
      }

      setIsReadingFiles(true);

      const previews: string[] = [];
      newFiles.forEach(file => {
        if (file.type.startsWith('image/')) {
          const reader = new FileReader();
          reader.onload = (e) => {
            previews.push(e.target?.result as string);
            if (previews.length === newFiles.filter(f => f.type.startsWith('image/')).length) {
              setImagePreviews(prev => [...prev, ...previews]);
            }
          };
          reader.readAsDataURL(file);
        }
      });

      setTimeout(() => {
        setAttachedFiles(prev => [...prev, ...newFiles]);
        setIsReadingFiles(false);
        
        setTimeout(() => {
          textareaRef.current?.focus();
        }, 100);
      }, 300);
    }

    function closePlusMenu() {
      if (!plusMenuOpen || plusMenuClosing) return;
      setPlusMenuClosing(true);
      setTimeout(() => {
        setPlusMenuOpen(false);
        setPlusMenuClosing(false);
      }, 150);
    }

    // Keep a fresh reference for the outside-click listener registered in the
    // effect above, so the listener doesn't need to be re-created each render.
    useEffect(() => {
      closePlusMenuRef.current = closePlusMenu;
    });

    // Opens the "+" menu to the LEFT (above, right edge aligned to the icon).
    // When the menu's left edge would reach/overlap the docked sidebar, it
    // flips to the RIGHT side of the icon so it never clips under the sidebar.
    // The sidebar width is read live from the DOM; re-measured on mount, resize,
    // scroll, and whenever the box resizes (sidebar/preview change its width via
    // CSS, not window resize, so a ResizeObserver is required).
    useEffect(() => {
      if (typeof window === "undefined") return;
      const update = () => measureOpenSide();
      update();
      const ro = menuRef.current ? new ResizeObserver(update) : null;
      ro?.observe(menuRef.current as Element);
      window.addEventListener("resize", update);
      window.addEventListener("scroll", update, true);
      return () => {
        ro?.disconnect();
        window.removeEventListener("resize", update);
        window.removeEventListener("scroll", update, true);
      };
    }, []);

    function measureOpenSide() {
      const btn = plusBtnRef.current;
      if (!btn) return;
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        setFlipToRight(false);
        return;
      }
      const sidebar = document.querySelector(".dc-sidebar");
      const sidebarWidth = sidebar ? sidebar.getBoundingClientRect().width : 0;
      const rect = btn.getBoundingClientRect();
      const menuWidth = 180;
      // btnRight is where the menu's right edge sits; its left would-be edge is
      // btnRight - menuWidth. Flip when that reaches the sidebar's right edge.
      const btnRight = rect.left + rect.width;
      setFlipToRight(btnRight - menuWidth <= sidebarWidth);
    }

    function togglePlusMenu() {
      if (plusMenuOpen) {
        closePlusMenu();
      } else {
        measureOpenSide();
        setPlusMenuOpen(true);
      }
    }

    function selectMode(mode: ComposerMode) {
      // Picking the active entry turns the tool off, so the row doubles as the
      // toggle rather than requiring the X on the label above the chatbar.
      const next: ComposerMode = composerMode === mode ? "chat" : mode;
      // Deep research is web search with more steps, so it cannot work with
      // search switched off. Turning it on here is more helpful than silently
      // sending a "deep" request that comes back with no sources.
      if (next === "deepSearch" && !webSearch) {
        setWebSearch(true);
      }
      onComposerModeChange?.(next);
      closePlusMenu();
    }

    const useWide = (composerWidth ?? 768) > 1024;
    const resizeDragRef = useRef<{ startX: number; startW: number } | null>(
      null
    );

    function startResize(e: React.PointerEvent<HTMLDivElement>) {
      e.preventDefault();
      setResizing(true);
      resizeDragRef.current = {
        startX: e.clientX,
        startW: composerWidth ?? 768,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    }

    function onResizeMove(e: React.PointerEvent<HTMLDivElement>) {
      const drag = resizeDragRef.current;
      if (!drag) return;
      const delta = drag.startX - e.clientX;
      const max = Math.min(1200, (window.innerWidth || 0) - 48);
      const width = Math.min(max, Math.max(480, drag.startW + delta * 2));
      setComposerWidth(width);
    }

    function endResize() {
      const drag = resizeDragRef.current;
      if (!drag) return;
      resizeDragRef.current = null;
      setResizing(false);
      try {
        localStorage.setItem(
          "orcachat_composer_width",
          String(composerWidth ?? 768)
        );
      } catch {}
    }

    function handleSizeToggle() {
      const next = useWide ? 768 : 1080;
      setComposerWidth(next);
      try {
        localStorage.setItem("orcachat_composer_width", String(next));
      } catch {}
    }

    return (
      <>
        <div
          className={`
            absolute
            bottom-6
            left-1/2
            z-30
            w-full
            -translate-x-1/2
            px-3
            sm:px-0
            ${resizing ? "" : "transition-[max-width] duration-200"}
          `}
          style={{
            maxWidth: `min(${composerWidth ?? 768}px, 100%)`,
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/*,audio/*,.pdf,.txt,.md,.csv,.json,.doc,.docx,.xls,.xlsx"
            className="hidden"
            onChange={handleFiles}
          />

          <div ref={menuRef} className="relative">
            {unavailableMessage && (
              <div
                className="
                  absolute
                  bottom-[78px]
                  left-1/2
                  z-[70]
                  -translate-x-1/2
                  whitespace-nowrap
                  rounded-md
                  border
                  border-[#333333]
                  bg-[#121212]
                  px-3
                  py-2
                  text-[12px]
                  text-[#d4d4d4]
                  shadow-xl
                "
              >
                {unavailableMessage}
              </div>
            )}

            {/* Link Preview — floats just above the chatbar when a URL is detected */}
            {/* Adult-content notice — transient, no link or safety affordances */}
            {linkPreviewBlocked && (
              <div
                className="
                  mb-2 flex items-start gap-2.5
                  rounded-lg border border-[#f5f5f5]/25 bg-[#1a1a1a]
                  px-3 py-2.5
                "
                role="status"
              >
                <ShieldOff
                  size={15}
                  className="mt-0.5 shrink-0 text-[#f5f5f5]"
                  strokeWidth={1.8}
                />
                <div className="min-w-0">
                  <p className="text-[12.5px] font-medium leading-snug text-[#f5f5f5]">
                    {t("composer.linkBlockedTitle")}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#9a9a9a]">
                    {t("composer.linkBlockedDesc")}
                  </p>
                </div>
              </div>
            )}

            {detectedUrl && !linkPreviewBlocked && (
              <div className="mb-2">
                <LinkPreview
                  url={detectedUrl}
                  data={linkPreviewData}
                  loading={linkPreviewLoading}
                  error={linkPreviewError}
                  onClose={() => {
                    setDetectedUrl(null);
                    setLinkPreviewData(null);
                    setLinkPreviewError(null);
                    setLinkPreviewLoading(false);
                  }}
                />
              </div>
            )}

            {/* Drag and Drop Overlay */}
            {isDragging && (
              <div
                className="
                  absolute inset-0 z-50
                  rounded-md
                  border-2 border-dashed border-[#d4d4d4] dc-l-ad
                  bg-[#3a3a3a]/10 dc-l-at
                  backdrop-blur-sm
                  flex items-center justify-center
                  pointer-events-none
                "
              >
                <div className="flex flex-col items-center gap-3">
                  <Upload size={40} className="text-[#e5e5e5] dc-l-a" />
                  <p className="text-sm text-[#e5e5e5] dc-l-a font-medium">
                    {t("composer.dropFiles")}
                  </p>
                  <p className="text-xs text-[#9a9a9a]">
                    {t("composer.maxFileSize")}
                  </p>
                </div>
              </div>
            )}

            {/* Free-limit notice — reached: sending is blocked in this chat */}
              {freeLimitReached && (
                <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-neutral-400/30 bg-[#1a1a1a] px-3 py-1.5 text-[11px] text-[#d4d4d4] shadow-[0_8px_24px_rgba(0, 0, 0, 0.35)]">
                  <span className="min-w-0 text-[#8a8a8a]">
                    {t("composer.freeLimitBanner")}
                  </span>
                  <div className="ml-auto flex items-center gap-2">
                    {onAddKey && (
                      <button
                        type="button"
                        onClick={onAddKey}
                        className="font-medium text-[#e5e5e5] dc-l-a hover:underline"
                      >
                        {t("model.addKey")}
                      </button>
                    )}
                    {onTakeGuide && (
                      <button
                        type="button"
                        onClick={onTakeGuide}
                        className="font-medium text-[#d4d4d4] hover:underline"
                      >
                        {t("guide.take")}
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div
                onDragEnter={handleDragEnter}
                onDragLeave={handleDragLeave}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
className="
                dc-chat-box
                rounded-2xl
                border
                border-[#333333]
                bg-[#0a0a0a]
                px-3.5
                py-2.5
                shadow-[0_6px_24px_rgba(0, 0, 0, 0.28)]
                transition-[border-color,box-shadow]
                duration-200
                focus-within:border-[#e5e5e5] dc-l-ad
                focus-within:shadow-[0_6px_24px_rgba(0, 0, 0, 0.28),0_0_0_3px_rgba(103, 103, 103, 0.16)]
                relative
              "
            >
              <div
                role="slider"
                aria-label={t("composer.resize")}
                aria-valuemin={480}
                aria-valuemax={1200}
                aria-valuenow={composerWidth ?? 768}
                onPointerDown={startResize}
                onPointerMove={onResizeMove}
                onPointerUp={endResize}
                onPointerCancel={endResize}
                className="absolute left-[-7px] top-1/2 z-40 hidden h-14 w-[14px] -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full transition hover:bg-white/[0.06] md:flex"
              >
                <span className="h-9 w-[3px] rounded-full bg-white/15 transition hover:bg-white/30" />
              </div>

              {/* Floating scroll-to-bottom arrow — centered above the box */}
              {needsScrollArrow && (
                <button
                  type="button"
                  onClick={onScrollToBottom}
                  className="
                    dc-scroll-arrow
                    absolute
                    -top-[18px]
                    left-1/2
                    z-30
                    -translate-x-1/2
                    flex
                    h-10
                    w-10
                    items-center
                    justify-center
                    rounded-full
                    border
                    border-[#333333]
                    bg-[#121212]/90
                    text-[#9a9a9a]
                    shadow-[0_8px_30px_rgba(0, 0, 0, 0.55)]
                    backdrop-blur
                    ring-4
                    ring-[#0a0a0a]/50
                    transition-all
                    hover:scale-105
                    hover:border-[#4d4d4d]
                    hover:bg-[#242424]
                    hover:text-[#d4d4d4]
                  "
                  title={t("composer.scrollLatest")}
                >
                  <ArrowDown size={18} />
                </button>
              )}

              {/* Queued draft indicator — sends when the current reply finishes */}
              {queued && (
                <div className="absolute -top-[56px] left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#333333] bg-[#121212]/95 px-3 py-1.5 text-[11px] font-medium text-[#d4d4d4] shadow-[0_12px_40px_rgba(0, 0, 0, 0.6)] backdrop-blur">
                  <Loader2 size={12} className="animate-spin text-[#d4d4d4] dc-l-a" />
                  {t("composer.queued")}
                </div>
              )}

              {/* Listening indicator */}
              {isListening && (
                <div className="absolute -top-3 right-3 z-20 flex items-center gap-1.5 rounded-full border border-[#f5f5f5]/20 bg-[#121212] px-2.5 py-1 shadow-lg animate-in fade-in zoom-in-95 duration-150">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#3a3a3a] opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#3a3a3a]" />
                  </span>
                  <span className="text-[11px] text-[#e5e5e5]">{t("composer.listening")}</span>
                </div>
              )}
              {/* Active tool label — sits just above the chatbar so it is always
                  obvious which mode the next send will use. Clicking the X
                  returns the composer to a normal text reply. */}
              {composerMode !== "chat" && (
                <div className="flex flex-wrap items-center gap-2 px-2 pb-2">
                  <button
                    type="button"
                    onClick={() => onComposerModeChange?.("chat")}
                    title={t("composer.turnOff", { mode: t(MODE_LABEL_KEYS[composerMode]) })}
                    className="flex items-center gap-1.5 rounded-full border border-[#d4d4d4]/60 dc-l-ad-soft bg-[#3a3a3a]/15 dc-l-at px-2.5 py-1 text-[11px] font-medium text-[#ffffff] dc-l-a transition hover:bg-[#3a3a3a]/25 dc-l-ath"
                  >
                    {composerMode === "image" ? (
                      <ImageIcon size={12} strokeWidth={2} />
                    ) : (
                      <Search size={12} strokeWidth={2} />
                    )}
                    {t(MODE_LABEL_KEYS[composerMode])}
                    <X size={11} strokeWidth={2.5} className="opacity-70" />
                  </button>
                  {composerMode === "image" && (
                    <>
                      <span className="text-[11px] text-[#7a7a7a]">
                        {imageQuota === null
                          ? t("composer.describeImage")
                          : imageQuota.remaining > 0
                            ? t("composer.quotaLeft", { remaining: imageQuota.remaining, limit: imageQuota.limit })
                            : t("composer.quotaExhausted")}
                      </span>
                      {/* Shape and encoding for the NEXT generation. Both lists come
                          from lib/imageOptions, so a value the model rejects cannot
                          be offered in the first place. */}
                      <div className="ml-auto flex items-center gap-1.5">
                        <select
                          aria-label={t("composer.aspectRatio")}
                          value={parseAspectRatio(imageAspectRatio)}
                          onChange={(e) =>
                            onImageAspectRatioChange?.(parseAspectRatio(e.target.value))
                          }
                          className="h-7 rounded-md border border-[#333333] bg-[#121212] px-1.5 text-[11px] text-[#d4d4d4] outline-none transition hover:border-[#4d4d4d] focus:border-[#d4d4d4] dc-l-ad"
                        >
                          {IMAGE_ASPECT_RATIOS.map((ratio) => (
                            <option key={ratio} value={ratio}>
                              {ratio} · {ASPECT_RATIO_LABELS[ratio]}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label={t("composer.imageFormat")}
                          value={parseOutputFormat(imageFormat)}
                          onChange={(e) =>
                            onImageFormatChange?.(parseOutputFormat(e.target.value))
                          }
                          title={t("composer.jpegHint")}
                          className="h-7 rounded-md border border-[#333333] bg-[#121212] px-1.5 text-[11px] text-[#d4d4d4] outline-none transition hover:border-[#4d4d4d] focus:border-[#d4d4d4] dc-l-ad"
                        >
                          {IMAGE_OUTPUT_FORMATS.map((format) => (
                            <option key={format} value={format}>
                              {OUTPUT_FORMAT_LABELS[format]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* File Attachments Preview with Thumbnails - Clickable */}
              {attachedFiles.length > 0 && (
                <div className="flex flex-wrap gap-2 px-2 pb-2">
                  {attachedFiles.map((file, index) => {
                    const isImage = file.type.startsWith('image/');
                    const preview = imagePreviews[index];
                    const ext = file.name.split('.').pop()?.toLowerCase();
                    
                    // Get color for file type
                    const getFileColor = () => {
                      if (['pdf'].includes(ext || '')) return 'bg-neutral-400/20 border-neutral-400/30';
                      if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'].includes(ext || '')) return 'bg-neutral-400/20 border-neutral-400/30';
                      if (['doc', 'docx'].includes(ext || '')) return 'bg-neutral-400/20 border-neutral-400/30';
                      if (['xls', 'xlsx', 'csv'].includes(ext || '')) return 'bg-neutral-400/20 border-neutral-400/30';
                      if (['js', 'jsx', 'ts', 'tsx', 'py', 'java', 'html', 'css', 'json'].includes(ext || '')) return 'bg-neutral-400/20 border-neutral-400/30';
                      return 'bg-gray-500/20 border-gray-500/30';
                    };
                    
                    // Get text color for file type
                    const getTextColor = () => {
                      if (['pdf'].includes(ext || '')) return 'text-neutral-400';
                      if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'].includes(ext || '')) return 'text-neutral-400';
                      if (['doc', 'docx'].includes(ext || '')) return 'text-neutral-400';
                      if (['xls', 'xlsx', 'csv'].includes(ext || '')) return 'text-neutral-400';
                      if (['js', 'jsx', 'ts', 'tsx', 'py', 'java', 'html', 'css', 'json'].includes(ext || '')) return 'text-neutral-400';
                      return 'text-gray-400';
                    };
                    
                    return (
                      <div
                        key={index}
                        className={`
                          flex items-center gap-2
                          ${getFileColor()}
                          border rounded-md px-2 py-1.5
                          text-sm text-[#d4d4d4]
                          max-w-[220px]
                          group
                          relative
                          cursor-pointer
                          hover:border-[#7a7a7a]
                          hover:bg-opacity-30
                          transition-all
                        `}
                        onClick={() => handleFileClick(file)}
                      >
                        {/* File Icon with Color */}
                        <div className="w-8 h-8 rounded flex items-center justify-center flex-shrink-0">
                          {/* eslint-disable @next/next/no-img-element -- local thumbnail rendered from an object URL */}
                          {isImage && preview ? (
                            <img 
                              src={preview} 
                              alt={file.name}
                              className="w-full h-full object-cover rounded"
                            />
                          ) : (
                            <div className={getTextColor()}>
                              {getFileIcon(file.name)}
                            </div>
                          )}
                          {/* eslint-enable @next/next/no-img-element */}
                        </div>
                        
                        <div className="flex-1 min-w-0">
                          <span className="truncate block text-xs">
                            {file.name}
                          </span>
                          <span className="text-[10px] text-[#9a9a9a]">
                            {formatFileSize(file.size)}
                          </span>
                        </div>
                        
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFile(index);
                          }}
                          className="
                            ml-1 p-0.5 rounded
                            hover:bg-[#333333]
                            transition
                            opacity-60 hover:opacity-100
                          "
                        >
                          <X size={14} className="text-[#9a9a9a]" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* File Upload Progress */}
              {isReadingFiles && (
                <div className="flex items-center gap-3 px-2 pb-2">
                  <div className="flex items-center gap-2">
                    <Loader2 size={16} className="animate-spin text-[#d4d4d4] dc-l-a" />
                    <span className="text-xs text-[#9a9a9a]">{t("composer.processingFiles")}</span>
                  </div>
                  <div className="flex-1 h-1 bg-[#242424] rounded-full overflow-hidden">
                    <div className="h-full w-2/3 bg-[#3a3a3a] dc-l-ab rounded-full animate-pulse" />
                  </div>
                </div>
              )}

              <textarea
                ref={textareaRef}
                value={message}
                onChange={handleMessageChange}
                onKeyDown={handleKeyDown}
                placeholder={
                  composerMode === "image"
                    ? t("composer.placeholderImage")
                    : composerMode === "deepSearch"
                      ? t("composer.placeholderResearch")
                      : composerMode === "document"
                        ? t("composer.placeholderDocument")
                        : attachedFiles.length > 0
                          ? t("composer.placeholderFiles")
                          : t("composer.placeholderDefault")
                }
                rows={1}
                className="
                  block
                  w-full
                  resize-none
                  overflow-y-auto
                  bg-transparent
                  px-2
                  py-2
                  text-[15px]
                  leading-6
                  text-[#f5f5f5]
                  caret-[#e5e5e5] dc-l-ac
                  outline-none
                  placeholder:text-[#7a7a7a]
                "
              />

              <div className="flex items-center gap-2">
                <div className="relative flex items-center gap-2">
                  <button
                    type="button"
                    ref={plusBtnRef}
                    onClick={togglePlusMenu}
                    className={`
                      dc-text-btn
                      flex
                      h-9
                      w-9
                      shrink-0
                      items-center
                      justify-center
                      rounded-full
                      transition-all
                      duration-150
                      active:scale-90
                      ${
                        plusMenuOpen
                          ? "bg-[#3a3a3a]/15 dc-l-at text-[#e5e5e5] dc-l-a"
                          : "text-[#9a9a9a] hover:bg-[#242424] hover:text-[#d4d4d4]"
                      }
                    `}
                    title={t("composer.add")}
                  >
                    <Plus size={19} strokeWidth={1.7} />
                  </button>
                  {modelSelector}
                  {plusMenuOpen && (
                    <div
                      className={`
                        dc-plus-menu
                        absolute
                        bottom-full
                        mb-3
                        left-0 origin-bottom-left
                        ${
                          flipToRight
                            ? ""
                            : "md:left-auto md:right-0 md:origin-bottom-right"
                        }
                        z-50
                        flex
                        min-w-[180px]
                        flex-col
                        gap-0.5
                        rounded-md
                        border
                        border-[#333333]
                        bg-[#121212]/95
                        p-1.5
                        shadow-[0_20px_50px_rgba(0, 0, 0, 0.7)]
                        ${
                          plusMenuClosing
                            ? "animate-out fade-out-0 zoom-out-95 duration-150 ease-in"
                            : "animate-in fade-in-0 zoom-in-95 duration-150 ease-out"
                        }
                      `}
                    >
                      <button
                        type="button"
                        onClick={openFileExplorer}
                        className="dc-plus-item flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left transition"
                        title={t("composer.addFilesHint")}
                      >
                        <span className="text-[12.5px] font-medium">{t("composer.addFiles")}</span>
                        <Paperclip size={15} className="dc-plus-icon shrink-0" />
                      </button>

                      <div
                        role="separator"
                        aria-orientation="horizontal"
                        className="my-0.5 h-px w-full bg-[#333333]"
                      />

                      {/* Tool modes. Mutually exclusive, so each row reads as a
                          radio rather than a toggle; the active one is
                          highlighted and also named above the chatbar. */}
                      {(["image", "deepSearch", "document"] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          role="menuitemradio"
                          aria-checked={composerMode === mode}
                          onClick={() => selectMode(mode)}
                          className={`
                            dc-plus-item
                            flex
                            w-full
                            items-center
                            justify-between
                            gap-2
                            rounded-md
                            px-3
                            py-2
                            text-left
                            transition
                            ${
                              composerMode === mode
                                ? "bg-[#3a3a3a]/15 dc-l-at text-[#e5e5e5] dc-l-a hover:bg-[#3a3a3a]/25 dc-l-ath hover:text-[#ffffff] dc-l-a"
                                : ""
                            }
                          `}
                          title={
                            mode === "image"
                              ? composerMode === "image"
                                ? t("composer.imageOn")
                                : t("composer.imageOff")
                              : mode === "deepSearch"
                                ? composerMode === "deepSearch"
                                  ? t("composer.deepSearchOn")
                                  : t("composer.modeDeepSearch")
                                : composerMode === "document"
                                  ? t("composer.documentOn")
                                  : t("composer.documentOff")
                          }
                        >
                          <span className="text-[12.5px] font-medium">
                            {t(MODE_LABEL_KEYS[mode])}
                          </span>
                          {mode === "image" ? (
                            <ImageIcon
                              size={15}
                              className={`dc-plus-icon shrink-0 ${composerMode === mode ? "text-[#e5e5e5] dc-l-a" : ""}`}
                            />
                          ) : mode === "document" ? (
                            <FileText
                              size={15}
                              className={`dc-plus-icon shrink-0 ${composerMode === mode ? "text-[#e5e5e5] dc-l-a" : ""}`}
                            />
                          ) : (
                            <Search
                              size={15}
                              className={`dc-plus-icon shrink-0 ${composerMode === mode ? "text-[#e5e5e5] dc-l-a" : ""}`}
                            />
                          )}
                        </button>
                      ))}

                      <div
                        role="separator"
                        aria-orientation="horizontal"
                        className="my-0.5 h-px w-full bg-[#333333]"
                      />

                      {/* Hidden in deep-search mode: that mode IS web search with
                          extra steps, so a separate on/off row next to it reads as
                          a separate, conflicting setting. */}
                      {composerMode !== "deepSearch" && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = !webSearch;
                          setWebSearch(next);
                        }}
                        className={`
                          dc-plus-item
                          relative
                          flex
                          w-full
                          items-center
                          justify-between
                          gap-2
                          rounded-md
                          px-3
                          py-2
                          text-left
                          transition
                          ${
                            webSearch
                              ? "bg-[#3a3a3a]/15 dc-l-at text-[#e5e5e5] dc-l-a hover:bg-[#3a3a3a]/25 dc-l-ath hover:text-[#ffffff] dc-l-a"
                              : ""
                          }
                        `}
                        title={
                          webSearch
                            ? t("composer.websitesOn")
                            : t("composer.websitesOff")
                        }
                      >
                        <span className="text-[12.5px] font-medium">
                          {webSearch ? t("composer.websitesOnLabel") : t("composer.websitesOffLabel")}
                        </span>
                        <Globe
                          size={15}
                          className={`dc-plus-icon shrink-0 ${webSearch ? "text-[#e5e5e5] dc-l-a" : ""}`}
                        />
                        {webSearch && (
                          <span className="absolute right-8 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-[#3a3a3a] dc-l-ab" />
                        )}
                      </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setVoiceLangOpen((o) => !o)}
                        className="dc-plus-item flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left transition"
                        title={t("composer.voiceLanguage")}
                      >
                        <span className="text-[12.5px] font-medium">
                          {t("composer.voiceLanguageLabel")}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="dc-plus-icon text-[11px]">{speechLang}</span>
                          <Languages size={15} className="dc-plus-icon shrink-0" />
                        </span>
                      </button>
                      {voiceLangOpen && (
                        <div className="max-h-[160px] overflow-y-auto rounded-md border border-[#333333] bg-[#242424] p-1">
                          {SPEECH_LANGUAGES.map((lang) => (
                            <button
                              key={lang}
                              type="button"
                              onClick={() => {
                                setSpeechLang(lang);
                                setVoiceLangOpen(false);
                              }}
                              className={`dc-plus-item relative flex w-full items-center justify-between rounded-md px-3 py-1.5 text-left transition ${
                                speechLang === lang
                                  ? "text-[#e5e5e5] dc-l-a"
                                  : "text-[#d4d4d4]"
                              }`}
                            >
                              <span className="text-[12px]">{lang}</span>
                              {speechLang === lang && (
                                <span className="h-1.5 w-1.5 rounded-full bg-[#3a3a3a] dc-l-ab" />
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex-1" />

                <button
                  type="button"
                  onClick={handleSizeToggle}
                  className="
                    dc-text-btn
                    mr-1
                    hidden
                    h-9
                    w-9
                    items-center
                    justify-center
                    rounded-md
                    text-[#9a9a9a]
                    transition
                    hover:bg-[#242424]
                    hover:text-[#d4d4d4]
                    md:flex
                  "
                  title={useWide ? t("composer.collapseWidth") : t("composer.expandWidth")}
                >
                  {useWide ? (
                    <Minimize2 size={17} strokeWidth={1.7} />
                  ) : (
                    <Maximize2 size={17} strokeWidth={1.7} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={toggleSpeech}
                  className={`
                    dc-text-btn
                    mr-1
                    flex
                    h-9
                    w-9
                    items-center
                    justify-center
                    rounded-md
                    transition
                    ${
                      isListening
                        ? "bg-[#3a3a3a]/15 text-[#f5f5f5] hover:bg-[#3a3a3a]/25 hover:text-[#e5e5e5]"
                        : "text-[#9a9a9a] hover:bg-[#242424] hover:text-[#d4d4d4]"
                    }
                  `}
                  title={isListening ? t("composer.stopVoice") : t("composer.startVoice")}
                >
                  <Mic
                    size={18}
                    strokeWidth={1.7}
                    className={isListening ? "animate-pulse" : ""}
                  />
                </button>

                {isLoading ? (
                  <button
                    type="button"
                    onClick={onStop}
                    className="
                      flex
                      h-9
                      w-9
                      items-center
                      justify-center
                      rounded-full
                      bg-[#3a3a3a]
                      text-white
                      transition
                      hover:bg-[#2f2f2f]
                      animate-pulse
                    "
                    title={t("composer.stop")}
                  >
                    <div className="h-3.5 w-3.5 bg-white rounded-sm" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={sendMessage}
                    disabled={!message.trim() && attachedFiles.length === 0}
                    className={`
                      dc-send-btn
                      flex
                      h-9
                      w-9
                      shrink-0
                      items-center
                      justify-center
                      rounded-full
                      transition-all
                      duration-150

                      ${
                        message.trim() || attachedFiles.length > 0
                          ? "bg-[#3a3a3a] dc-l-ab text-white shadow-[0_2px_10px_rgba(103, 103, 103, 0.45)] hover:bg-[#4a4a4a] dc-l-abh active:scale-90 active:bg-[#4a4a4a] dc-l-ab"
                          : "bg-[#242424] text-[#4d4d4d]"
                      }
                    `}
                    title={t("composer.send")}
                  >
                    <ArrowUp size={18} strokeWidth={2} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* File Preview Modal */}
        <FilePreviewModal
          file={previewFile}
          isOpen={isPreviewOpen}
          onClose={() => {
            setIsPreviewOpen(false);
            setPreviewFile(null);
          }}
        />
      </>
    );
  }
);

ChatInput.displayName = "ChatInput";

export default ChatInput;
// =========================================
// Shared file-classification helpers
// Used by the chat (file -> text extraction) and by the preview
// (which viewer to use), so both always agree on a file's type.
// =========================================

export type FileKind =
  | "pdf"
  | "image"
  | "video"
  | "audio"
  | "docx"
  | "doc"
  | "xlsx"
  | "xls"
  | "csv"
  | "code"
  | "text"
  | "binary";

// Browsers frequently report an empty `File.type` for less common formats
// (HEIC, AVIF, some drag-and-drop sources, files picked straight off disk).
// Without an extension fallback those uploads fell through to "binary" and the
// preview reported "Preview isn't available" instead of showing the image.
const IMAGE_EXTS = [
  "png",
  "jpg",
  "jpeg",
  "jfif",
  "gif",
  "webp",
  "avif",
  "bmp",
  "ico",
  "tif",
  "tiff",
  "svg",
  "heic",
  "heif",
];

const VIDEO_EXTS = ["mp4", "webm", "mov", "m4v", "ogv", "avi", "mkv"];

const AUDIO_EXTS = ["mp3", "wav", "ogg", "oga", "m4a", "aac", "flac", "opus"];

const CODE_EXTS = [
  "js",
  "jsx",
  "ts",
  "tsx",
  "py",
  "java",
  "html",
  "css",
  "json",
  "xml",
  "go",
  "rs",
  "sql",
  "sh",
  "yml",
  "yaml",
];

const TEXT_EXTS = ["txt", "md", "rtf", "log"];

export function classifyFile(file: File): FileKind {
  const mime = (file.type || "").toLowerCase();
  const ext = file.name.split(".").pop()?.toLowerCase() || "";

  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (mime.startsWith("image/") || IMAGE_EXTS.includes(ext)) return "image";
  if (mime.startsWith("video/") || VIDEO_EXTS.includes(ext)) return "video";
  if (mime.startsWith("audio/") || AUDIO_EXTS.includes(ext)) return "audio";
  if (
    mime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    ext === "docx"
  )
    return "docx";
  if (ext === "doc" || mime === "application/msword") return "doc";
  if (
    mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    ext === "xlsx"
  )
    return "xlsx";
  if (ext === "xls" || mime === "application/vnd.ms-excel") return "xls";
  if (mime === "text/csv" || ext === "csv") return "csv";
  if (CODE_EXTS.includes(ext)) return "code";
  if (mime.startsWith("text/") || TEXT_EXTS.includes(ext)) return "text";
  return "binary";
}

export const FILE_META: Record<FileKind, { label: string; color: string }> = {
  pdf: { label: "PDF document", color: "text-neutral-400" },
  image: { label: "Image", color: "text-neutral-400" },
  video: { label: "Video", color: "text-neutral-400" },
  audio: { label: "Audio", color: "text-neutral-400" },
  docx: { label: "Word document", color: "text-neutral-400" },
  doc: { label: "Word document", color: "text-neutral-400" },
  xlsx: { label: "Excel spreadsheet", color: "text-neutral-400" },
  xls: { label: "Excel spreadsheet", color: "text-neutral-400" },
  csv: { label: "Spreadsheet (CSV)", color: "text-neutral-400" },
  code: { label: "Code", color: "text-neutral-400" },
  text: { label: "Text file", color: "text-gray-400" },
  binary: { label: "File", color: "text-gray-400" },
};

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else if (c !== "\r") {
      field += c;
    }
  }
  row.push(field);
  if (row.length > 1 || row[0] !== "") rows.push(row);
  return rows;
}

export function getDomain(url: string): string {
  try {
    return new URL(url).hostname.replace("www.", "");
  } catch {
    return url;
  }
}

export function getFavicon(url: string): string | null {
  try {
    const parsed = new URL(url);
    return `https://www.google.com/s2/favicons?domain=${parsed.hostname}&sz=64`;
  } catch {
    return null;
  }
}

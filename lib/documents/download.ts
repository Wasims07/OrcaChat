import type { GeneratedDocument } from "./artifact";
import { sanitizeFilenameBase, stripFilenameExtension } from "./artifact";
import type { DocumentTypeId } from "./catalog";

/* =========================================
   GENERATED DOCUMENT DOWNLOAD
   =========================================
   Shares the writers with chat export, but the payload is a single document
   rather than a transcript. The heavy libraries are imported on demand so the
   composer never pays for them.
   ========================================= */

export type DocumentFormat = "pdf" | "docx";

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Delivers a generated document as a real file: `pdf` writes the bytes of a
 * .pdf, `docx` the bytes of a .docx.
 *
 * `name` is the user-editable stem shown in the card. It is sanitised here so
 * typing a slash or a colon cannot produce a broken download.
 */
export async function downloadGeneratedDocument(
  document: GeneratedDocument,
  format: DocumentFormat,
  options: { name?: string; when?: Date } = {}
): Promise<string> {
  const stem = sanitizeFilenameBase(stripFilenameExtension(options.name ?? document.title));
  const filename = `${stem || "document"}.${format}`;

  if (format === "pdf") {
    const { chatToPdfBlob } = await import("@/lib/export/pdfFile");
    triggerDownload(await chatToPdfBlob(document.asChat, { document: true }), filename);
    return filename;
  }

  const { chatToDocxBlob } = await import("@/lib/export/docx");
  triggerDownload(await chatToDocxBlob(document.asChat, { document: true }), filename);
  return filename;
}

export type { DocumentTypeId, GeneratedDocument };

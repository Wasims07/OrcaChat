import { getDocumentType, type DocumentTypeId } from "./catalog";
import type { ExportChat, ExportMessage } from "@/lib/export/model";

/* =========================================
   GENERATED DOCUMENT ARTIFACT
   =========================================
   A generated document is a single assistant reply, not a conversation. This
   wraps one into the shape the existing writers expect so the PDF and DOCX
   output is a clean document — title, body, no "You:"/"Assistant:" scaffolding
   and no chat history.
   ========================================= */

/** The first `# heading`, which is how the model is told to title a document. */
export function extractDocumentTitle(markdown: string, fallback = "Document"): string {
  const match = /^[ \t]{0,3}#[ \t]+(.+?)[ \t]*#*[ \t]*$/m.exec(markdown);
  if (!match) return fallback;

  const title = match[1]
    .replace(/[*_`~[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  return title.length > 0 && title.length <= 120 ? title : fallback;
}

/**
 * The first ATX H1 line, plus any blank lines directly after it.
 *
 * Deliberately written without the `m` flag and applied via `exec` + slice:
 * a `m`-flagged `^` also matches mid-document, so "Intro\n\n# Later" would lose
 * its real heading, and a lazy group without a `$` anchor stops after the first
 * character and leaves "itle" behind. The lookbehind keeps the match starting at
 * the "#" so the paragraph break before a mid-document heading survives.
 */
const FIRST_H1_LINE = /(?:^|(?<=\n))[ \t]{0,3}#[ \t]+[^\r\n]*[ \t]*#*[ \t]*(?:\r?\n[ \t]*)*/;

/** The document body with the title heading removed — it becomes the page title. */
export function stripTitleHeading(markdown: string): string {
  const match = FIRST_H1_LINE.exec(markdown);
  if (!match) return markdown;
  return markdown.slice(0, match.index) + markdown.slice(match.index + match[0].length);
}

export type GeneratedDocument = {
  type: DocumentTypeId;
  /** Title for the page heading and the filename. */
  title: string;
  /** Body markdown, without the title line. */
  body: string;
  /** The document rendered as a single-turn chat for the export writers. */
  asChat: ExportChat;
};

export function toGeneratedDocument(options: {
  type: DocumentTypeId;
  markdown: string;
  /** Overrides the title taken from the first heading. */
  title?: string;
  createdAt?: string;
}): GeneratedDocument {
  const { type, markdown, createdAt } = options;
  const headingTitle = extractDocumentTitle(markdown, "");
  const title = options.title?.trim() || headingTitle || getDocumentType(type).noun;

  const message: ExportMessage = {
    role: "assistant",
    // The title is re-added as the document's own heading so the writers
    // produce a titled document without this module special-casing them.
    content: [`# ${title}`, stripTitleHeading(markdown)].join("\n").trim(),
  };

  return {
    type,
    title,
    body: markdown,
    asChat: { title, createdAt, messages: [message] },
  };
}

/** Strips characters a filesystem will reject, and caps the length. */
export function sanitizeFilenameBase(name: string): string {
  return (name || "")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
    .replace(/[. ]+$/, "");
}

/** Drops a trailing extension so the editable name field shows just the stem. */
export function stripFilenameExtension(name: string): string {
  return name.replace(/\.(pdf|docx|xlsx)$/i, "");
}

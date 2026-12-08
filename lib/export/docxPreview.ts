import mammoth from "mammoth";

import { chatToDocxBlob } from "./docx";
import type { ExportChat } from "./model";

/**
 * Reads a generated .docx back to HTML.
 *
 * This is what the DOCX row of the preview shows. The point of going through
 * the file rather than reusing the print HTML is that the preview and the
 * download then cannot disagree: if the writer ever drops a block or mangles
 * nesting, the preview shows exactly what Word will show.
 *
 * mammoth ships two builds. The browser one reads `{ arrayBuffer }`, the Node
 * one reads `{ buffer }`. Passing both is harmless — each build picks the field
 * it knows — so the same call works in the browser and under test, instead of
 * depending on the bundler resolving the `browser` field correctly.
 */
function mammothInput(arrayBuffer: ArrayBuffer): { arrayBuffer: ArrayBuffer; buffer?: unknown } {
  const nodeBuffer = (globalThis as { Buffer?: { from(input: ArrayBuffer): unknown } }).Buffer;
  return nodeBuffer
    ? { arrayBuffer, buffer: nodeBuffer.from(arrayBuffer) }
    : { arrayBuffer };
}

/**
 * Teaches mammoth the two named styles our writer uses that it has no default
 * mapping for. Without these it reports "Unrecognised paragraph style" and
 * renders both as plain text, so a quotation or a code block would look
 * noticeably worse in the preview than in Word. Custom entries are matched
 * before mammoth's defaults, which stay in effect for everything else.
 */
const PREVIEW_STYLE_MAP = [
  "p[style-name='Quote'] => blockquote:fresh",
  "p[style-name='Source Code'] => pre:fresh",
  // Mammoth's defaults carry bold, italic and strike but not underline, so a
  // word underlined with the preview's Underline tool came back as plain text
  // and looked like the tool had done nothing.
  "u => u",
].join("\n");

/** The glyphs a checkbox can appear as: numeric entities or the literal chars. */
const CHECKED = /&#9745;|&#9746;|☑|☒/;
const UNCHECKED = /&#9744;|☐/;

/**
 * Normalises mammoth's HTML to the shape the print preview produces.
 *
 * The two read paths do not agree by default: mammoth wraps every table cell
 * and every checkbox row in its own paragraph, so the same edit-back converter
 * would shred a table and leave a stray symbol where a task list was. The page
 * is reshaped here so one converter handles both rows — and so both rows look
 * the same, which is what the two side-by-side buttons imply.
 */
function normalize(html: string): string {
  return html
    // A cell holds exactly one paragraph, written by our own table writer.
    .replace(/<t([hd])>(\s*)<p>([\s\S]*?)<\/p>(\s*)<\/t\1>/g, "<t$1>$2$3$4</t$1>")
    // A task item is a plain paragraph opening with a checkbox glyph in the
    // file; give it the markup a task list needs in order to be recognised.
    // The glyph is matched as written in the file, not as it looks here.
    .replace(
      new RegExp(`<p>(\\s*)(${CHECKED.source}|${UNCHECKED.source})\\s*([\\s\\S]*?)</p>`, "g"),
      (match: string, _space: string, glyph: string, text: string) => {
        const checked = CHECKED.test(glyph) ? " checked" : "";
        return `<ul><li><input type="checkbox"${checked} disabled> ${text.trim()}</li></ul>`;
      }
    );
}

/**
 * Builds the document, then converts that exact file back to HTML.
 *
 * The result is the page shown for the DOCX row and the input to
 * `previewHtmlToMarkdown` when that page has been edited.
 */
export async function docxToPreviewHtml(chat: ExportChat, options: { document?: boolean } = {}): Promise<string> {
  const blob = await chatToDocxBlob(chat, options);
  const { value } = await mammoth.convertToHtml(mammothInput(await blob.arrayBuffer()), {
    styleMap: PREVIEW_STYLE_MAP,
  });
  return normalize(value);
}

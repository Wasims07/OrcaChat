import { extractDocumentTitle } from "./artifact";
import type { DocumentSpec } from "./schema";

export function markdownToSpec(markdown: string, format: "pdf" | "docx", theme = "professional"): DocumentSpec {
  let docContent = markdown;
  const fenceMatch = markdown.match(/```(?:markdown|md)\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    docContent = fenceMatch[1].trim();
  } else {
    docContent = markdown.replace(/\[\d+\]/g, "");
    const tipIdx = docContent.search(/\n#+\s*(customization|tips|notes|advice)/i);
    if (tipIdx > 0) docContent = docContent.slice(0, tipIdx).trim();
  }
  const title = extractDocumentTitle(docContent, "Document");
  const blocks: any[] = [];
  const lines = docContent.split("\n");
  let bulletBuf: string[] = [];
  const flushBullets = () => { if (bulletBuf.length) { blocks.push({ type: "bullet_list", items: bulletBuf }); bulletBuf = []; } };
  for (const line of lines) {
    const h = line.match(/^(#{1,3})\s+(.+)$/);
    if (h) { flushBullets(); blocks.push({ type: "heading", level: h[1].length, text: h[2].trim() }); continue; }
    const b = line.match(/^[-*]\s+(.+)$/);
    if (b) { bulletBuf.push(b[1].trim()); continue; }
    if (line.trim() === "") { flushBullets(); continue; }
    flushBullets();
    // Parse inline bold **text**
    const runs: any[] = [];
    const parts = line.trim().split(/(\*\*[^*]+\*\*)/g);
    for (const p of parts) {
      if (!p) continue;
      const m = p.match(/^\*\*(.+)\*\*$/);
      if (m) runs.push({ text: m[1], bold: true });
      else runs.push({ text: p });
    }
    blocks.push({ type: "paragraph", runs });
  }
  flushBullets();
  if (blocks.length === 0) blocks.push({ type: "paragraph", runs: [{ text: docContent }] });
  return {
    format,
    filename: title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "document",
    title,
    theme,
    blocks,
  } as DocumentSpec;
}
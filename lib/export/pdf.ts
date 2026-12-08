import { jsPDF } from "jspdf";
import { buildExportDocument, type Block, type ExportChat, type InlineRun, type ListItem } from "./model";

const MM_PER_INCH = 25.4;
const PAGE_WIDTH_MM = 8.5 * MM_PER_INCH;
const PAGE_HEIGHT_MM = 11 * MM_PER_INCH;
const MARGIN_MM = 22.86;
const CONTENT_WIDTH_MM = PAGE_WIDTH_MM - MARGIN_MM * 2;
const LINE_HEIGHT_MM = 5.5;
const FONT_SIZE_PT = 11;
const FONT_SIZE_MM = FONT_SIZE_PT * 0.352778;

const COLOR = {
  text: [25, 25, 25] as [number, number, number],
  textLight: [87, 96, 106] as [number, number, number],
  textMuted: [139, 148, 158] as [number, number, number],
  heading: [17, 24, 39] as [number, number, number],
  accent: [59, 130, 246] as [number, number, number],
  accentDark: [29, 78, 216] as [number, number, number],
  codeBg: [246, 248, 250] as [number, number, number],
  codeBorder: [208, 215, 222] as [number, number, number],
  codeText: [207, 34, 46] as [number, number, number],
  quoteBorder: [139, 148, 158] as [number, number, number],
  quoteText: [68, 68, 68] as [number, number, number],
  tableHeaderBg: [236, 239, 241] as [number, number, number],
  tableBorder: [200, 200, 200] as [number, number, number],
  tableStripe: [248, 249, 250] as [number, number, number],
  divider: [200, 200, 200] as [number, number, number],
  coverBg: [15, 23, 42] as [number, number, number],
  coverText: [255, 255, 255] as [number, number, number],
  coverMuted: [148, 163, 184] as [number, number, number],
  link: [11, 87, 208] as [number, number, number],
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function runsToText(runs: InlineRun[]): string {
  return runs.map((r) => r.text).join("");
}

function runsToStyledText(runs: InlineRun[]): { text: string; styles: ("bold" | "italic" | "underline" | "strikethrough" | "code")[] }[] {
  return runs.map((run) => ({
    text: run.text,
    styles: [
      run.bold && "bold",
      run.italic && "italic",
      run.underline && "underline",
      run.strike && "strikethrough",
      run.code && "code",
    ].filter(Boolean) as ("bold" | "italic" | "underline" | "strikethrough" | "code")[],
  }));
}

function checkPageBreak(doc: jsPDF, y: number, needed: number): number {
  if (y + needed > PAGE_HEIGHT_MM - MARGIN_MM) {
    doc.addPage();
    return MARGIN_MM;
  }
  return y;
}

function setStyle(doc: jsPDF, styles: ("bold" | "italic" | "underline" | "strikethrough" | "code")[], baseFont = "helvetica"): void {
  const fontStyle = styles.includes("bold") && styles.includes("italic") ? "bolditalic" :
    styles.includes("bold") ? "bold" : styles.includes("italic") ? "italic" : "normal";
  doc.setFont(baseFont, fontStyle);
}

function writeText(doc: jsPDF, x: number, y: number, text: string, styles: ("bold" | "italic" | "underline" | "strikethrough" | "code")[] = [], options: { fontSize?: number; color?: [number, number, number]; maxWidth?: number; baseFont?: string } = {}): number {
  const { fontSize = FONT_SIZE_PT, color = COLOR.text, maxWidth = CONTENT_WIDTH_MM, baseFont = "helvetica" } = options;
  doc.setFontSize(fontSize);
  doc.setTextColor(...color);
  setStyle(doc, styles, baseFont);

  const lines = doc.splitTextToSize(text, maxWidth);
  doc.text(lines, x, y);

  if (styles.includes("underline") || styles.includes("strikethrough")) {
    const lineY = y + (fontSize * 0.352778) * 0.3;
    doc.setDrawColor(...color);
    doc.setLineWidth(0.2);
    lines.forEach((line: string, i: number) => {
      const w = doc.getTextWidth(line);
      const lineYPos = lineY + i * (fontSize * 0.352778) * 1.2;
      if (styles.includes("underline")) doc.line(x, lineYPos, x + w, lineYPos);
      if (styles.includes("strikethrough")) doc.line(x, lineYPos - (fontSize * 0.352778) * 0.4, x + w, lineYPos - (fontSize * 0.352778) * 0.4);
    });
  }

  return y + lines.length * (fontSize * 0.352778) * 1.2;
}

function writeMixedText(doc: jsPDF, x: number, y: number, parts: { text: string; styles: ("bold" | "italic" | "underline" | "strikethrough" | "code")[] }[], options: { fontSize?: number; color?: [number, number, number]; maxWidth?: number; baseFont?: string } = {}): number {
  let currentX = x;
  let maxY = y;
  const { fontSize = FONT_SIZE_PT, color = COLOR.text, maxWidth = CONTENT_WIDTH_MM, baseFont = "helvetica" } = options;

  for (const part of parts) {
    if (currentX + doc.getTextWidth(part.text) > x + maxWidth && currentX > x) {
      currentX = x;
      y = maxY;
    }

    y = checkPageBreak(doc, y, fontSize * 0.352778 * 1.5);
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);
    setStyle(doc, part.styles, part.styles.includes("code") ? "courier" : baseFont);

    const lines = doc.splitTextToSize(part.text, x + maxWidth - currentX);
    doc.text(lines, currentX, y);

    if (part.styles.includes("underline") || part.styles.includes("strikethrough")) {
      const lineY = y + (fontSize * 0.352778) * 0.3;
      doc.setDrawColor(...color);
      doc.setLineWidth(0.2);
      lines.forEach((line: string, i: number) => {
        const w = doc.getTextWidth(line);
        const lineYPos = lineY + i * (fontSize * 0.352778) * 1.2;
        if (part.styles.includes("underline")) doc.line(currentX, lineYPos, currentX + w, lineYPos);
        if (part.styles.includes("strikethrough")) doc.line(currentX, lineYPos - (fontSize * 0.352778) * 0.4, currentX + w, lineYPos - (fontSize * 0.352778) * 0.4);
      });
    }

    const lineHeight = lines.length * (fontSize * 0.352778) * 1.2;
    currentX += doc.getTextWidth(lines[lines.length - 1]);
    maxY = Math.max(maxY, y + lineHeight);
  }

  return maxY;
}

function listChildrenToPdf(doc: jsPDF, x: number, y: number, children: ListItem[] | undefined, indent: number, ordered: boolean, start: number, fontSize = FONT_SIZE_PT): number {
  if (!children?.length) return y;
  let counter = start;
  for (const child of children) {
    y = checkPageBreak(doc, y, fontSize * 0.352778 * 2);
    const bullet = ordered ? `${counter}. ` : "\u2022 ";
    const bulletWidth = doc.getTextWidth(bullet);
    y = writeMixedText(doc, x + indent, y, [{ text: bullet, styles: [] }, ...runsToStyledText(child.runs)], { fontSize, maxWidth: CONTENT_WIDTH_MM - indent - bulletWidth });
    y += 2;
    counter++;
    y = listChildrenToPdf(doc, x, y, child.children, indent + 6, ordered, 1, fontSize);
  }
  return y;
}

function blockToPdf(doc: jsPDF, x: number, y: number, block: Block, headingShift = 1, fontSize = FONT_SIZE_PT): number {
  const headingSizes = [22, 18, 15, 13, 12, 11];

  switch (block.kind) {
    case "heading": {
      y = checkPageBreak(doc, y, headingSizes[block.level - 1] * 0.352778 * 2);
      const size = headingSizes[Math.min(5, block.level + headingShift - 1)];
      y = writeMixedText(doc, x, y, runsToStyledText(block.runs), { fontSize: size, color: COLOR.heading });
      y += 4;
      break;
    }
    case "paragraph": {
      y = checkPageBreak(doc, y, fontSize * 0.352778 * 2);
      y = writeMixedText(doc, x, y, runsToStyledText(block.runs), { fontSize });
      y += 3;
      break;
    }
    case "list": {
      y = checkPageBreak(doc, y, fontSize * 0.352778 * 2);
      y = listChildrenToPdf(doc, x, y, block.items, 6, block.ordered, block.start ?? 1, fontSize);
      y += 3;
      break;
    }
    case "task": {
      y = checkPageBreak(doc, y, fontSize * 0.352778 * 2);
      for (const item of block.items) {
        y = checkPageBreak(doc, y, fontSize * 0.352778 * 2);
        const checkbox = item.checked ? "\u2611 " : "\u2610 ";
        y = writeMixedText(doc, x + 6, y, [{ text: checkbox, styles: [] }, ...runsToStyledText(item.runs)], { fontSize, maxWidth: CONTENT_WIDTH_MM - 12 });
        y += 2;
        y = listChildrenToPdf(doc, x, y, item.children, 12, false, 1, fontSize);
      }
      y += 3;
      break;
    }
    case "code": {
      y = checkPageBreak(doc, y, 30);
      doc.setFillColor(...COLOR.codeBg);
      doc.setDrawColor(...COLOR.codeBorder);
      doc.setLineWidth(0.3);
      const codeLines = block.text.replace(/\n$/, "").split("\n");
      const lineH = 4.5;
      const blockHeight = codeLines.length * lineH + 8;
      y = checkPageBreak(doc, y, blockHeight);
      doc.roundedRect(x, y - 3, CONTENT_WIDTH_MM, blockHeight, 2, 2, "FD");
      doc.setFont("courier", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...COLOR.codeText);
      codeLines.forEach((line, i) => {
        doc.text(line, x + 4, y + 4 + i * lineH);
      });
      y += blockHeight + 4;
      break;
    }
    case "table": {
      y = checkPageBreak(doc, y, 30);
      const colCount = Math.max(block.header.length, ...block.rows.map((r) => r.length), 1);
      const colWidth = CONTENT_WIDTH_MM / colCount;
      const rowH = 7;
      const headerH = rowH;

      y = checkPageBreak(doc, y, headerH + block.rows.length * rowH + 4);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setFillColor(...COLOR.tableHeaderBg);
      doc.rect(x, y - 3, CONTENT_WIDTH_MM, headerH, "F");
      doc.setDrawColor(...COLOR.tableBorder);
      doc.setLineWidth(0.2);

      block.header.forEach((cell, i) => {
        doc.rect(x + i * colWidth, y - 3, colWidth, headerH);
        const text = runsToText(cell);
        doc.text(text, x + i * colWidth + 2, y + 2, { maxWidth: colWidth - 4 });
      });

      y += headerH;
      doc.setFont("helvetica", "normal");

      block.rows.forEach((row, ri) => {
        if (ri % 2 === 0) {
          doc.setFillColor(...COLOR.tableStripe);
          doc.rect(x, y - 3, CONTENT_WIDTH_MM, rowH, "F");
        }
        row.forEach((cell, i) => {
          doc.rect(x + i * colWidth, y - 3, colWidth, rowH);
          const text = runsToText(cell);
          doc.text(text, x + i * colWidth + 2, y + 2, { maxWidth: colWidth - 4 });
        });
        y += rowH;
      });
      y += 4;
      break;
    }
    case "quote": {
      y = checkPageBreak(doc, y, fontSize * 0.352778 * 3);
      doc.setDrawColor(...COLOR.quoteBorder);
      doc.setLineWidth(0.8);
      const quoteY = y;
      const quoteText = runsToText(block.runs);
      const lines = doc.splitTextToSize(quoteText, CONTENT_WIDTH_MM - 8);
      const quoteH = lines.length * (fontSize * 0.352778) * 1.2 + 4;
      doc.line(x, quoteY, x, quoteY + quoteH);
      doc.setFont("helvetica", "italic");
      doc.setFontSize(fontSize);
      doc.setTextColor(...COLOR.quoteText);
      doc.text(lines, x + 4, y + 2);
      y += quoteH + 4;
      break;
    }
    case "image": {
      y = checkPageBreak(doc, y, 80);
      try {
        const match = /^data:image\/(png|jpeg|jpg|gif|webp|bmp);base64,(.+)$/i.exec(block.dataUrl);
        if (match) {
          const type = match[1].toLowerCase() === "jpeg" ? "JPEG" : match[1].toUpperCase();
          const imgData = match[2];
          const imgProps = doc.getImageProperties(imgData);
          const imgWidth = Math.min(CONTENT_WIDTH_MM, 100);
          const imgHeight = (imgProps.height * imgWidth) / imgProps.width;
          y = checkPageBreak(doc, y, imgHeight + 10);
          doc.addImage(imgData, type, x + (CONTENT_WIDTH_MM - imgWidth) / 2, y, imgWidth, imgHeight);
          y += imgHeight + 4;
          doc.setFontSize(8);
          doc.setTextColor(...COLOR.textMuted);
          doc.text(block.prompt, PAGE_WIDTH_MM / 2, y, { align: "center" });
          y += 6;
        }
      } catch {
        doc.setFontSize(8);
        doc.setTextColor(150, 0, 0);
        doc.text("[Image could not be rendered]", x, y);
        y += 6;
      }
      break;
    }
    case "divider": {
      y = checkPageBreak(doc, y, 6);
      doc.setDrawColor(...COLOR.divider);
      doc.setLineWidth(0.4);
      doc.line(x, y, x + CONTENT_WIDTH_MM, y);
      y += 8;
      break;
    }
  }
  return y;
}

function sourcesToPdf(doc: jsPDF, x: number, y: number, sources: { title: string; url: string }[], fontSize = FONT_SIZE_PT): number {
  if (!sources.length) return y;
  y = checkPageBreak(doc, y, 20);
  doc.setFontSize(fontSize);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...COLOR.textLight);
  doc.text("Sources", x, y);
  y += 6;
  sources.forEach((s, i) => {
    y = checkPageBreak(doc, y, fontSize * 0.352778 * 2);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...COLOR.link);
    doc.text(`${i + 1}. ${s.title || s.url}`, x, y);
    doc.setFontSize(8);
    doc.setTextColor(...COLOR.textMuted);
    doc.text(s.url, x, y + 4);
    y += 10;
  });
  return y;
}

function addCoverPage(doc: jsPDF, title: string, meta: string[]): void {
  doc.setFillColor(...COLOR.coverBg);
  doc.rect(0, 0, PAGE_WIDTH_MM, PAGE_HEIGHT_MM, "F");

  doc.setTextColor(...COLOR.coverText);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(36);
  const titleLines = doc.splitTextToSize(title, CONTENT_WIDTH_MM);
  doc.text(titleLines, MARGIN_MM, PAGE_HEIGHT_MM / 2 - 20);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.setTextColor(...COLOR.coverMuted);
  doc.text(meta.join("  \u2022  "), MARGIN_MM, PAGE_HEIGHT_MM / 2 + 30);

  doc.setFontSize(10);
  doc.setTextColor(...COLOR.coverMuted);
  doc.text("Generated by OrcaChat", MARGIN_MM, PAGE_HEIGHT_MM - MARGIN_MM);
}

function addPageNumbers(doc: jsPDF): void {
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...COLOR.textMuted);
    doc.text(`Page ${i} of ${totalPages}`, PAGE_WIDTH_MM / 2, PAGE_HEIGHT_MM - 10, { align: "center" });
  }
}

function addWhiteBackground(doc: jsPDF): void {
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, PAGE_WIDTH_MM, PAGE_HEIGHT_MM, "F");
  }
}

export function buildChatPdf(chat: ExportChat, options: { document?: boolean } = {}): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "letter" });
  const exportDoc = buildExportDocument(chat);
  const asDocument = options.document === true;
  const headingShift = asDocument ? 0 : 1;

  const meta: string[] = [];
  if (exportDoc.createdAt) meta.push(new Date(exportDoc.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }));
  meta.push(`${exportDoc.turns.length} message${exportDoc.turns.length === 1 ? "" : "s"}`);

  if (asDocument) {
    addCoverPage(doc, exportDoc.title, meta);
    doc.addPage();
  }

  addWhiteBackground(doc);

  let y = MARGIN_MM;
  const x = MARGIN_MM;

  if (!asDocument) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(24);
    doc.setTextColor(...COLOR.heading);
    const titleLines = doc.splitTextToSize(exportDoc.title, CONTENT_WIDTH_MM);
    doc.text(titleLines, x, y);
    y += titleLines.length * 8 + 4;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...COLOR.textMuted);
    doc.text(meta.join("  \u2022  "), x, y);
    y += 8;

    doc.setDrawColor(...COLOR.heading);
    doc.setLineWidth(0.8);
    doc.line(x, y, x + CONTENT_WIDTH_MM, y);
    y += 12;
  }

  exportDoc.turns.forEach((turn, index) => {
    if (index > 0 && !asDocument) {
      y = checkPageBreak(doc, y, 20);
      y += 10;
    }

    if (!asDocument) {
      y = checkPageBreak(doc, y, 15);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(...COLOR.textLight);
      doc.text(turn.role === "user" ? "You" : "Assistant", x, y);
      doc.setDrawColor(...COLOR.divider);
      doc.setLineWidth(0.3);
      doc.line(x, y + 1, x + CONTENT_WIDTH_MM, y + 1);
      y += 8;
    }

    turn.blocks.forEach((block) => {
      y = blockToPdf(doc, x, y, block, headingShift);
    });

    y = sourcesToPdf(doc, x, y, turn.sources);
  });

  addPageNumbers(doc);

  return doc;
}

export function chatToPdfBlob(chat: ExportChat, options: { document?: boolean } = {}): Blob {
  const pdf = buildChatPdf(chat, options);
  return new Blob([pdf.output("arraybuffer")], { type: "application/pdf" });
}

export function downloadChatPdf(chat: ExportChat, options: { document?: boolean } = {}, filename?: string): void {
  const exportDoc = buildExportDocument(chat);
  const pdf = buildChatPdf(chat, options);
  pdf.save(filename || `${exportDoc.title.replace(/[\\/:*?"<>|]/g, "_")}.pdf`);
}

const STYLES = `
  @page { size: A4; margin: 20mm 18mm; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0;
    background: #0a0a0a; color: #111111;
    font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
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
    overflow: hidden;
    page-break-after: always;
    break-after: page;
  }
  .page:last-child { page-break-after: auto; break-after: auto; margin-bottom: 0; }
  header.doc { border-bottom: 2px solid #111111; padding-bottom: 10px; margin-bottom: 22px; }
  h1.doc { font-size: 20pt; margin: 0 0 4px; }
  p.meta { margin: 0; font-size: 9.5pt; color: #555555; }
  section.turn { margin: 0 0 26px; }
  h2.role {
    font-size: 11pt; text-transform: uppercase; letter-spacing: 0.06em;
    color: #333333; border-bottom: 1px solid #bbbbbb; padding-bottom: 4px; margin: 0 0 12px;
  }
  h1, h2, h3, h4, h5, h6 { break-after: avoid; page-break-after: avoid; margin: 18px 0 8px; line-height: 1.3; }
  p { margin: 0 0 10px; }
  ul, ol { margin: 0 0 10px; padding-left: 22px; }
  li { margin-bottom: 4px; }
  code {
    font-family: "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
    font-size: 0.92em; background: #eeeeee; padding: 1px 4px; border-radius: 3px;
  }
  pre {
    background: #f5f5f5; border: 1px solid #d4d4d4; border-radius: 4px;
    padding: 10px 12px; margin: 0 0 12px; white-space: pre-wrap; word-break: break-word;
    font-size: 9.5pt; line-height: 1.45; break-inside: avoid; page-break-inside: avoid;
  }
  pre code { background: none; padding: 0; font-size: 1em; }
  blockquote {
    margin: 0 0 12px; padding: 2px 0 2px 12px; border-left: 3px solid #999999; color: #444444;
  }
  table { border-collapse: collapse; width: 100%; margin: 0 0 14px; font-size: 10pt; }
  th, td { border: 1px solid #bbbbbb; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #eeeeee; }
  tr, img { break-inside: avoid; page-break-inside: avoid; }
  img { max-width: 100%; height: auto; display: block; margin: 0 auto 6px; }
  figure { margin: 0 0 14px; text-align: center; break-inside: avoid; }
  figcaption { font-size: 9.5pt; color: #555555; font-style: italic; }
  hr { border: 0; border-top: 1px solid #cccccc; margin: 16px 0; }
  .sources { margin-top: 14px; font-size: 9.5pt; }
  .sources h3 { font-size: 9.5pt; text-transform: uppercase; letter-spacing: 0.05em; color: #555555; margin: 0 0 6px; }
  .sources ol { padding-left: 20px; margin: 0; }
  .sources li { margin-bottom: 3px; }
  a { color: #555555; text-decoration: underline; }
`;

const PAGINATION_SCRIPT = `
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

const DOCUMENT_SCREEN_STYLES = `
  @media print { body { padding: 0; } }
`;

function runsToHtml(runs: InlineRun[]): string {
  return runs
    .map((run) => {
      let html = escapeHtml(run.text).replace(/\n/g, "<br />");
      if (run.code) html = `<code>${html}</code>`;
      if (run.bold) html = `<strong>${html}</strong>`;
      if (run.italic) html = `<em>${html}</em>`;
      if (run.strike) html = `<s>${html}</s>`;
      if (run.underline) html = `<u>${html}</u>`;
      if (run.href) html = `<a href="${escapeHtml(run.href)}">${html}</a>`;
      return html;
    })
    .join("");
}

function listChildrenToHtml(children: ListItem[] | undefined): string {
  if (!children?.length) return "";
  return `<ul>${children.map((child) => `<li>${runsToHtml(child.runs)}${listChildrenToHtml(child.children)}</li>`).join("")}</ul>`;
}

function blockToHtml(block: Block, headingShift = 1): string {
  switch (block.kind) {
    case "heading": {
      const level = Math.min(6, Math.max(1, block.level + headingShift));
      return `<h${level}>${runsToHtml(block.runs)}</h${level}>`;
    }
    case "paragraph":
      return `<p>${runsToHtml(block.runs)}</p>`;
    case "list": {
      const tag = block.ordered ? "ol" : "ul";
      const start = block.ordered && block.start && block.start !== 1 ? ` start="${block.start}"` : "";
      return `<${tag}${start}>${block.items.map((item) => `<li>${runsToHtml(item.runs)}${listChildrenToHtml(item.children)}</li>`).join("")}</${tag}>`;
    }
    case "task":
      // Emits the same `<input type="checkbox">` markup the DOCX preview already
      // produces (see docxPreview.ts `normalize`), rather than a bare ☑/☐ glyph.
      //
      // Two reasons. Visually they are identical, so nothing is lost. But the
      // preview page is EDITABLE and gets converted back to markdown on
      // download: a glyph is inert text, so a checkbox could never be toggled,
      // while a real input can be — and it is exactly what `prepareHtml` in
      // htmlToMarkdown.ts swaps the glyph for, so both paths now agree.
      return `<ul>${block.items
        .map(
          (item) =>
            `<li><input type="checkbox"${item.checked ? " checked" : ""} disabled> ${runsToHtml(item.runs)}${listChildrenToHtml(item.children)}</li>`
        )
        .join("")}</ul>`;
    case "code":
      return `<pre><code>${escapeHtml(block.text)}</code></pre>`;
    case "table": {
      const head = block.header.map((cell) => `<th>${runsToHtml(cell)}</th>`).join("");
      const body = block.rows.map((row) => `<tr>${row.map((cell) => `<td>${runsToHtml(cell)}</td>`).join("")}</tr>`).join("");
      return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
    }
    case "quote":
      return `<blockquote><p>${runsToHtml(block.runs)}</p></blockquote>`;
    case "image":
      return `<figure><img src="${block.dataUrl}" alt="${escapeHtml(block.prompt)}" /><figcaption>${escapeHtml(block.prompt)}</figcaption></figure>`;
    case "divider":
      return "<hr />";
    default:
      return "";
  }
}

function sourcesToHtml(sources: { title: string; url: string }[]): string {
  if (!sources.length) return "";
  const items = sources
    .map((s) => `<li><a href="${escapeHtml(s.url)}">${escapeHtml(s.title || s.url)}</a></li>`)
    .join("");
  return `<div class="sources"><h3>Sources</h3><ol>${items}</ol></div>`;
}

export function buildPrintHtml(chat: ExportChat, options: { document?: boolean } = {}): string {
  const doc = buildExportDocument(chat);
  const asDocument = options.document === true;

  const meta: string[] = [];
  if (!asDocument) {
    if (doc.createdAt) meta.push(escapeHtml(new Date(doc.createdAt).toLocaleString()));
    meta.push(`${doc.turns.length} message${doc.turns.length === 1 ? "" : "s"}`);
  }

  const headingShift = asDocument ? 0 : 1;

  const header = asDocument
    ? ""
    : `<header class="doc">
  <h1 class="doc">${escapeHtml(doc.title)}</h1>
  <p class="meta">${meta.join(" &nbsp;&bull;&nbsp; ")}</p>
</header>`;

  const contentBlocks: string[] = [];
  doc.turns.forEach((turn) => {
    let turnHtml = asDocument ? "" : `<h2 class="role">${turn.role === "user" ? "You" : "Assistant"}</h2>`;
    turn.blocks.forEach((block) => {
      turnHtml += blockToHtml(block, headingShift);
    });
    turnHtml += sourcesToHtml(turn.sources);
    contentBlocks.push(turnHtml);
  });

  const fullContent = `${header}${contentBlocks.join("\n")}`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(doc.title)}</title>
<style>${STYLES}${asDocument ? DOCUMENT_SCREEN_STYLES : ""}</style>
${PAGINATION_SCRIPT}
</head>
<body>
<div id="content">${fullContent}</div>
<div id="pages"></div>
</body>
</html>`;
}

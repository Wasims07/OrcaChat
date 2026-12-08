import { jsPDF } from "jspdf";
import type { Block, ExportChat, InlineRun, ListItem } from "./model";
import { buildExportDocument, runsToPlainText } from "./model";

/* =========================================
   REAL PDF WRITER

   Produces an actual .pdf file in the browser. The print dialog was the
   previous route and it asked the user to do one more step themselves — open
   the dialog, pick a destination, confirm — which is not a download.

   Text is drawn as real text with the built-in PDF fonts, so the result is
   selectable, searchable and small, rather than a screenshot of the page.
   ========================================= */

/* ---------- Page geometry (A4, in points) ---------- */

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_TOP = 56;
const MARGIN_BOTTOM = 56;
const MARGIN_LEFT = 54;
const MARGIN_RIGHT = 54;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT;

/* ---------- Type scale ---------- */

const BODY_SIZE = 10.5;
const CODE_SIZE = 9;
const TABLE_SIZE = 9.5;
const LINE_RATIO = 1.42;

const HEADING_SIZE: Record<number, number> = {
  1: 20,
  2: 15.5,
  3: 12.5,
  4: 11,
  5: 10.5,
  6: 10.5,
};

/* ---------- Palette ---------- */

const INK = "#111111";
const MUTED = "#6b6b6b";
const LINK = "#555555";
const RULE = "#e5e5e5";
const CODE_BG = "#f5f5f5";
const CODE_BAR = "#d4d4d4";
const TABLE_HEAD_BG = "#fafafa";

const SANS = "helvetica";
const MONO = "courier";

function fontName(family: string, bold: boolean, italic: boolean): string {
  if (bold && italic) return `${family}-bolditalic`;
  if (bold) return `${family}-bold`;
  if (italic) return `${family}-italic`;
  return family;
}

/* ---------- Styling ---------- */

type Style = {
  family: string;
  size: number;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  href?: string;
};

const BODY_STYLE: Style = {
  family: SANS,
  size: BODY_SIZE,
  color: INK,
  bold: false,
  italic: false,
  underline: false,
  strike: false,
};

/**
 * Folds a parsed inline run into the surrounding style. `extra` carries the
 * block-level overrides (a heading is bold, a quote is italic and muted) so a
 * run never has to know which block it belongs to.
 */
function styleForRun(base: Style, run: InlineRun, extra: Partial<Style> = {}): Style {
  const bold = extra.bold ?? base.bold;
  const italic = extra.italic ?? base.italic;
  const style: Style = {
    // Inline code switches family, and with it the size: courier at the body
    // size looks far heavier than the surrounding text.
    family: run.code ? MONO : base.family,
    size: run.code ? CODE_SIZE : (extra.size ?? base.size),
    color: run.href ? LINK : (extra.color ?? base.color),
    bold: !!run.bold || bold,
    italic: !!run.italic || italic,
    underline: !!run.underline,
    strike: !!run.strike,
  };
  if (run.href) style.href = run.href;
  return style;
}

function applyFont(doc: jsPDF, style: Style): void {
  doc.setFont(fontName(style.family, style.bold, style.italic), "normal");
  doc.setFontSize(style.size);
}

function measure(doc: jsPDF, text: string, style: Style): number {
  applyFont(doc, style);
  return doc.getTextWidth(text);
}

/* ---------- Line breaking across styled runs ---------- */

type Piece = { text: string; style: Style };

/**
 * Wraps a paragraph made of differently-styled runs. A single width calculation
 * over the joined text is not enough here, because "**bold**" and "regular" are
 * different widths in the same line, so the break has to be measured run by run.
 *
 * Whitespace between words is re-created at draw time from the style of the run
 * it precedes, so runs stay separate here and nothing depends on a space being
 * present in the source text.
 */
function wrapPieces(doc: jsPDF, pieces: Piece[], maxWidth: number): Piece[][] {
  const limit = Math.max(24, maxWidth);
  const lines: Piece[][] = [];
  let line: Piece[] = [];
  let width = 0;

  for (const piece of pieces) {
    for (const word of piece.text.split(/\s+/).filter(Boolean)) {
      let chunk = word;

      // A word wider than the column (a long URL, a hash, a path) has to be cut
      // by character, or it runs off the edge of the page.
      for (;;) {
        const gap = line.length > 0 ? measure(doc, " ", piece.style) : 0;
        const w = measure(doc, chunk, piece.style);

        if (line.length > 0 && width + gap + w > limit) {
          lines.push(line);
          line = [];
          width = 0;
          continue;
        }

        if (w > limit && chunk.length > 1) {
          let cut = chunk.length - 1;
          while (cut > 1 && measure(doc, chunk.slice(0, cut), piece.style) > limit) cut -= 1;
          line.push({ text: chunk.slice(0, cut), style: piece.style });
          lines.push(line);
          line = [];
          width = 0;
          chunk = chunk.slice(cut);
          continue;
        }

        width += (line.length > 0 ? gap : 0) + w;
        line.push({ text: chunk, style: piece.style });
        break;
      }
    }
  }

  if (line.length > 0) lines.push(line);
  return lines;
}

/**
 * Draws one already-wrapped line, run by run. Underline, strikethrough and link
 * annotations are placed from the measured box of each run rather than left to
 * the text engine, so they line up with the glyphs above them.
 */
function drawPieces(doc: jsPDF, pieces: Piece[], x: number, baseline: number): number {
  let cursor = x;
  let last = x;

  for (let i = 0; i < pieces.length; i += 1) {
    const { text, style } = pieces[i];
    applyFont(doc, style);

    if (i > 0) cursor += doc.getTextWidth(" ");

    doc.setTextColor(style.color);
    doc.text(text, cursor, baseline);
    const w = doc.getTextWidth(text);

    if (style.underline || style.strike) {
      doc.setDrawColor(style.color);
      doc.setLineWidth(Math.max(0.4, style.size / 24));
      if (style.underline) {
        const ly = baseline + style.size * 0.16;
        doc.line(cursor, ly, cursor + w, ly);
      }
      if (style.strike) {
        const ly = baseline - style.size * 0.26;
        doc.line(cursor, ly, cursor + w, ly);
      }
    }

    if (style.href) {
      doc.link(cursor, baseline - style.size, w, style.size * 1.3, { url: style.href });
    }

    cursor += w;
    last = cursor;
  }

  return last;
}

/* ---------- Drawing state ---------- */

type State = {
  doc: jsPDF;
  /** Baseline cursor for the next line. */
  y: number;
};

function contentBottom(): number {
  return PAGE_HEIGHT - MARGIN_BOTTOM;
}

/** Starts a new page when `height` would not fit below the cursor. */
function need(state: State, height: number): void {
  if (state.y + height > contentBottom()) {
    state.doc.addPage();
    state.y = MARGIN_TOP;
  }
}

function gap(state: State, height: number): void {
  state.y += height;
}

/* ---------- Blocks ---------- */

function textBlock(
  state: State,
  runs: InlineRun[],
  options: { style?: Partial<Style>; x: number; width: number; after?: number; lineRatio?: number }
): void {
  const { x, width } = options;
  const after = options.after ?? 8;
  const lineRatio = options.lineRatio ?? LINE_RATIO;
  const style: Style = { ...BODY_STYLE, ...options.style };

  const pieces = runs.map((run) => ({ text: run.text, style: styleForRun(style, run) }));
  const lines = wrapPieces(state.doc, pieces.filter((p) => p.text.length > 0), width);
  if (lines.length === 0) return;

  const step = style.size * lineRatio;
  for (const line of lines) {
    need(state, step);
    // jsPDF treats y as the text baseline, so the first line is nudged down by
    // the ascent instead of hanging above the top margin.
    state.y += style.size;
    drawPieces(state.doc, line, x, state.y);
    state.y += step - style.size;
  }
  gap(state, after);
}

function heading(state: State, block: Extract<Block, { kind: "heading" }>, first: boolean): void {
  const size = HEADING_SIZE[block.level] ?? BODY_SIZE;
  gap(state, block.level <= 2 ? (first ? 0 : 16) : 12);
  textBlock(state, block.runs, {
    style: { size, bold: true },
    x: MARGIN_LEFT,
    width: CONTENT_WIDTH,
    after: block.level <= 2 ? 8 : 6,
    lineRatio: 1.3,
  });
}

/** Draws a small square checkbox; the built-in fonts have no ☐/☑ glyph. */
function checkbox(state: State, x: number, baseline: number, checked: boolean): void {
  const size = BODY_SIZE * 0.78;
  const top = baseline - size * 0.82;
  state.doc.setDrawColor(checked ? INK : MUTED);
  state.doc.setLineWidth(0.8);
  state.doc.rect(x, top, size, size);
  if (checked) {
    state.doc.line(x + size * 0.22, top + size * 0.52, x + size * 0.42, top + size * 0.74);
    state.doc.line(x + size * 0.42, top + size * 0.74, x + size * 0.8, top + size * 0.24);
  }
}

function listItem(
  state: State,
  item: ListItem,
  marker: string | null,
  checked: boolean | null,
  x: number,
  available: number
): void {
  const markerWidth = BODY_SIZE * 1.5;
  const textX = x + markerWidth;
  const textWidth = Math.max(24, available - markerWidth);

  const pieces = item.runs.map((run) => ({ text: run.text, style: styleForRun(BODY_STYLE, run) }));
  const lines = wrapPieces(state.doc, pieces.filter((p) => p.text.length > 0), textWidth);
  if (lines.length === 0) return;

  const step = BODY_SIZE * LINE_RATIO;
  lines.forEach((line, index) => {
    need(state, step);
    state.y += BODY_SIZE;
    if (index === 0) {
      if (checked !== null) {
        checkbox(state, x + 1, state.y, checked);
      } else if (marker) {
        applyFont(state.doc, BODY_STYLE);
        state.doc.setTextColor(MUTED);
        state.doc.text(marker, x, state.y);
      }
    }
    drawPieces(state.doc, line, textX, state.y);
    state.y += step - BODY_SIZE;
  });
  gap(state, 3);
}

function renderListItems(
  state: State,
  items: ListItem[],
  x: number,
  available: number,
  ordered: boolean,
  start: number
): void {
  let counter = start;
  for (const item of items) {
    listItem(state, item, ordered ? `${counter}.` : "•", null, x, available);
    counter += 1;
    // Nested items keep the parent's numbering style, matching the DOCX writer.
    if (item.children?.length) {
      renderListItems(state, item.children, x + BODY_SIZE * 1.5, available - BODY_SIZE * 1.5, ordered, 1);
    }
  }
}

function task(state: State, block: Extract<Block, { kind: "task" }>): void {
  for (const item of block.items) {
    listItem(state, item, null, item.checked, MARGIN_LEFT, CONTENT_WIDTH);
    if (item.children?.length) {
      renderListItems(state, item.children, MARGIN_LEFT + BODY_SIZE * 1.5, CONTENT_WIDTH - BODY_SIZE * 1.5, false, 1);
    }
  }
  gap(state, 6);
}

function quote(state: State, block: Extract<Block, { kind: "quote" }>): void {
  const x = MARGIN_LEFT + 18;
  const width = CONTENT_WIDTH - 18;
  const pieces = block.runs.map((run) => ({
    text: run.text,
    style: styleForRun(BODY_STYLE, run, { italic: true, color: MUTED }),
  }));
  const lines = wrapPieces(state.doc, pieces.filter((p) => p.text.length > 0), width);
  if (lines.length === 0) return;

  const step = BODY_SIZE * LINE_RATIO;
  const height = lines.length * step;
  // A quote that straddles a page break would have its bar drawn on the wrong
  // page, so it moves as a unit.
  if (state.y + height > contentBottom()) {
    state.doc.addPage();
    state.y = MARGIN_TOP;
  }

  state.doc.setDrawColor(CODE_BAR);
  state.doc.setLineWidth(2);
  state.doc.line(MARGIN_LEFT + 4, state.y + 1, MARGIN_LEFT + 4, state.y + height - 2);

  for (const line of lines) {
    state.y += BODY_SIZE;
    drawPieces(state.doc, line, x, state.y);
    state.y += step - BODY_SIZE;
  }
  gap(state, 8);
}

function divider(state: State): void {
  gap(state, 8);
  need(state, 8);
  state.doc.setDrawColor(RULE);
  state.doc.setLineWidth(0.8);
  state.doc.line(MARGIN_LEFT, state.y, PAGE_WIDTH - MARGIN_RIGHT, state.y);
  gap(state, 12);
}

/** Wraps preformatted text, keeping its own line breaks and leading spaces. */
function wrapMonospace(doc: jsPDF, text: string, maxWidth: number, style: Style): string[] {
  applyFont(doc, style);
  const space = doc.getTextWidth(" ");
  // Monospace means one character is one cell, so the column count is exact
  // rather than a guess from measuring a sample.
  const columns = Math.max(8, Math.floor(maxWidth / (space || 1)));
  const out: string[] = [];
  for (const raw of text.replace(/\t/g, "  ").split("\n")) {
    if (raw.length <= columns) {
      out.push(raw);
      continue;
    }
    let rest = raw;
    while (rest.length > columns) {
      out.push(rest.slice(0, columns));
      rest = rest.slice(columns);
    }
    out.push(rest);
  }
  return out;
}

function codeBlock(state: State, block: Extract<Block, { kind: "code" }>): void {
  const style: Style = { ...BODY_STYLE, family: MONO, size: CODE_SIZE, color: INK };
  const padX = 10;
  const padY = 8;
  const inner = CONTENT_WIDTH - padX * 2 - 4;
  const lines = wrapMonospace(state.doc, block.text, inner, style);
  const lineHeight = CODE_SIZE * 1.5;
  const height = lines.length * lineHeight + padY * 2;

  // Splitting a code block across pages would orphan the shaded background, so
  // a block taller than a page is drawn from the top of a fresh one instead.
  if (state.y + height > contentBottom()) {
    state.doc.addPage();
    state.y = MARGIN_TOP;
  }

  state.doc.setFillColor(CODE_BG);
  state.doc.rect(MARGIN_LEFT, state.y, CONTENT_WIDTH, height, "F");
  state.doc.setDrawColor(CODE_BAR);
  state.doc.setLineWidth(1.6);
  state.doc.line(MARGIN_LEFT, state.y, MARGIN_LEFT, state.y + height);

  state.y += padY;
  for (const line of lines) {
    state.y += lineHeight;
    applyFont(state.doc, style);
    state.doc.setTextColor(style.color);
    // A blank code line still has to put the cursor somewhere, or the block
    // comes out with the gaps collapsed.
    state.doc.text(line.length > 0 ? line : " ", MARGIN_LEFT + padX + 2, state.y - lineHeight * 0.28);
  }
  state.y = state.y - lineHeight * 0.28 + padY;
  gap(state, 10);
}

function imageBlock(state: State, block: Extract<Block, { kind: "image" }>): void {
  const match = /^data:image\/(png|jpeg|jpg);base64,/i.exec(block.dataUrl);
  if (!match) {
    // Formats jsPDF cannot embed (webp, svg) fall back to the caption rather
    // than producing a file with a silently missing picture.
    if (block.prompt) {
      textBlock(state, [{ text: block.prompt }], { x: MARGIN_LEFT, width: CONTENT_WIDTH, style: { italic: true, color: MUTED } });
    }
    return;
  }

  const format = match[1].toLowerCase() === "png" ? "PNG" : "JPEG";
  let natural: { width: number; height: number };
  try {
    natural = state.doc.getImageProperties(block.dataUrl);
  } catch {
    return;
  }
  if (!natural.width || !natural.height) return;

  const scale = Math.min(1, CONTENT_WIDTH / natural.width);
  const w = natural.width * scale;
  const h = natural.height * scale;

  gap(state, 6);
  if (state.y + h + 8 > contentBottom()) {
    state.doc.addPage();
    state.y = MARGIN_TOP;
  }
  try {
    state.doc.addImage(block.dataUrl, format, MARGIN_LEFT + (CONTENT_WIDTH - w) / 2, state.y, w, h);
  } catch {
    return;
  }
  state.y += h;

  if (block.prompt) {
    gap(state, 4);
    const style: Style = { ...BODY_STYLE, italic: true, color: MUTED, size: 9 };
    const lines = wrapPieces(
      state.doc,
      [{ text: block.prompt, style }],
      CONTENT_WIDTH
    );
    for (const line of lines) {
      need(state, style.size * 1.4);
      state.y += style.size;
      drawPieces(state.doc, line, MARGIN_LEFT, state.y);
      state.y += style.size * 0.4;
    }
  }
  gap(state, 10);
}

/* ---------- Tables ---------- */

type TablePlan = {
  widths: number[];
  rows: { cells: InlineRun[][]; header: boolean; height: number }[];
};

function planTable(doc: jsPDF, block: Extract<Block, { kind: "table" }>): TablePlan | null {
  const columns = Math.max(
    block.header.length,
    ...block.rows.map((row) => row.length),
    1
  );
  const style: Style = { ...BODY_STYLE, size: TABLE_SIZE };

  // Natural width per column, then scaled to the page. Columns are given a
  // floor so a one-character column cannot collapse to a sliver.
  const natural: number[] = new Array(columns).fill(0);
  const allRows = [
    { cells: block.header, header: true },
    ...block.rows.map((cells) => ({ cells, header: false })),
  ];

  for (const row of allRows) {
    for (let c = 0; c < columns; c += 1) {
      const text = runsToPlainText(row.cells[c] ?? []);
      if (!text) continue;
      applyFont(doc, { ...style, bold: row.header });
      const w = doc.getTextWidth(text) + 16;
      if (w > natural[c]) natural[c] = w;
    }
  }

  const total = natural.reduce((sum, w) => sum + w, 0);
  if (total <= 0) return null;

  const scale = total > CONTENT_WIDTH ? CONTENT_WIDTH / total : 1;
  const widths = natural.map((w) => Math.max(30, w * scale));
  const over = widths.reduce((sum, w) => sum + w, 0) - CONTENT_WIDTH;
  if (over > 0) {
    // The floor can push the row past the page; take the excess off the widest
    // column rather than clipping the right edge off the sheet.
    const widest = widths.indexOf(Math.max(...widths));
    widths[widest] = Math.max(30, widths[widest] - over);
  }

  const padX = 6;
  const rowHeights = allRows.map((row) => {
    let lines = 1;
    for (let c = 0; c < columns; c += 1) {
      const pieces = (row.cells[c] ?? []).map((run) => ({
        text: run.text,
        style: styleForRun(style, run, { bold: row.header }),
      }));
      const wrapped = wrapPieces(doc, pieces.filter((p) => p.text.length > 0), widths[c] - padX * 2);
      lines = Math.max(lines, wrapped.length);
    }
    return { cells: row.cells, header: row.header, lines };
  });

  return {
    widths,
    rows: rowHeights.map((row) => ({
      cells: row.cells,
      header: row.header,
      height: row.lines * TABLE_SIZE * 1.4 + 10,
    })),
  };
}

function drawTable(state: State, block: Extract<Block, { kind: "table" }>): void {
  const plan = planTable(state.doc, block);
  if (!plan) return;

  const padX = 6;
  const style: Style = { ...BODY_STYLE, size: TABLE_SIZE };
  const heights = plan.rows.map((row) => row.height);

  /** Redraws the header on each page so a split table stays readable. */
  const drawHeader = () => {
    state.doc.setFillColor(TABLE_HEAD_BG);
    state.doc.rect(MARGIN_LEFT, state.y, CONTENT_WIDTH, heights[0], "F");
  };

  const drawRow = (rowIndex: number) => {
    const row = plan.rows[rowIndex];
    const top = state.y;
    const lineHeight = TABLE_SIZE * 1.4;
    const baselineStart = top + 5 + TABLE_SIZE * 0.92;

    let x = MARGIN_LEFT;
    for (let c = 0; c < plan.widths.length; c += 1) {
      const pieces = (row.cells[c] ?? []).map((run) => ({
        text: run.text,
        style: styleForRun(style, run, { bold: row.header }),
      }));
      const lines = wrapPieces(state.doc, pieces.filter((p) => p.text.length > 0), plan.widths[c] - padX * 2);
      lines.forEach((line, i) => {
        drawPieces(state.doc, line, x + padX, baselineStart + i * lineHeight);
      });
      x += plan.widths[c];
    }
  };

  const borders = () => {
    state.doc.setDrawColor(RULE);
    state.doc.setLineWidth(0.6);
    state.doc.rect(MARGIN_LEFT, tableTop, CONTENT_WIDTH, state.y - tableTop);
    let x = MARGIN_LEFT;
    plan.widths.forEach((w) => {
      x += w;
      state.doc.line(x, tableTop, x, state.y);
    });
  };

  let tableTop = state.y;
  let headerDrawn = false;

  plan.rows.forEach((row, index) => {
    // A row is never split across pages: it moves whole, and the header is
    // repeated so the columns still mean something on the new page.
    if (state.y + row.height > contentBottom()) {
      if (!headerDrawn) {
        state.doc.setDrawColor(RULE);
        state.doc.setLineWidth(0.6);
        state.doc.rect(MARGIN_LEFT, tableTop, CONTENT_WIDTH, state.y - tableTop);
      }
      state.doc.addPage();
      state.y = MARGIN_TOP;
      tableTop = state.y;
      headerDrawn = false;
    }

    if (row.header && !headerDrawn) {
      drawHeader();
      headerDrawn = true;
    }

    drawRow(index);
    state.y += row.height;

    state.doc.setDrawColor(RULE);
    state.doc.setLineWidth(0.6);
    state.doc.line(MARGIN_LEFT, state.y, PAGE_WIDTH - MARGIN_RIGHT, state.y);
  });

  borders();
  gap(state, 10);
}

/* ---------- Document ---------- */

function renderBlocks(state: State, blocks: Block[]): void {
  let first = true;
  for (const block of blocks) {
    switch (block.kind) {
      case "heading":
        heading(state, block, first);
        first = false;
        break;
      case "paragraph":
        textBlock(state, block.runs, { x: MARGIN_LEFT, width: CONTENT_WIDTH });
        first = false;
        break;
      case "list":
        renderListItems(state, block.items, MARGIN_LEFT, CONTENT_WIDTH, block.ordered, block.start ?? 1);
        gap(state, 5);
        first = false;
        break;
      case "task":
        task(state, block);
        first = false;
        break;
      case "quote":
        quote(state, block);
        first = false;
        break;
      case "code":
        codeBlock(state, block);
        first = false;
        break;
      case "table":
        drawTable(state, block);
        first = false;
        break;
      case "image":
        imageBlock(state, block);
        first = false;
        break;
      case "divider":
        divider(state);
        first = false;
        break;
    }
  }
}

function sourceLines(state: State, sources: { title: string; url: string; snippet?: string }[]): void {
  if (sources.length === 0) return;
  gap(state, 10);
  textBlock(state, [{ text: "Sources", bold: true }], {
    x: MARGIN_LEFT,
    width: CONTENT_WIDTH,
    style: { size: 11, bold: true },
    after: 4,
  });
  for (const source of sources) {
    const label = source.title ? `${source.title} — ${source.url}` : source.url;
    textBlock(state, [{ text: label, href: source.url }], {
      x: MARGIN_LEFT + 12,
      width: CONTENT_WIDTH - 12,
      style: { size: 9.5 },
      after: 3,
    });
  }
}

/** Adds a centred page number, but only when the document runs past one page. */
function addPageNumbers(doc: jsPDF): void {
  const pages = doc.getNumberOfPages();
  if (pages < 2) return;
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(MUTED);
    doc.text(String(page), PAGE_WIDTH / 2, PAGE_HEIGHT - 30, { align: "center" });
  }
}

/**
 * Builds the PDF for a chat or a generated document.
 *
 * `document: true` drops the chat scaffolding — the duplicated title, the
 * "Started … • 1 message" subtitle, the per-turn role heading and the page
 * break between turns — for the same reason the DOCX writer does: a generated
 * document carries its own `# Title` and is a single turn, so the rest of it
 * made the file look like a chat log.
 *
 * `compress` is on for real downloads. Turning it off leaves the text in plain
 * sight inside the file, which is what the tests read it with.
 */
export function buildPdf(
  chat: ExportChat,
  options: { document?: boolean; compress?: boolean } = {}
): jsPDF {
  const built = buildExportDocument(chat);
  const asDocument = options.document === true;

  const doc = new jsPDF({
    unit: "pt",
    format: "a4",
    orientation: "portrait",
    compress: options.compress ?? true,
  });
  doc.setProperties({
    title: built.title,
    author: "OrcaChat",
    creator: "OrcaChat",
  });

  const state: State = { doc, y: MARGIN_TOP };

  if (!asDocument) {
    textBlock(state, [{ text: built.title }], {
      x: MARGIN_LEFT,
      width: CONTENT_WIDTH,
      style: { size: 18, bold: true },
      after: 4,
    });
    const subtitle: string[] = [];
    if (built.createdAt) subtitle.push(`Started ${new Date(built.createdAt).toLocaleString()}`);
    subtitle.push(`${built.turns.length} message${built.turns.length === 1 ? "" : "s"}`);
    textBlock(state, [{ text: subtitle.join("  •  ") }], {
      x: MARGIN_LEFT,
      width: CONTENT_WIDTH,
      style: { size: 9.5, italic: true, color: MUTED },
      after: 14,
    });
  }

  built.turns.forEach((turn, index) => {
    if (index > 0 && !asDocument) {
      state.doc.addPage();
      state.y = MARGIN_TOP;
    }

    if (!asDocument) {
      textBlock(state, [{ text: turn.role === "user" ? "You" : "Assistant", bold: true }], {
        x: MARGIN_LEFT,
        width: CONTENT_WIDTH,
        style: { size: 12, bold: true },
        after: 6,
      });
    }

    renderBlocks(state, turn.blocks);
    if (!asDocument) sourceLines(state, turn.sources);
  });

  addPageNumbers(doc);
  return doc;
}

/** The PDF as a downloadable blob. */
export async function chatToPdfBlob(chat: ExportChat, options: { document?: boolean } = {}): Promise<Blob> {
  return buildPdf(chat, options).output("blob");
}
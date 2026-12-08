import { marked, type Token, type Tokens } from "marked";

/* =========================================
   Chat export — shared document model
   =========================================
   One neutral block model, three writers (DOCX / XLSX / print-to-PDF). Parsing
   happens once here so every format agrees on structure, and the writers stay
   trivial. Markdown comes from the assistant side; user turns are plain text
   but are run through the same lexer so pasted markdown still renders sanely.
   ========================================= */

export type ExportSource = {
  title: string;
  url: string;
  domain?: string;
  snippet?: string;
};

export type ExportMessage = {
  role: "user" | "assistant";
  content: string;
  sources?: ExportSource[];
  image?: {
    dataUrl: string;
    prompt: string;
  };
};

export type ExportChat = {
  title: string;
  createdAt?: string;
  updatedAt?: string;
  messages: ExportMessage[];
};

/* ---------- Inline runs ---------- */

export type InlineRun = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  /** Only produced by inline `<u>`; markdown has no underline syntax. */
  underline?: boolean;
  code?: boolean;
  href?: string;
};

/* ---------- Block-level elements ---------- */

/**
 * A bullet, optionally with its own nested bullets.
 *
 * Children are kept instead of being flattened into the parent's text: marked
 * puts a nested list in the item's token stream, so ignoring it used to leave
 * the raw `- Nested item` markdown visible inside the parent bullet.
 */
export type ListItem = {
  runs: InlineRun[];
  children?: ListItem[];
};

export type Block =
  | { kind: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; runs: InlineRun[] }
  | { kind: "paragraph"; runs: InlineRun[] }
  | { kind: "list"; ordered: boolean; start?: number; items: ListItem[] }
  | { kind: "task"; ordered: boolean; items: { checked: boolean; runs: InlineRun[]; children?: ListItem[] }[] }
  | { kind: "code"; lang?: string; text: string }
  | { kind: "table"; header: InlineRun[][]; rows: InlineRun[][][] }
  | { kind: "quote"; runs: InlineRun[] }
  | { kind: "image"; dataUrl: string; prompt: string }
  | { kind: "divider" };

export type DocumentBlock = {
  kind: "heading" | "quote" | "divider";
  text: string;
};

export type ExportTurn = {
  role: "user" | "assistant";
  blocks: Block[];
  sources: ExportSource[];
  image?: { dataUrl: string; prompt: string };
};

export type ExportDocument = {
  title: string;
  createdAt?: string;
  updatedAt?: string;
  turns: ExportTurn[];
};

/* ---------- Inline lexing ---------- */

function sameMarks(a: InlineRun, b: InlineRun): boolean {
  return (
    a.href === b.href &&
    !!a.bold === !!b.bold &&
    !!a.italic === !!b.italic &&
    !!a.strike === !!b.strike &&
    // Underline has to be compared too: left out, "<u>term</u> rest of line"
    // merged into one run and the rest of the line came out underlined.
    !!a.underline === !!b.underline &&
    !!a.code === !!b.code
  );
}

function pushRun(out: InlineRun[], run: InlineRun): void {
  if (!run.text) return;
  // Merge adjacent runs that carry identical marks, so one visual stretch of
  // bold does not become several runs that Word renders with seams.
  const last = out[out.length - 1];
  if (last && sameMarks(last, run)) {
    last.text += run.text;
    return;
  }
  out.push(run);
}

function pushText(out: InlineRun[], text: string, marks: Omit<InlineRun, "text">): void {
  // marked only decodes entities when it renders, and this pipeline consumes
  // the token tree directly, so "R&amp;D" would otherwise be printed verbatim.
  pushRun(out, { text: decodeEntities(text), ...marks });
}

/** Recurses into a nested token list, merging the result into `out`. */
function pushNested(out: InlineRun[], tokens: Token[] | undefined, marks: Omit<InlineRun, "text">): void {
  inlineRuns(tokens, marks).forEach((run) => pushRun(out, run));
}

/** Flattens marked's inline token tree into styled runs. */
export function inlineRuns(tokens: Token[] | undefined, marks: Omit<InlineRun, "text"> = {}): InlineRun[] {
  const out: InlineRun[] = [];
  if (!tokens) return out;

  // Inline HTML arrives as separate open, text and close tokens, so the mark a
  // tag turns on has to be carried forward by hand until its closing tag.
  const active: Omit<InlineRun, "text"> = { ...marks };

  for (const token of tokens) {
    switch (token.type) {
      case "text": {
        const t = token as Tokens.Text;
        // A list item's own text arrives as a "text" token that carries a nested
        // inline token list. Reading `.text` instead of recursing left the raw
        // markup in place, so a bolded bullet printed as "**40%**".
        if (t.tokens?.length) pushNested(out, t.tokens, active);
        else pushText(out, t.text, active);
        break;
      }
      case "escape":
        pushText(out, (token as Tokens.Escape).text, active);
        break;
      case "strong":
        pushNested(out, (token as Tokens.Strong).tokens, { ...active, bold: true });
        break;
      case "em":
        pushNested(out, (token as Tokens.Em).tokens, { ...active, italic: true });
        break;
      case "del":
        pushNested(out, (token as Tokens.Del).tokens, { ...active, strike: true });
        break;
      case "codespan":
        pushText(out, (token as Tokens.Codespan).text, { ...active, code: true });
        break;
      case "link": {
        const link = token as Tokens.Link;
        pushNested(out, link.tokens, { ...active, href: link.href });
        break;
      }
      case "br":
        pushText(out, "\n", active);
        break;
      case "image": {
        // Images inside a paragraph become their own block; alt text is kept so
        // nothing silently disappears.
        const img = token as Tokens.Image;
        pushText(out, img.text || img.href, { ...active, code: true });
        break;
      }
      case "html": {
        // Inline HTML. A <br> is a line break, not decoration: stripping it ran
        // two lines together into one. <b>, <i> and <code> are honoured as marks
        // so HTML emphasis survives; anything else keeps its text and loses the
        // tag.
        const raw = (token as Tokens.HTML).text ?? "";
        if (/^\s*<br\s*\/?>\s*$/i.test(raw)) {
          pushText(out, "\n", active);
          break;
        }
        const tag = /^\s*<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)/.exec(raw);
        const mark = tag ? HTML_INLINE_MARKS[tag[2].toLowerCase()] : undefined;
        if (mark) {
          if (tag?.[1] === "/") delete active[mark];
          else active[mark] = true;
          break;
        }
        pushText(out, raw.replace(/<[^>]*>/g, ""), active);
        break;
      }
      default:
        pushText(out, "raw" in token && typeof (token as { raw?: string }).raw === "string" ? (token as { raw: string }).raw : "", marks);
    }
  }

  return out;
}

/* ---------- Block lexing ---------- */

function tableFromToken(token: Tokens.Table): Block {
  const cellRuns = (cell: Tokens.TableCell): InlineRun[] => inlineRuns(cell.tokens);
  return {
    kind: "table",
    header: token.header.map(cellRuns),
    rows: token.rows.map((row) => row.map(cellRuns)),
  };
}

const TASK_MARKER = /^\[[ xX]\]\s+/;

function stripTaskMarker(runs: InlineRun[]): InlineRun[] {
  const first = runs[0];
  if (!first) return runs;
  const stripped = first.text.replace(TASK_MARKER, "");
  if (stripped === first.text) return runs;
  return stripped ? [{ ...first, text: stripped }, ...runs.slice(1)] : runs.slice(1);
}

/**
 * Splits one list item into its own text and any lists nested inside it.
 *
 * marked mixes both into `item.tokens` (`[text, list]`), so the nested list has
 * to be pulled out before the text is flattened. Anything else in the stream
 * would otherwise be rendered from its raw markdown by the inline converter.
 */
function listItemContent(item: Tokens.ListItem): ListItem {
  const own: Token[] = [];
  let children: ListItem[] | undefined;

  for (const token of item.tokens ?? []) {
    if (token.type === "list") {
      const nested = listFromToken(token as Tokens.List);
      if (nested.kind !== "list" && nested.kind !== "task") continue;
      for (const entry of nested.items) {
        // A nested task item keeps its text; the checkbox state is dropped
        // because a sub-bullet under a bullet is not a checklist.
        (children ??= []).push({ runs: entry.runs, children: entry.children });
      }
    } else if (token.type !== "space") {
      own.push(token);
    }
  }

  return { runs: inlineRuns(own), children: children?.length ? children : undefined };
}

function listFromToken(token: Tokens.List): Block {
  // GFM task lists are flagged by the lexer rather than by leftover "[ ] "
  // text, so trust `task` and fall back to sniffing the raw item text.
  const isTask = token.items.some(
    (item) => item.task === true || typeof item.checked === "boolean" || TASK_MARKER.test(item.text)
  );

  if (isTask) {
    return {
      kind: "task",
      ordered: Boolean(token.ordered),
      items: token.items.map((item) => {
        const { runs, children } = listItemContent(item);
        return {
          checked: item.checked === true || /^\[x\]/i.test(item.text),
          runs: stripTaskMarker(runs),
          children,
        };
      }),
    };
  }

  return {
    kind: "list",
    ordered: Boolean(token.ordered),
    // marked types `start` as number | "" — the empty string means "unset".
    start: token.ordered ? (typeof token.start === "number" ? token.start : 1) : undefined,
    items: token.items.map(listItemContent),
  };
}

/* ---------- Raw HTML recovery ---------- */

/**
 * Elements whose text is code or metadata rather than prose. Their contents are
 * dropped outright; everything else is recovered.
 */
const NON_PROSE_BLOCKS = /<(script|style|head|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const HTML_COMMENT = /<!--[\s\S]*?-->/g;
/** Tags that imply a break, so their text must not run together. */
const BLOCK_LEVEL_TAGS =
  /<\/?(?:address|article|aside|blockquote|details|div|dl|dd|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|table|tbody|td|tfoot|th|thead|tr|ul)\b[^>]*>/gi;
/** Inline tags we can express in markdown, so the formatting is not lost too. */
const HTML_TO_MARKDOWN: [RegExp, string][] = [
  [/<hr\s*\/?>/gi, "\n\n---\n\n"],
  [/<\/?(?:b|strong)\b[^>]*>/gi, "**"],
  [/<\/?(?:i|em)\b[^>]*>/gi, "*"],
  [/<\/?(?:code|kbd|samp)\b[^>]*>/gi, "`"],
  [/<br\s*\/?>/gi, "\n"],
];

/** Inline HTML tags that map onto a mark, keyed by lower-case tag name. */
const HTML_INLINE_MARKS: Record<string, "bold" | "italic" | "code" | "underline" | "strike"> = {
  b: "bold",
  strong: "bold",
  i: "italic",
  em: "italic",
  // Underline is not markdown, so it reaches the writers as inline HTML and is
  // mapped here — otherwise an underline applied in the preview would silently
  // disappear from the downloaded file.
  u: "underline",
  ins: "underline",
  // Strike is GFM, but the preview's own read-back and a model's HTML both spell
  // it as a tag, and mammoth writes <s> for it.
  s: "strike",
  strike: "strike",
  del: "strike",
  code: "code",
  kbd: "code",
  samp: "code",
};

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  copy: "©",
  reg: "®",
  trade: "™",
  deg: "°",
  euro: "€",
  pound: "£",
  yen: "¥",
  cent: "¢",
  sect: "§",
  para: "¶",
  laquo: "«",
  raquo: "»",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  bull: "•",
  middot: "·",
};

/** Decodes the entities a language model actually emits, including numeric refs. */
function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]*);/gi, (match, body: string) => {
    if (body[0] === "#") {
      const code =
        body[1] === "x" || body[1] === "X"
          ? Number.parseInt(body.slice(2), 16)
          : Number.parseInt(body.slice(1), 10);
      // Control characters and out-of-range code points are not printable text.
      if (!Number.isFinite(code) || code < 0x20 || code > 0x10ffff) return match;
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

/**
 * Turns a raw HTML block back into markdown so it can be re-lexed.
 *
 * Block-level HTML used to be discarded outright, which silently deleted real
 * content: models routinely wrap a document in `<div align="center">` or
 * `<span style="...">`, and marked hands the whole thing over as one opaque
 * token. Tags are dropped but their text is kept, `<br>` survives as a line
 * break, and block boundaries become blank lines so paragraphs do not merge.
 */
function htmlBlockToMarkdown(raw: string): string {
  let text = raw.replace(NON_PROSE_BLOCKS, " ").replace(HTML_COMMENT, " ");
  // Before the tags are erased, so bold/italic/italic survive the round trip.
  for (const [pattern, replacement] of HTML_TO_MARKDOWN) {
    text = text.replace(pattern, replacement);
  }
  return decodeEntities(text.replace(BLOCK_LEVEL_TAGS, "\n\n").replace(/<[^>]*>/g, ""))
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function blocksFromTokens(tokens: Token[], htmlDepth = 0): Block[] {
  const blocks: Block[] = [];

  for (const token of tokens) {
    switch (token.type) {
      case "heading": {
        const h = token as Tokens.Heading;
        const level = Math.min(6, Math.max(1, h.depth)) as 1 | 2 | 3 | 4 | 5 | 6;
        blocks.push({ kind: "heading", level, runs: inlineRuns(h.tokens) });
        break;
      }
      case "paragraph": {
        const p = token as Tokens.Paragraph;
        const runs = inlineRuns(p.tokens);
        if (runs.length) blocks.push({ kind: "paragraph", runs });
        break;
      }
      case "text": {
        const t = token as Tokens.Text;
        const runs = inlineRuns(t.tokens);
        if (runs.length) blocks.push({ kind: "paragraph", runs });
        break;
      }
      case "list":
        blocks.push(listFromToken(token as Tokens.List));
        break;
      case "code": {
        const c = token as Tokens.Code;
        blocks.push({ kind: "code", lang: c.lang || undefined, text: c.text });
        break;
      }
      case "table":
        blocks.push(tableFromToken(token as Tokens.Table));
        break;
      case "blockquote": {
        // Flatten one level: nested lists inside a quote would need a container
        // node in every writer, and model output rarely quotes a list.
        const q = token as Tokens.Blockquote;
        const runs: InlineRun[] = [];
        for (const inner of blocksFromTokens(q.tokens ?? [])) {
          if (inner.kind === "paragraph") inner.runs.forEach((r) => pushText(runs, r.text, r));
          else if (inner.kind === "code") pushText(runs, inner.text, { code: true });
          else if (inner.kind === "heading") inner.runs.forEach((r) => pushText(runs, r.text, r));
        }
        if (runs.length) blocks.push({ kind: "quote", runs });
        break;
      }
      case "hr":
        blocks.push({ kind: "divider" });
        break;
      case "html": {
        // Was `break`, which threw away the whole block. Models wrap documents
        // in HTML for centring and emphasis, so this silently deleted real
        // content. Recover it as markdown and lex that instead.
        const htmlToken = token as Tokens.HTML;
        const recovered = htmlBlockToMarkdown(htmlToken.raw || htmlToken.text || "");
        if (!recovered) break;
        if (htmlDepth > 0) {
          // A stray "<" survived tag stripping and produced another HTML token.
          // One pass is enough; take the text as-is rather than recursing.
          const runs = inlineRuns(marked.Lexer.lexInline(recovered));
          if (runs.length) blocks.push({ kind: "paragraph", runs });
          break;
        }
        blocks.push(...blocksFromTokens(marked.lexer(recovered, { gfm: true, async: false }), htmlDepth + 1));
        break;
      }
      case "space":
        break;
      default:
        break;
    }
  }

  return blocks;
}

/** Markdown (GFM) -> block model. Exported for tests and reuse. */
export function markdownToBlocks(markdown: string): Block[] {
  if (!markdown.trim()) return [];
  return blocksFromTokens(marked.lexer(markdown, { gfm: true, async: false }));
}

/* ---------- Plain-text flattening (XLSX + DOCX fallbacks) ---------- */

export function runsToPlainText(runs: InlineRun[]): string {
  return runs.map((r) => r.text).join("");
}

/** Indents nested bullets under their parent. */
function pushNestedLines(lines: string[], children: ListItem[] | undefined, indent: string): void {
  for (const child of children ?? []) {
    lines.push(`${indent}• ${runsToPlainText(child.runs)}`);
    pushNestedLines(lines, child.children, `${indent}  `);
  }
}

/** Whole turn as plain text — used by the spreadsheet writer. */
export function blocksToPlainText(blocks: Block[]): string {
  const lines: string[] = [];
  for (const block of blocks) {
    switch (block.kind) {
      case "heading":
      case "paragraph":
      case "quote":
        lines.push(runsToPlainText(block.runs));
        break;
      case "list":
        block.items.forEach((item, i) => {
          lines.push(`${block.ordered ? `${(block.start ?? 1) + i}.` : "•"} ${runsToPlainText(item.runs)}`);
          pushNestedLines(lines, item.children, "  ");
        });
        break;
      case "task":
        block.items.forEach((item) => {
          lines.push(`${item.checked ? "[x]" : "[ ]"} ${runsToPlainText(item.runs)}`);
          pushNestedLines(lines, item.children, "  ");
        });
        break;
      case "code":
        lines.push(block.text);
        break;
      case "table": {
        lines.push(block.header.map(runsToPlainText).join("\t"));
        block.rows.forEach((row) => lines.push(row.map(runsToPlainText).join("\t")));
        break;
      }
      case "image":
        lines.push(`[image] ${block.prompt}`);
        break;
      case "divider":
        lines.push("---");
        break;
    }
  }

  return lines.join("\n").trim();
}

/* ---------- Document assembly ---------- */

export function buildExportDocument(chat: ExportChat): ExportDocument {
  const turns: ExportTurn[] = chat.messages.map((message) => {
    // Text is always parsed — a reply can carry both prose and a picture, and
    // dropping the prose because an image is attached would lose content.
    const textBlocks = markdownToBlocks(message.content);
    const blocks: Block[] = message.image
      ? [{ kind: "image", dataUrl: message.image.dataUrl, prompt: message.image.prompt }, ...textBlocks]
      : textBlocks;

    return {
      role: message.role,
      blocks,
      sources: message.sources ?? [],
      image: message.image,
    };
  });

  // An image turn with no prose still needs the prompt somewhere, for formats
  // that cannot embed pictures.
  for (const turn of turns) {
    if (turn.image && turn.blocks.length === 1 && turn.blocks[0].kind === "image") {
      turn.blocks.push({ kind: "paragraph", runs: [{ text: turn.image.prompt, italic: true }] });
    }
  }

  return {
    title: chat.title?.trim() || "OrcaChat export",
    createdAt: chat.createdAt,
    updatedAt: chat.updatedAt,
    turns,
  };
}

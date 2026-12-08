"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import dynamic from "next/dynamic";
import { Copy, Check } from "lucide-react";
import { useState, useEffect } from "react";
import type { ReactElement, ReactNode } from "react";
import { getTheme, THEME_UPDATED_EVENT } from "@/lib/profile";
import { useT } from "@/lib/i18n";

// The syntax highlighter and its 20 language grammars are ~230KB. Loading them
// only once a response contains a fenced code block keeps prose-only replies —
// the common case — from paying for them on every chat view.
/** Its own component so the placeholder can reach the translator. */
function CodeBlockLoading() {
  const t = useT();
  return (
    <div className="dc-code-block my-4 rounded-md border border-[#333333] bg-[#121212] overflow-hidden">
      <div className="dc-code-head flex items-center justify-between px-4 py-2 bg-[#242424] border-b border-[#333333]">
        <span className="dc-code-lang text-[11px] font-mono text-[#9a9a9a] uppercase tracking-wide">
          code
        </span>
      </div>
      <pre className="p-4 text-[13px] leading-relaxed text-[#9a9a9a] font-mono whitespace-pre-wrap break-words animate-pulse">
        {t("common.loading")}
      </pre>
    </div>
  );
}

const CodeBlock = dynamic(() => import("./CodeBlock"), {
  loading: () => <CodeBlockLoading />,
});


type MarkdownRendererProps = {
  content: string;
};

type HastNode = {
  type?: string;
  tagName?: string;
  value?: string;
  properties?: { alt?: string; title?: string | null };
  children?: HastNode[];
};

// Literal bullet glyphs some models emit instead of `-`/`*`/`+` marks.
const BULLET_GLYPHS = "•●◦‣▪■□◆◇▸▹⁃✦➤·";

// Normalize line endings once, before anything regex-based runs.
//
// Every rule below is line-anchored with `$`, and in JS `.` does not match `\r`
// while `$` will not match before a trailing `\r` either. A `\r\n` response
// therefore failed EVERY bullet rule silently — `• Point` stayed a literal glyph
// — and the `\r` survived into the parser. Some OpenAI-compatible gateways emit
// CRLF, so this is not hypothetical.
function normalizeLineEndings(raw: string): string {
  return raw.replace(/\r\n?/g, "\n");
}

// A thematic break (`---`, `***`, `* * *`) is already valid markdown and must
// survive untouched. The doubled-mark cleanup below would otherwise rewrite
// `* * *` into `- *`, which remark then reads as a nested empty bullet list
// instead of an <hr>.
const THEMATIC_BREAK = /^\s{0,3}([-*_])[ \t]*(?:\1[ \t]*){2,}$/;

/**
 * A line that is nothing but a run of the same art character.
 *
 * Only `*` and `+` are considered, and only as contiguous runs of 3+. Both
 * choices are about false positives:
 *
 *   - `*` and `_` and `-` ARE markdown. Three of them on a line is a thematic
 *     break, which is exactly what turned an unfenced pyramid into four rules.
 *   - `+` is not a markdown block marker at all, so `+++` is always art.
 *   - `=` and `#` are excluded on purpose: `###` is a heading and `===` a
 *     setext underline, so treating them as art would break real content.
 *
 * Contiguous only, so the very common `* * *` divider — which is already a
 * valid thematic break and looks identical in source — is left alone.
 */
const ART_LINE = /^\s*([*+]{3,})[ \t]*$/;

/** The apex of a pyramid: a single character on an otherwise empty line. */
const ART_APEX = /^\s*([*+])[ \t]*$/;

/**
 * A line of SINGLE-CHARACTER tokens separated by single spaces: `1 2 3 2 1`,
 * `A B C`.
 *
 * This covers the number pyramids and letter triangles that rule `ART_LINE`
 * cannot see, because they are made of digits rather than of `*`.
 *
 * The one-character limit is the whole safety mechanism. Prose, tables and
 * lists fail it immediately: "Two three" is not single-character tokens, `| 1 |
 * 2 |` has pipes, and `1. an item` has a full stop. What survives is
 * overwhelmingly art, and where it is not — a flush-left triangle of numbers —
 * wrapping it in a monospace block is a cosmetic change, not data loss.
 */
const RAMP_LINE = /^[0-9A-Za-z](?: [0-9A-Za-z])*$/;

/** How many tokens a ramp line holds, or 0 when the line is not one. */
function rampWidth(line: string): number {
  const m = line.trim().match(RAMP_LINE);
  return m ? m[0].split(" ").length : 0;
}

/**
 * Wraps a run of art lines in a fenced block so the parser leaves it alone.
 *
 * This is the second half of the fix for ASCII art; the first is the system
 * prompt asking the model to fence it. Models ignore that instruction often
 * enough that the renderer cannot rely on it, and unfenced art is destroyed
 * irrecoverably: leading spaces become list indentation, every row of stars
 * becomes a horizontal rule, and the indentation that centres a shape is
 * simply deleted.
 *
 * Two shapes are recognised, both deliberately narrow:
 *
 *   - Star/plus art: two lines of DIFFERENT lengths. That is what separates it
 *     from the one thing these characters legitimately mean — `***\n***` is a
 *     doubled divider nobody writes, but `*\n***\n*****` is a pyramid.
 *   - Ramp art: three or more lines of single-character tokens getting
 *     strictly longer.
 */
function fenceAsciiArt(raw: string): string {
  const lines = raw.split("\n");
  const out: string[] = [];
  let inFence = false;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (/^\s*(`{3,}|~{3,})/.test(line)) {
      inFence = !inFence;
      out.push(line);
      i++;
      continue;
    }
    if (inFence) {
      out.push(line);
      i++;
      continue;
    }

    // Measure the run of star/plus art lines starting here.
    const starRun: string[] = [];
    const widths = new Set<number>();
    let sameChar = "";
    let j = i;
    while (j < lines.length) {
      const m = lines[j].match(ART_LINE);
      if (!m) break;
      // A run of one character turning into another mid-way is a new shape.
      if (sameChar && m[1][0] !== sameChar) break;
      sameChar = m[1][0];
      starRun.push(lines[j]);
      widths.add(m[1].length);
      j++;
    }
    const isStarArt = starRun.length >= 2 && widths.size >= 2;

    // Otherwise measure a ramp: single-character tokens getting steadily
    // longer OR steadily shorter, since an inverted triangle is as common as an
    // upright one. The direction has to hold for the whole run and no two
    // lines may share a width — that is what keeps a flat block of equal-width
    // rows, which is a table of data, out of the art path.
    let rampEnd = i;
    let prevWidth = 0;
    let rampMax = 0;
    let direction = 0;
    if (!isStarArt) {
      while (rampEnd < lines.length) {
        const w = rampWidth(lines[rampEnd]);
        if (w === 0) break;
        if (prevWidth !== 0) {
          const step = w > prevWidth ? 1 : w < prevWidth ? -1 : 0;
          if (step === 0) break;
          if (direction === 0) direction = step;
          else if (step !== direction) break;
        }
        prevWidth = w;
        if (w > rampMax) rampMax = w;
        rampEnd++;
      }
    }
    const rampLen = rampEnd - i;
    const isRampArt = !isStarArt && rampLen >= 3 && rampMax >= 3;

    if (isStarArt || isRampArt) {
      let start = i;
      // `j` only advances for star art; a ramp's end is `rampEnd`. Using the
      // wrong one here pushed no lines and left `i` unchanged, which spins.
      const end = isStarArt ? j : rampEnd;
      // Pull in a single-character apex directly above star art, so the top of
      // the shape survives instead of being parsed as an empty bullet. Ramp art
      // already counts its apex: a one-token line is a valid ramp line.
      if (isStarArt) {
        const above = i > 0 ? lines[i - 1] : "";
        const apex = above.match(ART_APEX);
        if (apex && apex[1] === sameChar) {
          out.pop();
          start = i - 1;
        }
      }
      out.push("```text");
      for (let k = start; k < end; k++) out.push(lines[k]);
      out.push("```");
      i = end;
      continue;
    }

    out.push(line);
    i++;
  }

  return out.join("\n");
}

// Normalize messy bullet output to a single clean `- ` markdown bullet so
// ReactMarkdown renders exactly ONE list marker per point. Models sometimes
// emit `• Point`, `- • Point`, `• • Point`, or `-- Point`, which otherwise
// show up as an extra literal dot/text beside the CSS list marker.
function normalizeBullets(raw: string): string {
  const lines = raw.split("\n");
  let inFence = false;
  const out = lines.map((line) => {
    // Skip fenced code blocks (never touch code content).
    const fence = line.match(/^\s*`{3,}|^\s*~{3,}/);
    if (fence) {
      inFence = !inFence;
      return line;
    }
    if (inFence) return line;

    // Only normalize lines with <4 spaces of indent (4+ = indented code).
    if (/^\s{4,}\S/.test(line)) return line;

    // Leave thematic breaks alone (see THEMATIC_BREAK).
    if (THEMATIC_BREAK.test(line)) return line;

    // 1) Literal glyph(s) as the bullet: `• Point`, `• • Point` → `- Point`
    const glyph = line.match(`^(\\s*)(?:[${BULLET_GLYPHS}]+\\s+)+(\\S.*)$`);
    if (glyph) return `${glyph[1]}- ${glyph[2]}`;

    // 2) Dash/star bullet + stray glyph inside the item: `- • Point` → `- Point`
    const mixed = line.match(`^(\\s*)[-*+]\\s+[-*+${BULLET_GLYPHS}]+\\s+(\\S.*)$`);
    if (mixed) return `${mixed[1]}- ${mixed[2]}`;

    // 3) Doubled mark: `-- Point`, `** Point`, `++ Point` → `- Point`
    const doubled = line.match(/^(\s*)[-*+]{2,}\s+(\S.*)$/);
    if (doubled) return `${doubled[1]}- ${doubled[2]}`;

    return line;
  });
  return out.join("\n");
}

// Collapse runs of blank lines to a single blank line — but never inside a
// fenced block. Blank lines in code are semantically meaningful (they separate
// functions, paragraphs, sections), so squashing them silently corrupts any
// snippet the model pads out.
function collapseBlankLines(raw: string): string {
  const out: string[] = [];
  let inFence = false;
  let blanks = 0;
  for (const line of raw.split("\n")) {
    if (/^\s*(`{3,}|~{3,})/.test(line)) {
      inFence = !inFence;
      blanks = 0;
      out.push(line);
      continue;
    }
    if (inFence) {
      out.push(line);
      continue;
    }
    if (line.trim() === "") {
      blanks++;
      if (blanks <= 1) out.push(line);
      continue;
    }
    blanks = 0;
    out.push(line);
  }
  // Drop leading blank lines, but keep the indentation of the first content
  // line — a leading `trimStart()` would turn an indented code block into
  // prose.
  return out.join("\n").replace(/^(?:[ \t]*\n)+/, "");
}

function hastToText(node: HastNode | undefined): string {
  if (!node) return "";
  if (node.type === "text") return node.value || "";
  if (node.type === "element") {
    // An image has no text children, so a cell containing only one copied as an
    // empty string and the image silently disappeared. Its alt text is what the
    // author wrote for it, so that is the right stand-in.
    if (node.tagName === "img") {
      return String(node.properties?.alt ?? "");
    }
    let acc = "";
    for (const child of node.children || []) acc += hastToText(child);
    if (node.tagName === "tr") acc += "\n";
    else if (node.tagName === "td" || node.tagName === "th") acc += "\t";
    return acc;
  }
  return "";
}

/**
 * Terminal columns a string actually occupies.
 *
 * `[...cell].length` counts codepoints, which is wrong for CJK: a Han or kana
 * character is two columns wide in a monospace grid. Padding by codepoint count
 * left Japanese and Chinese tables visibly ragged when copied, and the app is
 * multilingual, so the source text is routinely in those scripts.
 */
function displayWidth(s: string): number {
  let width = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0) ?? 0;
    // Zero-width: combining marks, ZWJ/ZWNJ, variation selectors. They take up
    // no column at all, so counting them would over-pad every accented word.
    if (
      (cp >= 0x0300 && cp <= 0x036f) ||
      cp === 0x200b ||
      cp === 0x200c ||
      cp === 0x200d ||
      cp === 0xfe0f ||
      (cp >= 0xfe00 && cp <= 0xfe0f)
    ) {
      continue;
    }
    // East Asian Wide / Fullwidth, plus the emoji blocks that behave the same.
    const wide =
      (cp >= 0x1100 && cp <= 0x115f) || // Hangul Jamo
      (cp >= 0x2e80 && cp <= 0x303e) || // CJK radicals, kana punctuation
      (cp >= 0x3041 && cp <= 0x33ff) || // kana, CJK compatibility
      (cp >= 0x3400 && cp <= 0x4dbf) || // CJK ext A
      (cp >= 0x4e00 && cp <= 0x9fff) || // CJK unified
      (cp >= 0xa000 && cp <= 0xa4cf) || // Yi
      (cp >= 0xac00 && cp <= 0xd7a3) || // Hangul syllables
      (cp >= 0xf900 && cp <= 0xfaff) || // CJK compat ideographs
      (cp >= 0xfe30 && cp <= 0xfe6f) || // CJK compat forms
      (cp >= 0xff00 && cp <= 0xff60) || // Fullwidth forms
      (cp >= 0xffe0 && cp <= 0xffe6) ||
      (cp >= 0x1f300 && cp <= 0x1f64f) || // emoji
      (cp >= 0x1f900 && cp <= 0x1f9ff) ||
      (cp >= 0x20000 && cp <= 0x3fffd); // CJK ext B+
    width += wide ? 2 : 1;
  }
  return width;
}

const CELL_SEP = "  ";

// Pull each row's cells out of the hast <table> as real arrays, so ragged or
// single-column tables are handled correctly.
function extractTableRows(node: HastNode | undefined): string[][] {
  const out: string[][] = [];
  if (!node) return out;

  const collectCells = (n: HastNode, cells: HastNode[]) => {
    for (const child of n.children || []) {
      if (child.tagName === "td" || child.tagName === "th") cells.push(child);
      else collectCells(child, cells);
    }
  };

  const walk = (n: HastNode) => {
    if (n.tagName === "tr") {
      const cells: HastNode[] = [];
      collectCells(n, cells);
      out.push(
        cells.map((c) =>
          hastToText(c).replace(/\s*\n+\s*/g, " ").trim()
        )
      );
    }
    for (const child of n.children || []) walk(child);
  };

  walk(node);
  return out;
}

// Render rows as a plain-text aligned grid (padded columns) so pasting into a
// plain-text editor like Notepad still looks like a table.
function alignRows(rows: string[][]): string {
  if (rows.length === 0) return "";
  const nCols = Math.max(...rows.map((r) => r.length));
  const colWidths = Array(nCols).fill(0) as number[];
  for (const row of rows) {
    row.forEach((cell, i) => {
      colWidths[i] = Math.max(colWidths[i], displayWidth(cell));
    });
  }
  return rows
    .map((row) =>
      Array.from({ length: nCols }, (_, i) => {
        const cell = row[i] ?? "";
        return cell + " ".repeat(Math.max(colWidths[i] - displayWidth(cell), 0));
      }).join(CELL_SEP)
    )
    .join("\n");
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Build a real <table> so rich apps (Word, Sheets, Notion) keep the grid.
// The first row is emitted as <th>: it is the header in every GFM table, and
// pasting it as a plain <td> dropped the header semantics in exactly the apps
// this copy path exists for.
function buildRowsHtml(rows: string[][]): string {
  if (rows.length === 0) return "";
  const nCols = Math.max(...rows.map((r) => r.length));
  const cell = (content: string, isHeader: boolean) => {
    const tag = isHeader ? "th" : "td";
    const style = `border:1px solid #c5c5c5;padding:3px 8px${
      isHeader ? ";font-weight:600;background:#e5e5e5" : ""
    }`;
    return `<${tag} style="${style}">${escapeHtml(content)}</${tag}>`;
  };
  const body = rows
    .map((row, rowIndex) => {
      const isHeader = rowIndex === 0;
      const cells = Array.from({ length: nCols }, (_, i) =>
        cell(row[i] ?? "", isHeader)
      ).join("");
      return `<tr>${cells}</tr>`;
    })
    .join("");
  return `<table style="border-collapse:collapse;font-family:system-ui,'Segoe UI',sans-serif;font-size:12px">${body}</table>`;
}

function CopyChip({ text, html }: { text: string; html?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      if (html) {
        try {
          await navigator.clipboard.write([
            new ClipboardItem({
              "text/html": new Blob([html], { type: "text/html" }),
              "text/plain": new Blob([text], { type: "text/plain" }),
            }),
          ]);
        } catch {
          await navigator.clipboard.writeText(text);
        }
      } else {
        await navigator.clipboard.writeText(text);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      console.error("Failed to copy");
    }
  };

  return (
    <button
      onClick={handleCopy}
      className="dc-copy-chip flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition hover:bg-[#333333] hover:text-[#d4d4d4]"
    >
      {copied ? (
        <>
          <Check size={12} className="text-[#d4d4d4] dc-l-a" />
          <span>{t("code.copied")}</span>
        </>
      ) : (
        <>
          <Copy size={12} />
          <span>{t("code.copy")}</span>
        </>
      )}
    </button>
  );
}

function TableBlock({
  rows,
  children,
}: {
  rows: string[][];
  children: ReactNode;
}) {
  return (
    <div className="dc-table my-4 overflow-hidden rounded-md border border-[#333333] shadow-[0_8px_24px_rgba(0, 0, 0, 0.24)]">
      <div className="dc-table-scroll overflow-x-auto w-full max-w-full min-w-0 whitespace-nowrap">
        <table className="w-max min-w-full border-collapse text-[13px]">
          {children}
        </table>
      </div>
      <div className="dc-table-footer flex items-center justify-end border-t border-[#333333] bg-[#242424] px-3.5 py-2">
        <CopyChip text={alignRows(rows)} html={buildRowsHtml(rows)} />
      </div>
    </div>
  );
}

function PreBlock({ text }: { text: string }) {
  const t = useT();
  return (
    <div className="dc-pre-block my-3 overflow-hidden rounded-md border border-[#333333] shadow-[0_8px_24px_rgba(0, 0, 0, 0.24)]">
      <div className="dc-table-bar flex items-center justify-between border-b border-[#333333] bg-[#242424] px-3.5 py-1.5">
        <span className="text-[11px] font-mono uppercase tracking-wider text-[#9a9a9a]">
          {t("code.output")}
        </span>
      </div>
      <pre
        className="overflow-x-auto bg-[#121212] p-4 text-[13px] leading-relaxed text-[#d4d4d4] font-mono whitespace-pre-wrap break-words"
      >
        {text}
      </pre>
      <div className="dc-pre-footer flex items-center justify-end border-t border-[#333333] bg-[#242424] px-3.5 py-1.5">
        <CopyChip text={text} />
      </div>
    </div>
  );
}

export default function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const [themeMode, setThemeMode] = useState(getTheme);

  useEffect(() => {
    const sync = () => setThemeMode(getTheme());
    window.addEventListener(THEME_UPDATED_EVENT, sync);
    return () => window.removeEventListener(THEME_UPDATED_EVENT, sync);
  }, []);

  const isLight = themeMode === "light";

  // ✅ Clean content - CRLF, ASCII art, stray bullet glyphs, blank line runs
  const cleanContent = collapseBlankLines(
    normalizeBullets(fenceAsciiArt(normalizeLineEndings(content)))
  );

  return (
    <div className="dc-md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // ✅ Code blocks
          code({ className, children }) {
            // Language tags can carry non-word characters models actually emit:
            // `c++`, `c#`, `objective-c`, `f#`. `\w+` truncates those to `c` /
            // `objective`, which then highlights (and labels) the wrong language.
            const match = /language-(\S+)/.exec(className || "");
            const code = String(children).replace(/^\s+|\s+$/g, "");
            if (match) {
              const language = match[1].toLowerCase();
              return <CodeBlock language={language} code={code} isLight={isLight} />;
            }
            // Only `className`/`children` are ever passed here — never spread the
            // rest, or react-markdown's `node` prop leaks onto the DOM element.
            return (
              <code className="bg-[#242424] px-1.5 py-0.5 rounded-md text-[13px] text-[#d4d4d4] font-mono">
                {children}
              </code>
            );
          },

          // ✅ Tables
          table({ node, children }) {
            const rows = extractTableRows(node as HastNode);
            return <TableBlock rows={rows}>{children}</TableBlock>;
          },

          th({ children, style }) {
            return (
              <th style={style} className="dc-table-th px-3.5 py-2.5 text-left font-semibold text-[#f5f5f5] bg-[#242424] border-y border-[#333333] whitespace-nowrap first:rounded-tl-md last:rounded-tr-md">
                {children}
              </th>
            );
          },

          td({ children, style }) {
            return (
              <td style={style} className="dc-table-td px-3.5 py-2.5 align-top text-[13px] leading-relaxed text-[#d4d4d4] border-t border-[#333333] whitespace-nowrap min-w-[140px]">
                {children}
              </td>
            );
          },

          tr({ children }) {
            return <tr className="dc-table-row hover:bg-[#1a1a1a] transition-colors">{children}</tr>;
          },

          // ✅ Headers
          h1({ children }) {
            return <h1 className="text-2xl font-bold text-[#f5f5f5] mt-4 mb-2">{children}</h1>;
          },
          h2({ children }) {
            return <h2 className="text-xl font-bold text-[#f5f5f5] mt-3 mb-1.5">{children}</h2>;
          },
          h3({ children }) {
            return <h3 className="text-lg font-semibold text-[#f5f5f5] mt-2 mb-1">{children}</h3>;
          },
          h4({ children }) {
            return <h4 className="text-base font-semibold text-[#f5f5f5] mt-2 mb-0.5">{children}</h4>;
          },

          // ✅ Bold text
          strong({ children }) {
            return <strong className="font-semibold text-[#f5f5f5]">{children}</strong>;
          },

          // ✅ Lists
          ul({ children, className }) {
            // GFM task lists carry `contains-task-list` on the <ul> and
            // `task-list-item` on each <li>; without dropping the disc marker the
            // checkbox renders as "• ☐ done".
            const isTaskList = /contains-task-list/.test(className || "");
            return (
              <ul
                className={`${isTaskList ? "list-none pl-1" : "list-disc list-outside pl-5"} my-2 space-y-1.5 text-[#d4d4d4] marker:text-[#9a9a9a] [&>li>ul]:my-2 [&>li>ol]:my-2 ${className || ""}`}
              >
                {children}
              </ul>
            );
          },
ol({ children, className, start }) {
              return (
                <ol
                  start={start}
                  className={`list-decimal list-outside pl-5 my-2 space-y-1.5 text-[#d4d4d4] marker:text-[#9a9a9a] [&>li>ul]:mt-2 [&>li>ol]:mt-2 ${className || ""}`}
                >
                  {children}
                </ol>
              );
            },
          li({ children, className }) {
            const isTask = /task-list-item/.test(className || "");
            return (
              <li
                className={`leading-relaxed text-[#d4d4d4] ${isTask ? "pl-0" : "pl-1"} ${className || ""}`}
                style={isTask ? { listStyleType: "none" } : undefined}
              >
                {children}
              </li>
            );
          },

          // ✅ Task list checkbox (GFM `- [x]`). Not spread — see the note in `code`.
          input({ type, checked, disabled }) {
            if (type !== "checkbox") return <input type={type} />;
            return (
              <input
                type="checkbox"
                checked={checked}
                disabled={disabled ?? true}
                readOnly
                className="mr-1.5 align-middle h-[13px] w-[13px] accent-[#d4d4d4] dc-l-ac"
              />
            );
          },

          // ✅ Paragraphs - clean spacing, aligned type
          p({ children }) {
            return (
              <p className="my-1 text-[15px] leading-relaxed text-[#d4d4d4] [text-wrap:pretty]">
                {children}
              </p>
            );
          },

          // ✅ Line breaks (common in email / plain output)
          br() {
            return <br className="leading-relaxed" />;
          },

          // ✅ Blockquotes
          blockquote({ children }) {
            return (
              <blockquote className="border-l-4 border-[#d4d4d4] dc-l-ad pl-4 my-2 text-[#9a9a9a] italic">
                {children}
              </blockquote>
            );
          },

          // ✅ Horizontal rule
          hr() {
            return <hr className="border-[#333333] my-3" />;
          },

// ✅ Images
        img({ src, alt, title }) {
          // eslint-disable-next-line @next/next/no-img-element -- markdown images are remote passthrough
          return <img src={src} alt={alt} title={title} className="max-w-full rounded-md border border-[#333333] my-2" />;
        },

// ✅ Links
        a({ href, title, children }) {
          return (
            <a
              href={href}
              title={title}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#e5e5e5] dc-l-a hover:text-[#ffffff] dc-l-a underline transition"
            >
              {children}
            </a>
          );
        },

          // ✅ Pre tags - styled plain "output" blocks (no language = terminal output / email)
          pre({ children }) {
            const child = (Array.isArray(children) ? children[0] : children) as
              | (ReactElement & { props?: { className?: string; children?: unknown } })
              | undefined;
            const hasLang = /language-/.test(child?.props?.className || "");
            if (!hasLang) {
              const raw = String(child?.props?.children || "").trim();
              return <PreBlock text={raw} />;
            }
            return <div className="my-0">{children}</div>;
          },
        }}
      >
        {cleanContent}
      </ReactMarkdown>
    </div>
  );
}
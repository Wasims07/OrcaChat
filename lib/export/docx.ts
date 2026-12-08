import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  PageBreak,
  PageNumber,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  convertInchesToTwip,
} from "docx";

import { buildExportDocument, type Block, type ExportChat, type InlineRun, type ListItem } from "./model";

const CODE_STYLE = "SourceCode";
const CODE_CHAR_STYLE = "SourceCodeChar";
const INLINE_CODE_STYLE = "CodeInlineChar";
const HEADING_STYLES: Record<number, (typeof HeadingLevel)[keyof typeof HeadingLevel]> = {
  1: HeadingLevel.HEADING_1,
  2: HeadingLevel.HEADING_2,
  3: HeadingLevel.HEADING_3,
  4: HeadingLevel.HEADING_4,
  5: HeadingLevel.HEADING_5,
  6: HeadingLevel.HEADING_6,
};

const PAGE_WIDTH = convertInchesToTwip(8.5);
const PAGE_HEIGHT = convertInchesToTwip(11);
const MARGIN = convertInchesToTwip(0.9);
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

const COLOR = {
  text: "191919",
  textLight: "57606A",
  textMuted: "8B949E",
  heading: "111827",
  accent: "3B82F6",
  accentDark: "1D4ED8",
  codeBg: "F6F8FA",
  codeBorder: "D0D7DE",
  codeText: "CF222E",
  quoteBorder: "8B949E",
  quoteText: "444444",
  tableHeaderBg: "ECEFF1",
  tableBorder: "C8C8C8",
  tableStripe: "F8F9FA",
  divider: "C8C8C8",
  coverBg: "0F172A",
  coverText: "FFFFFF",
  coverMuted: "94A3B8",
  link: "0B57D0",
};

function textRuns(runs: InlineRun[], base: { size?: number; color?: string } = {}): TextRun[] {
  return runs.map((run) => {
    const options: {
      text: string;
      bold?: boolean;
      italics?: boolean;
      strike?: boolean;
      underline?: { type: "single" };
      size?: number;
      color?: string;
      style?: string;
    } = {
      text: run.text,
      bold: run.bold,
      italics: run.italic,
      strike: run.strike,
      underline: run.underline ? { type: "single" } : undefined,
      size: base.size,
      color: base.color,
    };
    if (run.code) options.style = INLINE_CODE_STYLE;
    return new TextRun(options);
  });
}

type ParagraphOptions = Exclude<ConstructorParameters<typeof Paragraph>[0], string>;

function inlineParagraph(runs: InlineRun[], extra: ParagraphOptions = {}): Paragraph {
  return new Paragraph({ ...extra, children: textRuns(runs) });
}

const QUOTE_STYLE = "Quote";

const MAX_NUMBERING_LEVEL = 8;
const BULLET_NUMBERING = "orcachat-export-bullet";
const DECIMAL_NUMBERING = "orcachat-export-decimal";

function pushListItem(
  out: (Paragraph | Table)[],
  item: ListItem,
  level: number,
  ordered: boolean
): void {
  out.push(
    new Paragraph({
      numbering: {
        reference: ordered ? DECIMAL_NUMBERING : BULLET_NUMBERING,
        level: Math.min(MAX_NUMBERING_LEVEL, level),
      },
      children: textRuns(item.runs),
      spacing: { after: 60 },
    })
  );
  pushListChildren(out, item.children, level + 1, ordered);
}

function pushListChildren(
  out: (Paragraph | Table)[],
  children: ListItem[] | undefined,
  level: number,
  ordered = false
): void {
  for (const child of children ?? []) {
    pushListItem(out, child, level, ordered);
  }
}

function imageParagraph(dataUrl: string, maxWidth: number): Paragraph[] {
  const match = /^data:image\/(png|jpeg|jpg|gif|webp|bmp);base64,(.+)$/i.exec(dataUrl);
  if (!match) return [];

  const subtype = match[1].toLowerCase();
  const type = (subtype === "jpeg" ? "jpg" : subtype) as "png" | "jpg" | "gif" | "bmp";
  if (!["png", "jpg", "gif", "bmp"].includes(type)) return [];

  try {
    const bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));

    return [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new ImageRun({
            data: bytes,
            type,
            transformation: { width: maxWidth, height: Math.round(maxWidth * 0.6) },
          }),
        ],
      }),
    ];
  } catch {
    return [];
  }
}

function tableFromBlock(block: Extract<Block, { kind: "table" }>): Table {
  const columnCount = Math.max(block.header.length, ...block.rows.map((r) => r.length), 1);
  const columnWidth = Math.floor(CONTENT_WIDTH / columnCount);

  const cell = (runs: InlineRun[], header: boolean): TableCell =>
    new TableCell({
      width: { size: columnWidth, type: WidthType.DXA },
      shading: header ? { type: ShadingType.CLEAR, fill: COLOR.tableHeaderBg, color: "auto" } : undefined,
      margins: { top: 80, bottom: 80, left: 120, right: 120 },
      children: [inlineParagraph(runs, { spacing: { before: 0, after: 0 } })],
    });

  return new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 1, color: COLOR.tableBorder },
      bottom: { style: BorderStyle.SINGLE, size: 1, color: COLOR.tableBorder },
      left: { style: BorderStyle.SINGLE, size: 1, color: COLOR.tableBorder },
      right: { style: BorderStyle.SINGLE, size: 1, color: COLOR.tableBorder },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: COLOR.tableBorder },
      insideVertical: { style: BorderStyle.SINGLE, size: 1, color: COLOR.tableBorder },
    },
    rows: [
      new TableRow({ tableHeader: true, children: Array.from({ length: columnCount }, (_, i) => cell(block.header[i] ?? [], true)) }),
      ...block.rows.map((row) => new TableRow({ children: Array.from({ length: columnCount }, (_, i) => cell(row[i] ?? [], false)) })),
    ],
  });
}

function blocksToChildren(blocks: Block[]): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  const imageWidth = Math.min(560, CONTENT_WIDTH / 14.4);

  blocks.forEach((block) => {
    switch (block.kind) {
      case "heading":
        out.push(inlineParagraph(block.runs, { heading: HEADING_STYLES[block.level], spacing: { before: 240, after: 120 } }));
        break;

      case "paragraph":
        out.push(inlineParagraph(block.runs, { spacing: { after: 160 } }));
        break;

      case "list":
        block.items.forEach((item) => {
          pushListItem(out, item, 0, block.ordered);
        });
        break;

      case "task":
        block.items.forEach((item) => {
          out.push(
            new Paragraph({
              spacing: { after: 60 },
              children: [new TextRun({ text: item.checked ? "☒  " : "☐  ", font: "Segoe UI Symbol" }), ...textRuns(item.runs)],
            })
          );
          pushListChildren(out, item.children, 1);
        });
        break;

      case "code": {
        const lines = block.text.replace(/\n$/, "").split("\n");
        out.push(
          new Paragraph({
            style: CODE_STYLE,
            shading: { type: ShadingType.CLEAR, fill: COLOR.codeBg },
            border: {
              top: { style: BorderStyle.SINGLE, size: 4, color: COLOR.codeBorder, space: 4 },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: COLOR.codeBorder, space: 4 },
              left: { style: BorderStyle.SINGLE, size: 4, color: COLOR.codeBorder, space: 4 },
              right: { style: BorderStyle.SINGLE, size: 4, color: COLOR.codeBorder, space: 4 },
            },
            children: lines.flatMap((line, index) => (index === 0 ? [new TextRun(line)] : [new TextRun({ text: line, break: 1 })])),
          })
        );
        break;
      }

      case "table":
        out.push(tableFromBlock(block));
        out.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
        break;

      case "quote":
        out.push(inlineParagraph(block.runs, { style: QUOTE_STYLE }));
        break;

      case "image": {
        const paragraphs = imageParagraph(block.dataUrl, imageWidth);
        if (paragraphs.length) out.push(...paragraphs);
        break;
      }

      case "divider":
        out.push(
          new Paragraph({
            border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: COLOR.divider, space: 1 } },
            spacing: { before: 120, after: 180 },
            children: [],
          })
        );
        break;

      default:
        break;
    }
  });

  return out;
}

function sourceParagraphs(sources: { title: string; url: string; snippet?: string }[]): Paragraph[] {
  if (!sources.length) return [];

  const out: Paragraph[] = [
    new Paragraph({
      spacing: { before: 200, after: 80 },
      children: [new TextRun({ text: "Sources", bold: true, size: 20, color: COLOR.textLight })],
    }),
  ];

  sources.forEach((source, i) => {
    const children: (TextRun | ExternalHyperlink)[] = [
      new TextRun({ text: `[${i + 1}] `, color: COLOR.textLight }),
      new ExternalHyperlink({
        link: source.url,
        children: [new TextRun({ text: source.title || source.url, style: "Hyperlink" })],
      }),
    ];
    out.push(new Paragraph({ spacing: { after: 40 }, children, indent: { left: convertInchesToTwip(0.15) } }));
  });

  return out;
}

function addCoverPage(body: (Paragraph | Table)[], title: string, meta: string[]): void {
  body.push(
    new Paragraph({
      spacing: { before: 2400 },
      children: [],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [new TextRun({ text: title, bold: true, size: 56, color: COLOR.heading, font: "Calibri" })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 400 },
      children: [new TextRun({ text: meta.join("  •  "), size: 22, color: COLOR.textMuted, italics: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 400 },
      children: [new TextRun({ text: "Generated by OrcaChat", size: 18, color: COLOR.textMuted })],
    }),
    new Paragraph({ children: [new PageBreak()] })
  );
}

export function buildDocx(chat: ExportChat, options: { document?: boolean } = {}): Document {
  const doc = buildExportDocument(chat);
  const body: (Paragraph | Table)[] = [];
  const asDocument = options.document === true;

  const meta: string[] = [];
  if (doc.createdAt) meta.push(new Date(doc.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }));
  meta.push(`${doc.turns.length} message${doc.turns.length === 1 ? "" : "s"}`);

  if (asDocument) {
    addCoverPage(body, doc.title, meta);
  } else {
    body.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(doc.title)] }));
    body.push(
      new Paragraph({
        spacing: { after: 320 },
        children: [new TextRun({ text: meta.join("  •  "), size: 19, color: COLOR.textMuted, italics: true })],
      })
    );
  }

  doc.turns.forEach((turn, index) => {
    if (index > 0 && !asDocument) {
      body.push(new Paragraph({ spacing: { before: 200, after: 200 }, children: [new PageBreak()] }));
    }

    if (!asDocument) {
      body.push(
        new Paragraph({
          spacing: { before: 240, after: 140 },
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: COLOR.divider, space: 4 } },
          children: [new TextRun({ text: turn.role === "user" ? "You" : "Assistant", bold: true, size: 24, color: COLOR.heading })],
        })
      );
    }

    body.push(...blocksToChildren(turn.blocks));
    body.push(...sourceParagraphs(turn.sources));
  });

  return new Document({
    creator: "OrcaChat",
    title: doc.title,
    description: "Exported from OrcaChat",
    background: { color: "FFFFFF" },
    styles: {
      default: {
        document: { run: { font: "Calibri", size: 22, color: COLOR.text } },
      },
      characterStyles: [
        { id: INLINE_CODE_STYLE, name: "Inline Code", run: { font: "Consolas", size: 19, color: COLOR.codeText } },
        { id: CODE_CHAR_STYLE, name: "Code Char", run: { font: "Consolas", size: 18 } },
      ],
      paragraphStyles: [
        {
          id: QUOTE_STYLE,
          name: "Quote",
          basedOn: "Normal",
          quickFormat: true,
          run: { italics: true, color: COLOR.quoteText },
          paragraph: {
            indent: { left: convertInchesToTwip(0.3) },
            border: { left: { style: BorderStyle.SINGLE, size: 12, color: COLOR.quoteBorder, space: 8 } },
            spacing: { before: 120, after: 120 },
          },
        },
        {
          id: CODE_STYLE,
          name: "Source Code",
          basedOn: "Normal",
          quickFormat: true,
          run: { font: "Consolas", size: 18 },
          paragraph: { spacing: { before: 120, after: 120, line: 240 } },
        },
      ],
    },
    numbering: {
      config: [
        {
          reference: BULLET_NUMBERING,
          levels: Array.from({ length: MAX_NUMBERING_LEVEL + 1 }, (_, level) => ({
            level,
            format: LevelFormat.BULLET,
            text: "•",
            alignment: AlignmentType.START,
            style: {
              paragraph: {
                indent: {
                  left: convertInchesToTwip(0.3 + level * 0.25),
                  hanging: convertInchesToTwip(0.18),
                },
              },
            },
          })),
        },
        {
          reference: DECIMAL_NUMBERING,
          levels: Array.from({ length: MAX_NUMBERING_LEVEL + 1 }, (_, level) => ({
            level,
            format: LevelFormat.DECIMAL,
            text: `%${level + 1}.`,
            alignment: AlignmentType.START,
            style: {
              paragraph: {
                indent: {
                  left: convertInchesToTwip(0.3 + level * 0.25),
                  hanging: convertInchesToTwip(0.18),
                },
              },
            },
          })),
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE_WIDTH, height: PAGE_HEIGHT },
            margin: { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [new TextRun({ text: doc.title, size: 18, color: COLOR.textMuted, italics: true })],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: "Page ", size: 18, color: COLOR.textMuted }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 18, color: COLOR.textMuted }),
                  new TextRun({ text: " of ", size: 18, color: COLOR.textMuted }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18, color: COLOR.textMuted }),
                ],
              }),
            ],
          }),
        },
        children: body,
      },
    ],
  });
}

export async function chatToDocxBlob(chat: ExportChat, options: { document?: boolean } = {}): Promise<Blob> {
  const buffer = await Packer.toBlob(buildDocx(chat, options));
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

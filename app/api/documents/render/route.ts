import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import os from "os";
import { execFile } from "child_process";
import { promisify } from "util";
import { DocumentSpecSchema } from "@/lib/documents/schema";
import { toGeneratedDocument } from "@/lib/documents/artifact";
import { buildChatPdf } from "@/lib/export/pdf";
import { buildPrintHtml } from "@/lib/export/pdf";
import { buildDocx } from "@/lib/export/docx";
import { Packer } from "docx";
import { cleanupOldDocuments } from "@/lib/documents/cleanup";

const STORE_DIR = path.join(os.tmpdir(), "orcachat-docs");
const MAX_OUTPUT_BYTES = 20 * 1024 * 1024;
const RENDER_TIMEOUT_MS = 60000;

const execFileAsync = promisify(execFile);

async function ensureStore() {
  await mkdir(STORE_DIR, { recursive: true });
}

function blocksToMarkdown(spec: ReturnType<typeof DocumentSpecSchema.parse>): string {
  const lines: string[] = [];
  if (spec.subtitle) lines.push(`*${spec.subtitle}*`);
  if (spec.author) lines.push(`Author: ${spec.author}`);
  if (spec.date) lines.push(`Date: ${spec.date}`);
  lines.push("");
  const blocks = [...spec.blocks];
  if (blocks.length && blocks[0].type === "heading" && blocks[0].level === 1 && blocks[0].text.trim().toLowerCase() === spec.title.trim().toLowerCase()) {
    blocks.shift();
  }
  for (const b of blocks) {
    switch (b.type) {
      case "heading":
        lines.push(`${"#".repeat(b.level)} ${b.text}`);
        lines.push("");
        break;
      case "paragraph":
        lines.push(b.runs.map((r) => r.text).join(""));
        lines.push("");
        break;
      case "bullet_list":
        for (const it of b.items) lines.push(`- ${it}`);
        lines.push("");
        break;
      case "numbered_list":
        b.items.forEach((it, i) => lines.push(`${i + 1}. ${it}`));
        lines.push("");
        break;
      case "code":
        lines.push("```" + (b.language || ""));
        lines.push(b.text);
        lines.push("```");
        lines.push("");
        break;
      case "quote":
        lines.push(`> ${b.text}${b.source ? ` — ${b.source}` : ""}`);
        lines.push("");
        break;
      case "divider":
        lines.push("---");
        lines.push("");
        break;
      case "page_break":
        lines.push("\\pagebreak");
        lines.push("");
        break;
      case "table":
        lines.push(`| ${b.columns.join(" | ")} |`);
        lines.push(`| ${b.columns.map(() => "---").join(" | ")} |`);
        for (const row of b.rows) lines.push(`| ${row.join(" | ")} |`);
        if (b.caption) lines.push(`*${b.caption}*`);
        lines.push("");
        break;
    }
  }
  return `# ${spec.title}\n\n${lines.join("\n")}`.trim();
}

function findChrome(): string | null {
  const env = process.env.CHROME_PATH;
  if (env) return env;
  const candidates: string[] = [];
  if (process.platform === "win32") {
    candidates.push("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe");
  } else if (process.platform === "darwin") {
    candidates.push("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium");
  } else {
    candidates.push("/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser");
  }
  const { existsSync } = require("fs");
  for (const c of candidates) if (existsSync(c)) return c;
  return null;
}

async function renderPdfWithChrome(htmlPath: string, outPath: string) {
  const chrome = findChrome();
  if (!chrome) throw new Error("Chrome not found");
  await execFileAsync(chrome, [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--no-pdf-header-footer",
    `--print-to-pdf=${outPath}`,
    htmlPath,
  ], { timeout: RENDER_TIMEOUT_MS });
}

export async function POST(req: NextRequest) {
  await ensureStore();
  await cleanupOldDocuments();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const { normalizeSpec } = await import("@/lib/documents/normalize");
  const parsed = DocumentSpecSchema.safeParse(normalizeSpec(body));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid document spec", details: parsed.error.flatten() }, { status: 400 });
  }
  const spec = parsed.data;
  const md = blocksToMarkdown(spec);
  const doc = toGeneratedDocument({ type: "report", markdown: md, title: spec.title });

  const id = (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const safeName = spec.filename.replace(/[^a-zA-Z0-9-_]/g, "-").slice(0, 60) || "document";
  const ext = spec.format === "pdf" ? "pdf" : "docx";
  const filename = `${safeName}.${ext}`;

  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("Render timed out")), RENDER_TIMEOUT_MS)
  );

  try {
    const renderWork = async () => {
      if (spec.format === "pdf") {
        // Try Chrome headless first
        const hasNonLatin = /[^\u0000-\u007F]/.test(md);
        if (hasNonLatin && !findChrome()) {
          return NextResponse.json({ error: "Render failed", message: "Chrome is required for this language" }, { status: 500 });
        }
        try {
          const html = buildPrintHtml(doc.asChat, { document: true });
          const isResume = spec.theme === "resume";
           const themeCss = `<style>@page{margin:${isResume?"0.6in":"0.8in"};} body{font-family:${spec.theme==="academic"?"Times New Roman":"Calibri"},serif;font-size:${isResume?"10.5pt":"11pt"};background:#fff;} .page{background:#fff;box-shadow:none;} h1,h2,h3{color:${spec.theme==="modern"?"#0F172A":"#111827"};break-after:avoid;} ${isResume?".page{padding:0!important;margin:0!important;box-shadow:none!important;} h1{font-size:16pt;margin:0 0 4px;} h2{font-size:12pt;margin:10px 0 4px;border-bottom:1px solid #999;padding-bottom:2px;} h3{font-size:11pt;margin:8px 0 2px;} p{margin:0 0 6px;} ul,ol{margin:0 0 6px;padding-left:16px;} li{margin-bottom:2px;}":""}</style>`;
          const themedHtml = html.replace("</head>", themeCss + "</head>");
          const htmlPath = path.join(STORE_DIR, `${id}.html`);
          const pdfPath = path.join(STORE_DIR, `${id}.pdf`);
          await writeFile(htmlPath, themedHtml);
          await renderPdfWithChrome(`file:///${htmlPath.replace(/\\/g, "/")}`, pdfPath);
          const { readFile, stat } = await import("fs/promises");
          const buf = await readFile(pdfPath);
          if (buf.length > MAX_OUTPUT_BYTES) throw new Error("Output too large");
          await writeFile(path.join(STORE_DIR, `${id}.json`), JSON.stringify({ spec, filename, pages: 0, size: buf.length }));
          return { id, filename, format: "pdf", size: buf.length, pages: 0, engine: "chrome" };
        } catch {
          // Fallback to jsPDF
          const pdf = buildChatPdf(doc.asChat, { document: true });
          const buf = Buffer.from(pdf.output("arraybuffer"));
          if (buf.length > MAX_OUTPUT_BYTES) throw new Error("Output too large");
          await writeFile(path.join(STORE_DIR, `${id}.pdf`), buf);
          await writeFile(path.join(STORE_DIR, `${id}.json`), JSON.stringify({ spec, filename, pages: pdf.getNumberOfPages(), size: buf.length }));
          return { id, filename, format: "pdf", size: buf.length, pages: pdf.getNumberOfPages(), engine: "jspdf" };
        }
      } else {
        const d = buildDocx(doc.asChat, { document: true });
        const buf = await Packer.toBuffer(d);
        if (buf.length > MAX_OUTPUT_BYTES) throw new Error("Output too large");
        await writeFile(path.join(STORE_DIR, `${id}.docx`), buf);
        await writeFile(path.join(STORE_DIR, `${id}.json`), JSON.stringify({ spec, filename, pages: 0, size: buf.length }));
        return { id, filename, format: "docx", size: buf.length, pages: 0, engine: "docx" };
      }
    };
    const result = await Promise.race([renderWork(), timeoutPromise]);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: "Render failed", message: String(e) }, { status: 500 });
  }
}
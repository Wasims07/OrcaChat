import { NextRequest, NextResponse } from "next/server";
import { readFile, stat } from "fs/promises";
import path from "path";
import os from "os";

const STORE_DIR = path.join(os.tmpdir(), "orcachat-docs");

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const format = (req.nextUrl.searchParams.get("format") || "").toLowerCase();
  const ext = format === "docx" ? "docx" : format === "pdf" ? "pdf" : null;
  // If no format given, read metadata to determine
  let meta: { filename?: string; format?: string } = {};
  try {
    const raw = await readFile(path.join(STORE_DIR, `${id}.json`), "utf8");
    meta = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const finalExt = ext || (meta.format === "docx" ? "docx" : "pdf");
  const filePath = path.join(STORE_DIR, `${id}.${finalExt}`);
  try {
    await stat(filePath);
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const buf = await readFile(filePath);
  const filename = (meta.filename || `document.${finalExt}`).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100);
  const contentType = finalExt === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const encoded = encodeURIComponent(filename);
  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${encoded}`,
      "Content-Length": String(buf.length),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
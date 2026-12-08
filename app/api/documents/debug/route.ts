import { NextRequest, NextResponse } from "next/server";
import { extractDocumentJson } from "@/lib/documents/parseDocumentJson";

export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const body = await req.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text : "";
  const spec = extractDocumentJson(text);
  if (!spec) return NextResponse.json({ error: "No valid document-json block" }, { status: 400 });
  // Forward to render
  const res = await fetch(new URL("/api/documents/render", req.url), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(spec),
  });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
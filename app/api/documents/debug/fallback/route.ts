import { NextRequest, NextResponse } from "next/server";
import { extractDocumentJson } from "@/lib/documents/parseDocumentJson";
import { detectDocumentRequest } from "@/lib/documents/detect";
import { markdownToSpec } from "@/lib/documents/markdownToSpec";

export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  const content = String(body?.content || "");
  const userMessage = String(body?.userMessage || "");
  const req2 = detectDocumentRequest(userMessage);
  let parsed = extractDocumentJson(content);
  if (!parsed && req2) {
    parsed = markdownToSpec(content, req2.format, /resume|cv/i.test(userMessage) ? "resume" : "professional");
  }
  return NextResponse.json({ detect: !!req2, req: req2, parsed });
}
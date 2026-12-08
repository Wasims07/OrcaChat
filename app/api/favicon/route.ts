import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const domain = req.nextUrl.searchParams.get("domain");
  if (!domain) return NextResponse.json({ error: "missing domain" }, { status: 400 });
  try {
    const res = await fetch(`https://${domain}/favicon.ico`, { redirect: "follow" });
    if (!res.ok) throw new Error("no favicon");
    const buf = await res.arrayBuffer();
    return new NextResponse(buf, { headers: { "Content-Type": res.headers.get("content-type") || "image/x-icon", "Cache-Control": "public, max-age=86400" } });
  } catch {
    // letter avatar fallback
    const letter = domain.charAt(0).toUpperCase();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" rx="6" fill="#2563EB"/><text x="16" y="22" font-size="18" text-anchor="middle" fill="white" font-family="sans-serif">${letter}</text></svg>`;
    return new NextResponse(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" } });
  }
}
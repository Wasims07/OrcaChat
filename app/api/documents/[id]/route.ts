import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import os from "os";

const STORE_DIR = path.join(os.tmpdir(), "orcachat-docs");

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const raw = await readFile(path.join(STORE_DIR, `${id}.json`), "utf8");
    return NextResponse.json(JSON.parse(raw));
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
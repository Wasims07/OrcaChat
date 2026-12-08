import { NextRequest, NextResponse } from "next/server";
import { cleanupOldDocuments } from "@/lib/documents/cleanup";
import { deleteChatDocuments } from "@/lib/documents/cleanup";

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ chatId: string }> }) {
  const { chatId } = await ctx.params;
  await deleteChatDocuments(chatId);
  return NextResponse.json({ ok: true });
}
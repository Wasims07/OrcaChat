import { readdir, stat, unlink } from "fs/promises";
import path from "path";
import os from "os";

const STORE_DIR = path.join(os.tmpdir(), "orcachat-docs");
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export async function cleanupOldDocuments() {
  try {
    const files = await readdir(STORE_DIR);
    const now = Date.now();
    for (const f of files) {
      const fp = path.join(STORE_DIR, f);
      try {
        const s = await stat(fp);
        if (now - s.mtimeMs > MAX_AGE_MS) await unlink(fp);
      } catch {}
    }
  } catch {}
}

export async function deleteChatDocuments(chatId: string) {
  try {
    const files = await readdir(STORE_DIR);
    for (const f of files) {
      if (f.startsWith(`${chatId}-`) || f.includes(chatId)) {
        await unlink(path.join(STORE_DIR, f)).catch(() => {});
      }
    }
  } catch {}
}
import { extractDocumentJson } from "./parseDocumentJson";

export type StripResult = {
  visibleText: string;
  hasBlock: boolean;
  block: ReturnType<typeof extractDocumentJson>;
  invalid: boolean;
};

function isDocumentFence(lang: string, content: string): boolean {
  const l = lang.trim().toLowerCase();
  if (l === "document-json") return true;
  if (l === "json" || l === "") {
    const c = content.trim();
    if (c.startsWith("{") && /"blocks"\s*:/.test(c) && (/"format"\s*:/.test(c) || /"title"\s*:/.test(c))) return true;
  }
  return false;
}

export function stripDocumentBlocks(text: string, opts?: { streaming?: boolean }): StripResult {
  const streaming = opts?.streaming ?? false;
  let visible = "";
  let hasBlock = false;
  let block: ReturnType<typeof extractDocumentJson> = null;
  let invalid = false;
  let lastIndex = 0;

  const fenceRe = /```([^\n]*)\n?([\s\S]*?)(```|$)/gi;
  let m: RegExpExecArray | null;
  // collect matches first
  const matches: RegExpExecArray[] = [];
  while ((m = fenceRe.exec(text)) !== null) matches.push(m);

  for (const match of matches) {
    const lang = match[1];
    const content = match[2];
    const closed = match[3] === "```";
    const isDoc = isDocumentFence(lang, content);
    // append text before this fence
    visible += text.slice(lastIndex, match.index);
    if (isDoc) {
      hasBlock = true;
      const fenced = "```" + lang + "\n" + content + (closed ? "```" : "");
      const parsed = extractDocumentJson(fenced);
      if (parsed) block = parsed;
      else invalid = true;
      if (!closed && streaming) {
        lastIndex = text.length;
        // stop processing further
        return { visibleText: visible.trim(), hasBlock, block, invalid };
      }
      // hide fence entirely
    } else {
      visible += match[0];
    }
    lastIndex = match.index + match[0].length;
  }
  visible += text.slice(lastIndex);

  // bare JSON object (no fence)
  if (!/```/.test(text)) {
    const parsed = extractDocumentJson(text);
    if (parsed) {
      hasBlock = true;
      block = parsed;
      visible = visible.replace(/\{[\s\S]*\}/, "").trim();
    } else if (/"blocks"\s*:/.test(text) && /\{[\s\S]*\}/.test(text)) {
      invalid = true;
      hasBlock = true;
      visible = visible.replace(/\{[\s\S]*\}/, "").trim();
    }
  }

  return { visibleText: visible.trim(), hasBlock, block, invalid };
}
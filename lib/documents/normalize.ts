export function normalizeBlock(b: any): any {
  if (!b || typeof b !== "object") return null;
  let type = String(b.type || b.kind || "").toLowerCase();
  // Aliases
  if (["list", "bullets", "ul", "bullet"].includes(type)) type = "bullet_list";
  if (["ordered_list", "ol", "numbered", "numbered_list"].includes(type)) type = "numbered_list";
  if (["h1", "h2", "h3", "heading"].includes(type)) type = "heading";
  if (["text", "p", "paragraph"].includes(type)) type = "paragraph";
  if (type === "h1") { b.level = 1; type = "heading"; }
  if (type === "h2") { b.level = 2; type = "heading"; }
  if (type === "h3") { b.level = 3; type = "heading"; }

  // Normalize heading
  if (type === "heading") {
    let level = Number(b.level ?? 1);
    if (!Number.isFinite(level)) level = 1;
    level = Math.min(3, Math.max(1, Math.round(level)));
    const text = String(b.text ?? b.content ?? "");
    return { type: "heading", level, text };
  }
  // Normalize paragraph
  if (type === "paragraph") {
    let runs: any[] = [];
    if (typeof b === "string") runs = [{ text: b }];
    else if (typeof b.text === "string" && !b.runs) runs = [{ text: b.text }];
    else if (typeof b.content === "string") runs = [{ text: b.content }];
    else if (Array.isArray(b.runs)) {
      runs = b.runs.map((r: any) => {
        if (typeof r === "string") return { text: r };
        return { text: String(r.text ?? r.content ?? ""), bold: r.bold, italic: r.italic, underline: r.underline, code: r.code, link: r.link };
      });
    } else if (Array.isArray(b.items)) {
      runs = b.items.map((it: any) => (typeof it === "string" ? { text: it } : { text: String(it.text ?? it) }));
    }
    if (runs.length === 0) runs = [{ text: String(b.text ?? "") }];
    return { type: "paragraph", runs };
  }
  // Lists
  if (type === "bullet_list" || type === "numbered_list") {
    const items = (b.items || b.list || []).map((it: any) => (typeof it === "string" ? it : String(it.text ?? it)));
    return { type, items };
  }
  // Table
  if (type === "table") {
    return { type: "table", columns: b.columns || [], rows: b.rows || [], caption: b.caption };
  }
  // Code
  if (type === "code") {
    return { type: "code", language: b.language, text: String(b.text ?? b.content ?? "") };
  }
  // Quote
  if (type === "quote" || type === "blockquote") {
    return { type: "quote", text: String(b.text ?? b.content ?? ""), source: b.source };
  }
  // Divider
  if (type === "divider" || type === "hr") return { type: "divider" };
  if (type === "page_break") return { type: "page_break" };
  if (type === "callout") return { type: "callout", style: b.style || "note", text: String(b.text ?? "") };
  if (process.env.NODE_ENV !== "production") console.log("[normalize] skipping unknown block type:", type);
  return null;
}

export function normalizeSpec(spec: any): any {
  if (!spec || typeof spec !== "object") return spec;
  if (Array.isArray(spec.blocks)) {
    spec.blocks = spec.blocks.map(normalizeBlock).filter(Boolean);
  }
  return spec;
}
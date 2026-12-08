import type { DocumentSpec } from "./schema";

export function specToPlainText(spec: DocumentSpec): string {
  const out: string[] = [spec.title];
  if (spec.subtitle) out.push(spec.subtitle);
  for (const b of spec.blocks) {
    switch (b.type) {
      case "heading": out.push(b.text); break;
      case "paragraph": out.push(b.runs.map((r) => r.text).join("")); break;
      case "bullet_list":
      case "numbered_list": out.push(...b.items); break;
      case "code": out.push(b.text); break;
      case "quote": out.push(b.text); break;
      case "table": out.push(b.columns.join(" | "), ...b.rows.map((r) => r.join(" | "))); break;
    }
  }
  return out.join("\n");
}
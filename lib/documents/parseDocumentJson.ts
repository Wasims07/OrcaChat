import { DocumentSpecSchema, type DocumentSpec } from "./schema";
import { normalizeSpec } from "./normalize";

function stripCommentsAndTrailingCommas(s: string): string {
  // Remove // comments
  s = s.replace(/\/\/[^\n]*/g, "");
  // Remove trailing commas before } or ]
  s = s.replace(/,(\s*[}\]])/g, "$1");
  return s;
}

function repairJson(s: string): string {
  // Single quotes -> double quotes (best effort)
  s = s.replace(/'([^']*)'/g, '"$1"');
  // Fix missing commas between adjacent objects/arrays
  s = s.replace(/}\s*{/g, "}, {");
  s = s.replace(/]\s*{/g, "], {");
  s = s.replace(/}\s*\[/g, "}, [");
  // Fix unescaped newlines inside strings (basic)
  s = s.replace(/"([^"]*)\n([^"]*)"/g, (m, a, b) => `"${a}\\n${b}"`);
  // Balance brackets/braces
  const openBrace = (s.match(/{/g) || []).length;
  const closeBrace = (s.match(/}/g) || []).length;
  const openBracket = (s.match(/\[/g) || []).length;
  const closeBracket = (s.match(/\]/g) || []).length;
  for (let i = 0; i < openBracket - closeBracket; i++) s += "]";
  for (let i = 0; i < openBrace - closeBrace; i++) s += "}";
  return s;
}

export function extractDocumentJson(text: string): DocumentSpec | null {
  // Try fenced blocks: document-json or json
  const fenceRe = /```(?:document-json|json)?\s*([\s\S]*?)```/gi;
  let m: RegExpExecArray | null;
  while ((m = fenceRe.exec(text)) !== null) {
    const candidate = stripCommentsAndTrailingCommas(m[1].trim());
    for (const c of [candidate, repairJson(candidate)]) {
      try {
        const parsed = normalizeSpec(JSON.parse(c));
        const result = DocumentSpecSchema.safeParse(parsed);
        if (result.success) return result.data;
      } catch {}
    }
    // Try to find a JSON object inside
    const objMatch = candidate.match(/\{[\s\S]*\}/);
    if (objMatch) {
      const c0 = stripCommentsAndTrailingCommas(objMatch[0]);
      for (const c of [c0, repairJson(c0)]) {
        try {
          const parsed = normalizeSpec(JSON.parse(c));
          const result = DocumentSpecSchema.safeParse(parsed);
          if (result.success) return result.data;
        } catch {}
      }
    }
  }
  // Fallback: search whole text for a JSON object
  const objMatch = text.match(/\{[\s\S]*\}/);
  if (objMatch) {
    const c0 = stripCommentsAndTrailingCommas(objMatch[0]);
    for (const c of [c0, repairJson(c0)]) {
      try {
        const parsed = normalizeSpec(JSON.parse(c));
        const result = DocumentSpecSchema.safeParse(parsed);
        if (result.success) return result.data;
      } catch {}
    }
  }
  return null;
}
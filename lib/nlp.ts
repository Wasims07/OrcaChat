export type QueryIntent =
  | "compare"
  | "translate"
  | "code"
  | "summarize"
  | "define"
  | "howto"
  | "general";

const INTENT_RULES: Array<[QueryIntent, RegExp]> = [
  [
    "compare",
    /\b(?:compare|versus|vs\.?)\b|difference\s+between|which\s+is\s+(?:better|best|bigger|faster|cheaper)\b|the\s+(?:pros|cons)\b|vs\.?\s*\.\.\./i,
  ],
  [
    "translate",
    /\btranslate\b|translation\b|how\s+do\s+(?:you|i)\s+say\b|say\s+(?:this\s+)?in\s+[a-z]+\b/i,
  ],
  [
    "code",
    /\bcode\b|write\s+a\s+(?:function|script|program|class|unit\s+test|regex)|fix\s+this\b|debug\b|compile\b|syntax\b|stack\s+trace\b|error\s+(?:in|from)\b/i,
  ],
  [
    "summarize",
    /\bsummar[iy]z|\btldr\b|tl;?dr|in\s+short\b|key\s+points\b|(?:a\s+)?summary\b|bullet(?:ed)?\s+points\b|main\s+takeaway\b/i,
  ],
  [
    "define",
    /\b(?:what['’]?s|whats|what)\s+(?:is|are)\b|define\b|what\s+does\b|meaning\b|difference\s+between\b|explain\s+(?:the\s+)?(?:concept|idea)\b/i,
  ],
  [
    "howto",
    /\bhow\s+(?:do|can|to|does|would|should|i)\b|steps?\s+to\b|walkthrough\b|tutorial\b|step-by-step\b|guide\b/i,
  ],
];

export const STOPWORDS: ReadonlySet<string> = new Set([
  "the","and","for","with","that","this","have","are","was","were","but","not","you","all","can","had","her","his","has","him","she","will","would","there","their","they","what","when","which","who","whom","why","how","your","yours","about","after","also","any","because","been","before","being","between","both","could","did","does","doing","each","even","few","from","get","got","into","its","just","more","most","other","our","ours","over","same","should","some","such","than","then","thing","things","those","through","too","under","until","up","very","way","while","do","done","etc","let","make","may","might","much","must","need","non","nor","now","of","off","once","only","put","said","say","says","see","seem","seems","seen","so","take","tell","them","use","used","using","want","well","went","us","me","my","im","it","a","an","be","to","in","on","i","not","com","http","https","www","like","know","really","actually","yes","no","okay","please","thanks","thank","hi","hello","hey"],
);

const TOKEN_SPLIT =
  /(?<=[a-z0-9])(?=[A-Z])|_|-|\.|,|!|\?|;|:|\s|[^\p{L}\p{N}]+/gu;
const VALID_TOKEN = /^[\p{L}\p{N}]+$/u;
const PURE_NUMBER = /^\d+$/;

export function classifyIntent(text: string | null | undefined): QueryIntent {
  const t = (text || "").slice(0, 400);
  if (!t.trim()) return "general";
  for (const [intent, re] of INTENT_RULES) {
    if (re.test(t)) return intent;
  }
  return "general";
}

function tokenize(text: string): string[] {
  return text
    .split(TOKEN_SPLIT)
    .map((t) => t.toLowerCase())
    .filter((t) => VALID_TOKEN.test(t) && t.length >= 3 && !PURE_NUMBER.test(t));
}

export function extractKeywords(
  text: string | null | undefined,
  max = 5
): string[] {
  if (!text) return [];
  const counts = new Map<string, number>();
  for (const t of tokenize(text)) {
    if (STOPWORDS.has(t)) continue;
    counts.set(t, (counts.get(t) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, max)
    .map(([word]) => word);
}

export function summarizeExtractive(
  text: string | null | undefined,
  maxSentences = 2
): string {
  if (!text) return "";
  const normalized = text.replace(/\s+/g, " ").trim();
  const sentences =
    normalized.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g)?.map((s) => s.trim()) ||
    [];
  const clean = sentences.filter((s) => s.length >= 3);
  if (clean.length === 0) return "";
  if (clean.length <= maxSentences) return clean.join(" ").trim();

  const keywords = new Set(extractKeywords(normalized, 8));
  const scored = clean.map((s, i) => {
    const tokens = tokenize(s);
    const hits = tokens.filter((t) => keywords.has(t)).length;
    const len = tokens.length;
    let score = len > 0 ? hits / len : 0;
    if (i === 0) score += 0.35;
    if (len < 4 || len > 60) score -= 0.2;
    return { s, i, score };
  });
  const picked = scored
    .slice()
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSentences)
    .sort((a, b) => a.i - b.i)
    .map(({ s }) => s);
  const out = picked.join(" ");
  return clean.indexOf(picked[picked.length - 1]!) < clean.length - 1
    ? `${out} …`
    : out;
}

export function intentGuide(intent: QueryIntent): string {
  switch (intent) {
    case "compare":
      return "The user is comparing things. Answer with a structured side-by-side comparison (table or parallel bullets) and a short verdict at the end.";
    case "translate":
      return "The user asked for a translation. Output only the translated text unless they explicitly ask for notes.";
    case "code":
      return "The user is asking about code. Prefer short runnable snippets with brief inline explanations, and call out any edge cases.";
    case "summarize":
      return "The user wants a summary. Lead with the conclusion and keep it concise, using short bullets where useful.";
    case "define":
      return "The user wants an explanation. Define it simply first, then add one short example.";
    case "howto":
      return "The user wants to do something. Answer step-by-step, in the order the steps should be executed.";
    default:
      return "";
  }
}
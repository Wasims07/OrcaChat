import { DOCUMENT_TYPES, type DocumentTypeId } from "./catalog";

/* =========================================
   DOCUMENT INTENT DETECTION
   =========================================
   Runs in the browser on the message the user is about to send. The point is
   to catch "write me a resume" and route it into Document mode without the user
   opening a menu first — but never to hijack an ordinary question.

   Two guards do most of the work:
     1. A generation verb is required. "what is a pdf" has none.
     2. An interrogative opener suppresses the match unless a real file format
        was asked for, so "how do I write a resume" stays a question while
        "how do I write a resume as a pdf" does not.
   ========================================= */

const GENERATE_VERBS = [
  "generate",
  "create",
  "make",
  "write",
  "draft",
  "prepare",
  "compose",
  "design",
  "build",
  "put together",
  "give me",
  "i need",
  "i want",
  "can you make",
  "can you write",
  "can you create",
  "can you generate",
  "can you draft",
  "could you write",
  "could you create",
  "help me write",
  "help me create",
  "help me draft",
  "write up",
];

const FORMAT_NOUNS = ["pdf", "docx", "word document", "word file", "word doc"];

const INTERROGATIVE_OPENERS = [
  "how",
  "what",
  "why",
  "when",
  "where",
  "who",
  "which",
  "is",
  "are",
  "do",
  "does",
  "did",
  "can",
  "could",
  "should",
  "would",
  "explain",
  "tell me about",
  "difference between",
];

/**
 * Openers that only LOOK interrogative because a document type starts with them.
 *
 * "invitation", "invoice" and "invitation letter" all begin with "in", and "is"
 * sits right behind them. Without this the guard below read "invitation for my
 * daughter's wedding" as a question starting "is..." and silently refused to
 * produce a document — a bare noun phrase is a request, not a question.
 *
 * Deliberately anchored to the FULL word, so "in" only excuses itself when it
 * IS the document noun and not when it is a real preposition ("invite Sarah in").
 */
const AMBIGUOUS_OPENERS = DOCUMENT_TYPES.filter((t) => t.keywords.length > 0)
  .flatMap((t) => t.keywords)
  .filter((k) => INTERROGATIVE_OPENERS.some((op) => k.startsWith(op)))
  .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

/**
 * True when the message opens like a real question.
 *
 * An opener only counts when it is a genuine interrogative — "is", "are", "can".
 * If the opening words are instead a document type that happens to begin the
 * same way, the message is a noun phrase and must not be suppressed.
 */
function opensInterrogative(text: string): boolean {
  const opening = text.trim().split(/[\s,.:;!?]+/, 1)[0] ?? "";
  if (!opening) return false;
  if (AMBIGUOUS_OPENERS.some((k) => new RegExp(`^${k}\\b`, "i").test(opening))) return false;
  return INTERROGATIVE_RE.test(text);
}

export type DocumentRequest = {
  type: DocumentTypeId;
  /** The file format the user named, if any. PDF is the default target. */
  format: "pdf" | "docx";
  /** True when the user explicitly asked for a .docx. */
  requestedDocx: boolean;
};

const escapeRe = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Every keyword across every type, longest first. Matching the longest keyword
 * globally — rather than taking the first type in catalog order — is what makes
 * "recommendation letter" resolve to the recommendation template instead of the
 * generic letter one.
 */
const KEYWORD_MATCHERS: { type: DocumentTypeId; keyword: string; re: RegExp }[] = DOCUMENT_TYPES.filter((t) => t.id !== "generic")
  .flatMap((type) => type.keywords.map((keyword) => ({ type: type.id, keyword, re: new RegExp(`\\b${escapeRe(keyword)}\\b`, "i") })))
  .sort((a, b) => b.keyword.length - a.keyword.length);

const GENERATE_RE = new RegExp(`\\b(?:${GENERATE_VERBS.map(escapeRe).join("|")})\\b`, "i");
const FORMAT_RE = new RegExp(`\\b(?:${FORMAT_NOUNS.map(escapeRe).join("|")})\\b`, "i");
const DOCX_RE = /\b(docx|word\s+(document|file|doc))\b/i;
const INTERROGATIVE_RE = new RegExp(`^(?:${INTERROGATIVE_OPENERS.map(escapeRe).join("|")})\\b`, "i");

/**
 * True when the message OPENS with a document-type noun — "invitation for my
 * daughter's wedding", "resume for a data analyst", "agenda for tomorrow".
 *
 * These are bare noun phrases: a document name followed by its details, with no
 * verb at all. They are unmistakably requests, and requiring a generation verb
 * made them fail, which is why "invitation for my daughter's wedding" produced
 * an ordinary chat reply while "create an invitation" produced a document.
 *
 * Anchored to the START of the message on purpose. Matching anywhere would
 * re-introduce the hijack the verb requirement exists to prevent — "is a resume
 * still needed" mentions a resume but is a question, and it is caught by the
 * interrogative guard regardless.
 */
function opensWithDocumentNoun(text: string): boolean {
  const head = text.trim().split(/[\s,.:;!?]+/, 1)[0] ?? "";
  if (!head) return false;
  return LEADING_NOUNS.some((k) => new RegExp(`^${k}\\b`, "i").test(head));
}

/** Document keywords that can plausibly open a message, longest first. */
const LEADING_NOUNS = DOCUMENT_TYPES.filter((t) => t.id !== "generic")
  .flatMap((t) => t.keywords)
  .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .sort((a, b) => b.length - a.length);

/**
 * True when the message reads as a request to author a document, and which kind.
 * Returns null for ordinary questions — including questions *about* PDFs.
 */
export function detectDocumentRequest(text: string | null | undefined): DocumentRequest | null {
  // Normalize common typos for document nouns.
  let normalized = (text ?? "").trim();
  normalized = normalized.replace(/\breusme\b/gi, "resume");
  normalized = normalized.replace(/\bresum\b/gi, "resume");
  normalized = normalized.replace(/\bcoverletter\b/gi, "cover letter");
  normalized = normalized.replace(/\bcurriculumvitae\b/gi, "curriculum vitae");
  // Fuzzy: if a word is within edit distance 1 of "resume", treat as resume
  normalized = normalized.replace(/\b\w+\b/g, (w) => {
    if (w.toLowerCase() === "resume") return w;
    if (levenshtein(w.toLowerCase(), "resume") <= 1) return "resume";
    return w;
  });
  const raw = normalized;
  if (raw.length < 3) return null;

  const hasGenerateVerb = GENERATE_RE.test(raw);
  const formatMatch = FORMAT_RE.exec(raw);
  const wantsDocx = DOCX_RE.test(raw);
  const bareNounPhrase = opensWithDocumentNoun(raw);

  // A format noun alone is not enough: "what is a pdf" and "pdf vs docx" are
  // questions about the formats, not requests to produce one.
  if (!hasGenerateVerb && !bareNounPhrase) return null;

  // "how do I write a resume" is advice, not a document. An explicit file
  // format request overrides the guard.
  if (opensInterrogative(raw) && !formatMatch && !wantsDocx) return null;

  let type: DocumentTypeId = "generic";
  for (const matcher of KEYWORD_MATCHERS) {
    if (matcher.re.test(raw)) {
      type = matcher.type;
      break;
    }
  }

  // A named type with no generation verb still counts when a format was asked
  // for, e.g. "resume as a pdf" — but only for the type keywords above.
  if (type === "generic" && !formatMatch && !wantsDocx) return null;

  return {
    type,
    format: wantsDocx ? "docx" : "pdf",
    requestedDocx: wantsDocx,
  };
}

/** Whether the composer should switch to Document mode for this message. */
export function shouldUseDocumentMode(text: string | null | undefined): boolean {
  return detectDocumentRequest(text) !== null;
}

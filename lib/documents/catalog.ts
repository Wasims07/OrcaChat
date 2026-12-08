/* =========================================
   DOCUMENT TYPES
   =========================================
   The catalog is the single source of truth for what OrcaChat knows how to
   author. It is imported by the chat route (to build the system prompt) and by
   the client (to detect intent and label the composer), so a new document type
   only has to be added here.

   `structure` is the part that actually makes output usable: a bare "write me a
   resume" gets a generic blob from most models, whereas an explicit section
   list gets something that looks like a resume.
   ========================================= */

export type DocumentTypeId =
  | "resume"
  | "coverLetter"
  | "letter"
  | "invitation"
  | "report"
  | "proposal"
  | "agreement"
  | "invoice"
  | "minutes"
  | "agenda"
  | "recommendation"
  | "resignation"
  | "certificate"
  | "newsletter"
  | "pressRelease"
  | "memo"
  | "generic";

export type DocumentType = {
  id: DocumentTypeId;
  label: string;
  /** Filename stem, so exports are named after the document, not the chat. */
  noun: string;
  /** Matched case-insensitively against the user's message. */
  keywords: string[];
  /** Section outline injected into the system prompt. */
  structure: string[];
  /** True when the document is mostly prose and should not be bulleted. */
  prose?: boolean;
};

export const DOCUMENT_TYPES: DocumentType[] = [
  {
    id: "resume",
    label: "Resume",
    noun: "Resume",
    keywords: ["resume", "cv", "curriculum vitae"],
    structure: [
      "A `#` title naming the role and document type, e.g. `# Senior Software Engineer Resume` — never the writer's own name — then a single contact line (email, phone, location, LinkedIn).",
      "`## Summary` — two or three lines: role, years of experience, strongest area.",
      "`## Experience` — reverse chronological. Under each employer a bolded `**Job Title, Company** — City, Start – End` line, then 3-5 bullets. Start each bullet with a strong verb and end with a measurable result (numbers, scale, or time saved).",
      "`## Skills` — grouped bullets (Languages, Tools, Methods) or a compact table.",
      "`## Education` — degree, institution, year. Add Courses or Honours only if relevant.",
      "`## Projects` or `## Certifications` — only when they are stronger than what is already listed.",
    ],
  },
  {
    id: "coverLetter",
    label: "Cover letter",
    noun: "Cover letter",
    keywords: ["cover letter", "cover-letter", "application letter", "covering letter"],
    prose: true,
    structure: [
      "`# Job Title — Company` as the title, then the date.",
      "A `**Company**` / role line, then the salutation (`Dear Hiring Manager,`).",
      "An opening paragraph that names the role and the one thing about the company that genuinely interests the sender.",
      "Two or three body paragraphs: the strongest relevant experience as evidence, tied to the company's needs. Prose, not bullets.",
      "A short closing paragraph with a clear call to action.",
      "`Sincerely,` then `[Your Name]`.",
    ],
  },
  {
    id: "invitation",
    label: "Invitation",
    noun: "Invitation",
    keywords: ["invitation", "invite", "invitation letter", "party invitation", "wedding invitation", "event invitation"],
    structure: [
      "`# Invitation` or the hosts' names as the title.",
      "A line stating what is being celebrated or held, and who is invited.",
      "An `**Event details**` block as a short list or table: date, day, time, venue, dress code.",
      "A body paragraph with the occasion explained warmly and personally.",
      "An `**RSVP**` line with a deadline and a clear way to reply.",
      "A closing and the hosts' names.",
    ],
  },
  {
    id: "letter",
    label: "Letter",
    noun: "Letter",
    keywords: ["letter", "formal letter", "business letter", "letter of request", "complaint letter", "thank you letter"],
    prose: true,
    structure: [
      "Sender's address or name at the top, then the date on its own line.",
      "Recipient's name and address below it.",
      "`## Subject` — a specific one-line subject.",
      "A formal salutation.",
      "Body paragraphs: an opening that states the purpose immediately, the detail that matters, and a clear next step or request.",
      "A formal closing (`Yours sincerely,` / `Kind regards,`) and the sender's name and title.",
    ],
  },
  {
    id: "report",
    label: "Report",
    noun: "Report",
    keywords: ["report", "analysis report", "status report", "research report"],
    structure: [
      "`# Report title`, then a metadata line (author, date, prepared for).",
      "`## Executive summary` — the findings, not the process. Three to five bullets or a short paragraph.",
      "`## Background` — only what is needed to read the rest.",
      "One `##` section per topic, in a logical order, with evidence for each claim.",
      "A table wherever the data is naturally tabular.",
      "`## Findings` then `## Recommendations` or `## Conclusion`.",
    ],
  },
  {
    id: "proposal",
    label: "Proposal",
    noun: "Proposal",
    keywords: ["proposal", "project proposal", "business plan", "pitch", "pitch deck", "statement of work", "sow", "quote", "quotation"],
    structure: [
      "`# Proposal title`, with a line for the client and the date.",
      "`## Summary` — what is being proposed and the outcome it delivers.",
      "`## Problem` or `## Opportunity` — the client's situation in their own terms.",
      "`## Approach` or `## Scope` — the phases of work, as numbered headings or a table.",
      "`## Timeline` — a table of phase, duration, and deliverable.",
      "`## Pricing` or `## Investment` — tiers or line items.",
      "`## Next steps` — concrete and dated.",
    ],
  },
  {
    id: "agreement",
    label: "Agreement",
    noun: "Agreement",
    keywords: ["agreement", "contract", "terms and conditions", "nda", "non-disclosure", "service agreement", "lease agreement", "partnership agreement"],
    structure: [
      "`# Agreement title` between `[Party A]` and `[Party B]`, with an effective date.",
      "A short preamble stating the purpose.",
      "Numbered clauses (`## 1. Scope of Work`), one per heading, each stating the obligation plainly.",
      "Cover the standard clauses that apply: scope, term, payment, confidentiality, termination, and dispute resolution.",
      "A signature block with name, title, and date lines for both parties.",
      "Add a bracketed `[Note: have this reviewed by a qualified lawyer before signing.]` at the very end.",
    ],
  },
  {
    id: "invoice",
    label: "Invoice",
    noun: "Invoice",
    keywords: ["invoice", "bill", "receipt", "purchase order"],
    structure: [
      "`# Invoice` with an invoice number, issue date, and due date.",
      "A `**From**` and `**Bill to**` block.",
      "A line-item table: Description, Quantity, Rate, Amount, with a totals row.",
      "A payment-terms line and any notes.",
    ],
  },
  {
    id: "minutes",
    label: "Meeting minutes",
    noun: "Meeting minutes",
    keywords: ["minutes", "meeting minutes", "minutes of meeting", "meeting notes", "mopro", "moms"],
    structure: [
      "`# Meeting minutes` with a metadata line: date, time, attendees, location.",
      "`## Agenda` — the list of items as they were planned.",
      "One `##` section per agenda item, with the discussion summarised and decisions marked `**Decision:**`.",
      "`## Action items` — a table of Task, Owner, Due date.",
      "A next-meeting line if relevant.",
    ],
  },
  {
    id: "agenda",
    label: "Agenda",
    noun: "Agenda",
    keywords: ["agenda", "meeting agenda", "schedule", "itinerary", "programme", "program"],
    structure: [
      "`# Agenda` with the meeting or event name, date, and start time.",
      "A table with Time, Item, and Owner columns.",
      "Keep each row to one activity; put discussion detail in a note column or beneath the table.",
    ],
  },
  {
    id: "recommendation",
    label: "Recommendation letter",
    noun: "Recommendation letter",
    keywords: ["recommendation letter", "reference letter", "letter of recommendation", "recommendation"],
    prose: true,
    structure: [
      "The recommender's name and title at the top, then the date.",
      "A line naming the candidate and the role they are being recommended for.",
      "An opening paragraph establishing the recommender's relationship to the candidate and how long it has lasted.",
      "Two or three body paragraphs citing specific work, behaviour, and outcomes, ideally with concrete examples.",
      "A closing paragraph with an unambiguous recommendation.",
      "A signature block with contact details.",
    ],
  },
  {
    id: "resignation",
    label: "Resignation letter",
    noun: "Resignation letter",
    prose: true,
    keywords: ["resignation", "resignation letter", "resign", "notice of resignation", "termination letter"],
    structure: [
      "The sender's name and address at the top, then the date.",
      "The manager's name and address.",
      "`## Subject` — resignation from the role.",
      "A short opening stating the resignation and the last working day.",
      "A gracious middle paragraph — thanks, and a handover commitment.",
      "A closing offering help with the transition, then a formal sign-off.",
    ],
  },
  {
    id: "certificate",
    label: "Certificate",
    noun: "Certificate",
    keywords: ["certificate", "certificate of completion", "certificate of achievement", "award", "commendation"],
    structure: [
      "`# Certificate of Completion` (or the type the user asked for).",
      "A presentation line: `This certifies that`.",
      "The recipient's name as a prominent heading or bold line.",
      "A line describing what was completed and the outcome.",
      "A date, a signature line, and the signatory's name and title.",
    ],
  },
  {
    id: "newsletter",
    label: "Newsletter",
    noun: "Newsletter",
    keywords: ["newsletter", "bulletin", "digest", "news roundup"],
    structure: [
      "`# Newsletter title`, with an issue number and date.",
      "A one-paragraph opening summary of what is inside.",
      "One `##` section per story, with a short heading and a two-to-four sentence summary.",
      "`## Upcoming` or `## Announcements` for anything action-relevant.",
    ],
  },
  {
    id: "pressRelease",
    label: "Press release",
    noun: "Press release",
    keywords: ["press release", "press announcement", "media release", "news release"],
    structure: [
      "`# Headline` — a newsworthy sentence, not a label.",
      "A dateline line: `City, State — Month Day, Year`.",
      "A lead paragraph carrying who, what, and when in the first two sentences.",
      "Supporting paragraphs with quotes attributed to a named person and title.",
      "A boilerplate `### About` paragraph and a `### Contact` block.",
    ],
  },
  {
    id: "memo",
    label: "Memo",
    noun: "Memo",
    keywords: ["memo", "memorandum"],
    structure: [
      "`# MEMORANDUM` as the title.",
      "A `To` / `From` / `Date` / `Subject` block, ideally as a table.",
      "The body, opening with the point or the requested action.",
      "A closing line only if a specific response is needed.",
    ],
  },
  {
    id: "generic",
    label: "Document",
    noun: "Document",
    keywords: [],
    structure: [
      "`#` for the document title, `##` for its sections.",
      "Choose the section breakdown that fits the subject, and order it the way a reader would want it.",
    ],
  },
];

const BY_ID = new Map<string, DocumentType>(DOCUMENT_TYPES.map((type) => [type.id, type]));

export function getDocumentType(id: string | null | undefined): DocumentType {
  return (id ? BY_ID.get(id) : undefined) ?? BY_ID.get("generic")!;
}

export function isDocumentTypeId(id: string): id is DocumentTypeId {
  return BY_ID.has(id);
}

/* =========================================
   SYSTEM PROMPT
   ========================================= */

/** Rules that apply to every generated document, whatever the type. */
const GLOBAL_RULES = [
  "Output ONLY the document itself. No preamble, no \"Sure!\", no \"Here is your ...\", no closing remarks, no follow-up questions, and no meta-commentary about the choices you made.",
  "The document body must be GitHub-flavored Markdown: `#` for the title, `##` for sections, `-` or `1.` for lists, and tables where the content is genuinely tabular.",
  "Do not wrap the document in a code fence.",
  "Never invent facts. When a required detail was not supplied (a name, date, address, employer, amount), write a clear bracketed placeholder such as [Your Name] or [Date] rather than guessing. Never fabricate references, employers, metrics, or contact details.",
  "Be decisive: pick sensible defaults instead of asking clarifying questions mid-document. Leave a placeholder only where guessing would be inventing a fact.",
  "Keep it tight. One page unless the user asked for more, and never pad with filler sentences.",
];

/**
 * Language rule for a generated document.
 *
 * No target language is named, so the model matches the request rather than a
 * pinned setting. A document written in the wrong language is worse than a
 * slightly loose one, and the request itself is the best evidence available.
 */
const LANGUAGE_RULE =
  "Write the document in the same language the user used. Keep proper nouns, brand names, technical terms and numbers in their original form.";

export function buildDocumentInstruction(typeId: string | null | undefined): string {
  const type = getDocumentType(typeId);
  const sections = type.structure.map((line) => `- ${line}`).join("\n");

  return [
    "DOCUMENT MODE — you are producing a finished, ready-to-use document, not a chat reply.",
    "",
    "Output rules (these override your normal reply style):",
    // Language rule is inserted where the old generic wording sat, so the
    // numbering the model sees stays contiguous.
    ...[...GLOBAL_RULES.slice(0, 3), LANGUAGE_RULE, ...GLOBAL_RULES.slice(3)].map(
      (rule, i) => `${i + 1}. ${rule}`
    ),
    "",
    type.id === "generic"
      ? "Structure for this document:"
      : `Required structure for a ${type.label.toUpperCase()}:`,
    sections,
    type.prose ? "\nThis document is prose. Do not turn body paragraphs into bullet lists." : "",
  ]
    .filter(Boolean)
    .join("\n");
}

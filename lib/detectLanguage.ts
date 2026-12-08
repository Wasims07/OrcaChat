// Lightweight language guesser. Its only remaining consumer is the Web Speech
// language tag in the composer, so it runs in the browser and must stay small —
// it contains NO statistical language models.
//
// Strategy (spoken dictation is short and often defeats statistical guessers):
//  1. SCRIPT DOMINANCE: a script (Devanagari, Malayalam, Arabic, CJK…) only
//     "wins" if it accounts for a large share of the text's letters. A quoted
//     foreign word inside an English phrase must NOT flip it.
//  2. Latin-script stopword scoring (covers ~25 major languages reliably,
//     with a bias toward English when two languages tie).
//
// It previously also hinted the model's reply language on the server, layered
// with `franc`. That feature is gone — the Settings language now switches the
// interface only — so the `franc` dependency went with it.

const MIN_SCRIPT_SHARE = 0.35;

// Script Unicode ranges as [start, end] codepoint pairs. Only LETTERS
// (category L) inside a range count toward its share, so vowel signs and
// combining marks never inflate the ratio.
const SCRIPT_RANGES: Array<[number, number, string]> = [
  [0x3040, 0x30ff, "Japanese"],
  [0xac00, 0xd7af, "Korean"],
  [0x4e00, 0x9fff, "Chinese"],
  [0x0600, 0x06ff, "Arabic"], // Persian is refined separately
  [0x0370, 0x03ff, "Greek"],
  [0x0530, 0x058f, "Armenian"],
  [0x10a0, 0x10ff, "Georgian"],
  // Indic scripts (Devanagari handled separately — it maps to several languages)
  [0x0980, 0x09ff, "Bengali"],
  [0x0a00, 0x0a7f, "Punjabi"],
  [0x0a80, 0x0aff, "Gujarati"],
  [0x0b00, 0x0b7f, "Odia"],
  [0x0b80, 0x0bff, "Tamil"],
  [0x0c00, 0x0c7f, "Telugu"],
  [0x0c80, 0x0cff, "Kannada"],
  [0x0d00, 0x0d7f, "Malayalam"],
  [0x0d80, 0x0dff, "Sinhala"],
];

const CYRILLIC_START = 0x0400;
const CYRILLIC_END = 0x04ff;
const DEVANAGARI_START = 0x0900;
const DEVANAGARI_END = 0x097f;
// Persian-only letters: پ چ ژ گ ی (used to prefer Persian over generic Arabic).
const PERSIAN_LETTERS = /[\u067e\u0686\u0698\u06af\u06cc]/;
// Ukrainian-only letters (і, ї, є, ґ) — strong signal on short text.
const UKRAINIAN_LETTERS = /[\u0456\u0457\u0454\u0491]/;

const CYRILLIC_FALLBACK: Record<string, string> = {
  rus: "Russian",
  ukr: "Ukrainian",
  bul: "Bulgarian",
  bel: "Belarusian",
  srp: "Serbian",
  mkd: "Macedonian",
};

const LATIN_STOPWORDS: Record<string, Set<string>> = {
  English: new Set(["the", "and", "you", "that", "this", "your", "with", "have", "are", "from", "for", "please", "help", "what", "how", "why", "can", "was", "his", "her", "they", "there"]),
  Spanish: new Set(["el", "la", "los", "las", "y", "que", "por", "para", "con", "una", "como", "está", "muy", "gracias", "puedes"]),
  French: new Set(["le", "la", "les", "et", "que", "pas", "pour", "avec", "une", "ce", "je", "merci", "vous", "est", "pouvez"]),
  German: new Set(["der", "die", "das", "und", "ich", "sie", "für", "mit", "nicht", "ein", "wie", "danke", "bitte", "kannst", "guten", "tag", "vielen", "grüße", "schön", "helfen"]),
  Italian: new Set(["il", "lo", "la", "e", "che", "per", "con", "una", "perché", "come", "sono", "grazie", "puoi", "mi"]),
  Portuguese: new Set(["o", "a", "os", "as", "e", "que", "para", "com", "uma", "como", "por", "obrigado", "você", "pode"]),
  Dutch: new Set(["de", "het", "een", "en", "ik", "je", "voor", "met", "niet", "wat", "hoe", "dank", "alsjeblieft", "kun"]),
  Turkish: new Set(["bir", "ve", "için", "ile", "de", "da", "ben", "sen", "bu", "şu", "nasıl", "teşekkür", "yapabilir"]),
  Indonesian: new Set(["yang", "dan", "ini", "itu", "untuk", "dengan", "saya", "kamu", "apa", "bagaimana", "terima", "kasih", "bisa"]),
  Norwegian: new Set(["og", "er", "ikke", "jeg", "det", "på", "takk", "hei", "ein", "hva", "hvordan", "for", "kan"]),
  Swedish: new Set(["och", "jag", "det", "att", "som", "för", "med", "inte", "ett", "hur", "tack", "var", "kan"]),
  Danish: new Set(["og", "er", "jeg", "det", "til", "tak", "hvordan", "kan", "hjælp", "ikke", "hvad", "med"]),
  Polish: new Set(["i", "nie", "się", "to", "że", "tak", "dla", "jak", "czy", "jest", "dziękuję", "proszę", "możesz"]),
  Vietnamese: new Set(["và", "của", "là", "không", "tôi", "bạn", "một", "cho", "như", "giúp", "cảm", "ơn", "có thể"]),
  Czech: new Set(["a", "je", "pro", "na", "jak", "děkuji", "prosím", "jste", "můžete", "něco", "to", "se", "diky", "díky", "moc", "vás", "vas", "ano"]),
  Romanian: new Set(["și", "este", "cu", "pentru", "ca", "mulțumesc", "dacă", "puteți", "ajutor", "un", "o", "nu"]),
  Hungarian: new Set(["és", "a", "az", "hogy", "kérjük", "köszönöm", "tud", "segít", "mit", "nagyon", "nem", "is"]),
  Finnish: new Set(["ja", "on", "minä", "sinä", "että", "kiitos", "miten", "voit", "apua", "ole", "hän", "se"]),
  Filipino: new Set(["ang", "ng", "sa", "aking", "iyong", "para", "may", "kay", "salamat", "paano", "tulong", "pwede"]),

  // Additional European languages
  Slovak: new Set(["a", "je", "pre", "na", "ako", "ďakujem", "prosím", "môžete", "nie", "to", "sú", "či"]),
  Slovenian: new Set(["in", "je", "za", "kot", "hvala", "prosim", "lahko", "ste", "zelo", "da", "tudi"]),
  Croatian: new Set(["i", "je", "za", "na", "kao", "hvala", "molim", "možete", "mozete", "što", "da", "ali", "sve", "pomoci", "lijepa", "hvala lijepa", "srdačno"]),
  Lithuanian: new Set(["ir", "yra", "kaip", "ačiū", "prašau", "galite", "kad", "tai", "su", "šis", "ne"]),
  Latvian: new Set(["un", "ir", "kā", "paldies", "lūdzu", "varat", "ka", "tas", "kas", "šis", "ne"]),
  Estonian: new Set(["ja", "on", "see", "kuidas", "aitäh", "palun", "saate", "et", "mis", "teid", "ei"]),
  Icelandic: new Set(["og", "er", "ég", "þú", "það", "takk", "hvernig", "getur", "hjálp", "að", "ekki", "sem"]),
  Irish: new Set(["agus", "is", "tá", "tú", "seo", "go", "le do thoil", "conas", "cabhrú", "mé", "ní", "an"]),
  Catalan: new Set(["el", "la", "els", "les", "i", "que", "per", "amb", "una", "com", "gràcies", "pots", "està", "això"]),
  Galician: new Set(["o", "a", "os", "as", "e", "que", "para", "con", "como", "grazas", "podes", "esta", "non"]),
  Basque: new Set(["eta", "bat", "da", "nola", "esker", "mesedez", "duzu", "hau", "zein", "ez", "badakizula"]),
  Maltese: new Set(["u", "huwa", "jien", "int", "kif", "grazzi", "jekk jogħġbok", "tista", "dan", "din", "mhux"]),
  Albanian: new Set(["dhe", "është", "unë", "ti", "si", "faleminderit", "ju lutem", "mund", "këtë", "nuk", "një"]),
  Welsh: new Set(["a", "y", "yr", "mae", "diolch", "os gwelwch yn dda", "gallwch", "helpu", "chi", "yn", "nad"]),
  ScottishGaelic: new Set(["agus", "tha", "thu", "seo", "tapadh", "ciamar", "sibh", "ur", "gu", "chan", "bheil"]),
};

const SPEECH_TAGS: Record<string, string> = {
  English: "en-US",
  Spanish: "es-ES",
  French: "fr-FR",
  German: "de-DE",
  Irish: "ga-IE",
  Italian: "it-IT",
  Portuguese: "pt-PT",
  "Brazilian Portuguese": "pt-BR",
  "Portuguese (Brazil)": "pt-BR",
  Dutch: "nl-NL",
  Turkish: "tr-TR",
  Indonesian: "id-ID",
  Polish: "pl-PL",
  Romanian: "ro-RO",
  Hungarian: "hu-HU",
  Czech: "cs-CZ",
  Slovak: "sk-SK",
  Slovenian: "sl-SI",
  Croatian: "hr-HR",
  Serbian: "sr-RS",
  Bulgarian: "bg-BG",
  Ukrainian: "uk-UA",
  Russian: "ru-RU",
  Greek: "el-GR",
  Swedish: "sv-SE",
  Danish: "da-DK",
  Norwegian: "no-NO",
  Finnish: "fi-FI",
  Arabic: "ar-SA",
  Persian: "fa-IR",
  Hindi: "hi-IN",
  Marathi: "mr-IN",
  Nepali: "ne-NP",
  Bengali: "bn-BD",
  Tamil: "ta-IN",
  Telugu: "te-IN",
  Kannada: "kn-IN",
  Malayalam: "ml-IN",
  Gujarati: "gu-IN",
  Punjabi: "pa-IN",
  Odia: "or-IN",
  Sinhala: "si-LK",
  Japanese: "ja-JP",
  Korean: "ko-KR",
  Chinese: "zh-CN",
  Filipino: "fil-PH",
  Vietnamese: "vi-VN",
  Thai: "th-TH",
};

export function speechLangTag(languageName: string): string | null {
  if (!languageName) return null;
  const tag = SPEECH_TAGS[languageName];
  return tag || null;
}

function wordsOf(sample: string): string[] {
  return sample
    .toLowerCase()
    .split(/[^\p{L}'’]+/u)
    .filter((w) => w.length > 1);
}

function scriptShare(
  start: number,
  end: number,
  sample: string,
  totalLetters: number
): number {
  if (totalLetters === 0) return 0;
  let count = 0;
  for (const ch of sample) {
    const cp = ch.codePointAt(0)!;
    if (cp >= start && cp <= end && /\p{L}/u.test(ch)) count++;
  }
  return count / totalLetters;
}

function detectLatin(sample: string): { language: string | null; hits: number; words: number } {
  const words = wordsOf(sample);
  if (words.length === 0) return { language: null, hits: 0, words: 0 };

  let bestLang: string | null = null;
  let bestHits = 0;
  const scores = new Map<string, number>();
  for (const [lang, stops] of Object.entries(LATIN_STOPWORDS)) {
    let hits = 0;
    for (const w of words) if (stops.has(w)) hits++;
    if (hits > 0) {
      scores.set(lang, hits);
      if (hits > bestHits) {
        bestLang = lang;
        bestHits = hits;
      }
    }
  }
  // Tie-break toward English so a lone shared word can't pin another language.
  if (bestHits > 0 && bestLang !== "English" && (scores.get("English") ?? 0) >= bestHits) {
    bestLang = "English";
  }
  return { language: bestLang, hits: bestHits, words: words.length };
}

function detectCyrillic(sample: string): string {
  if (UKRAINIAN_LETTERS.test(sample)) return "Ukrainian";
  return CYRILLIC_FALLBACK["rus"] || "Russian";
}

/**
 * Lightweight, model-free language detection. Covers script-dominant and the
 * most common Latin-script languages via stopword scoring. It intentionally
 * avoids the `franc` statistical model to keep the browser bundle small.
 */
export function detectLanguage(text: string | null | undefined): string | null {
  return detectLanguageDetailed(text).language;
}

/** What the detector saw, so callers can judge how much to trust it. */
export type LanguageDetection = {
  /** English language name, or null when nothing could be determined. */
  language: string | null;
  /**
   * Strongest non-Latin script present (e.g. "Hindi", "Arabic"), reported
   * whenever it is meaningfully present — not only once it dominates.
   */
  script: string | null;
  /** Share of letters belonging to `script` (0–1). */
  scriptShare: number;
  /** True when `scriptShare` cleared the dominance threshold. */
  scriptDominates: boolean;
  /** Distinct stopwords matched for a Latin-script guess. */
  stopwordHits: number;
  /** Total word tokens considered for Latin-script scoring. */
  words: number;
  /** True when a Cyrillic script dominated (language resolved to ru/uk/bg/…). */
  cyrillic: boolean;
};

/**
 * Same detection as {@link detectLanguage}, but also reports the evidence.
 *
 * The reply-language resolver needs this because a bare language name hides how
 * weak the guess was: `detectLatin` will happily return a language from a
 * SINGLE stopword hit, which is how "explain React hooks" style messages end up
 * mislabelled. Callers that act on the result (rather than merely hinting at
 * it) must gate on `stopwordHits` / `scriptDominates`.
 */
export function detectLanguageDetailed(text: string | null | undefined): LanguageDetection {
  const empty: LanguageDetection = {
    language: null, script: null, scriptShare: 0, scriptDominates: false,
    stopwordHits: 0, words: 0, cyrillic: false,
  };
  if (!text || !text.trim()) return empty;
  const sample = text.slice(0, 1200);

  const letters = sample.match(/\p{L}/gu);
  const totalLetters = letters ? letters.length : 0;
  if (totalLetters === 0) return empty;
  const words = wordsOf(sample).length;

  // Strongest non-Latin script in the message, whatever its share. Tracked even
  // when it does not dominate so code-switched text ("explain hooks: machine
  // learning क्या है") can still be recognised as Hindi.
  let bestScript: string | null = null;
  let bestShare = 0;
  const consider = (lang: string, share: number) => {
    if (share > bestShare) {
      bestShare = share;
      bestScript = lang;
    }
  };
  consider("Devanagari", scriptShare(DEVANAGARI_START, DEVANAGARI_END, sample, totalLetters));
  for (const [start, end, lang] of SCRIPT_RANGES) consider(lang, scriptShare(start, end, sample, totalLetters));
  const cyrillicShare = scriptShare(CYRILLIC_START, CYRILLIC_END, sample, totalLetters);

  const withScript = (dominates: boolean): LanguageDetection => ({
    ...empty,
    script: bestScript,
    scriptShare: bestShare,
    scriptDominates: dominates,
    words,
  });

  // 1) Script dominance — a script must dominate BEFORE it counts. A quoted
  //    foreign word inside an English question must not flip the answer.
  if (bestShare >= MIN_SCRIPT_SHARE) {
    const language =
      bestScript === "Arabic"
        ? PERSIAN_LETTERS.test(sample)
          ? "Persian"
          : "Arabic"
        : bestScript === "Devanagari"
          ? "Hindi"
          : bestScript;
    return { ...withScript(true), language };
  }
  if (cyrillicShare >= MIN_SCRIPT_SHARE) {
    return {
      ...withScript(false),
      language: detectCyrillic(sample),
      script: "Cyrillic",
      scriptShare: cyrillicShare,
      scriptDominates: true,
      cyrillic: true,
    };
  }

  // 2) Latin-script stopword scoring.
  const latin = detectLatin(sample);
  return {
    ...withScript(false),
    language: latin.language,
    stopwordHits: latin.hits,
    words: latin.words,
  };
}

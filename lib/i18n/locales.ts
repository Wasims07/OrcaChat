/**
 * Locale storage and the list of selectable languages.
 *
 * This governs the INTERFACE language only. The language a reply is written in
 * is entirely up to the model and the user's own message — nothing here is sent
 * to the server.
 *
 * The layout stays left-to-right for every locale, including Arabic. That is a
 * deliberate product decision: mirroring the whole app (sidebar side, icon
 * direction, logical spacing) is a separate, much larger piece of work, and a
 * half-mirrored layout is worse than a consistently LTR one. Arabic text still
 * renders correctly RTL inside that layout.
 */

const LOCALE_KEY = "orcachat_locale";

export const LOCALES = ["en", "ar", "de", "ru"] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

/**
 * How each language names itself, in its own script.
 *
 * A reader who cannot read the English name of their own language still has to
 * find it in a list of four, and the endonym is the only string they will
 * recognise. English is absent because its endonym is identical.
 */
const ENDONYM: Record<Locale, string> = {
  en: "English",
  ar: "العربية",
  de: "Deutsch",
  ru: "Русский",
};

/** The same list in English, for the screen-reader label. */
const ENGLISH_NAME: Record<Locale, string> = {
  en: "English",
  ar: "Arabic",
  de: "German",
  ru: "Russian",
};

/** BCP-47 tag for `Intl` date/number formatting. */
const INTL_TAG: Record<Locale, string> = {
  en: "en-US",
  ar: "ar",
  de: "de-DE",
  ru: "ru-RU",
};

export const LOCALE_UPDATED_EVENT = "orcachat-locale-updated";

function safeGet(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode, quota — the choice simply will not persist */
  }
}

/**
 * The stored locale, or the default.
 *
 * Anything unrecognised falls back rather than throwing: the stored value can be
 * edited by hand, and it may name a locale from an older build that has since
 * been removed from `LOCALES`.
 */
export function getLocale(): Locale {
  const raw = safeGet(LOCALE_KEY);
  if (!raw) return DEFAULT_LOCALE;
  const match = LOCALES.find((l) => l.toLowerCase() === raw.trim().toLowerCase());
  return match ?? DEFAULT_LOCALE;
}

export function setLocale(value: string): void {
  const match = LOCALES.find((l) => l.toLowerCase() === value.trim().toLowerCase());
  const next = match ?? DEFAULT_LOCALE;
  safeSet(LOCALE_KEY, next);
  applyLocaleToDocument(next);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(LOCALE_UPDATED_EVENT));
  }
}

/**
 * Tag the document so screen readers, browser translation and font fallback
 * all pick the right language.
 *
 * `lang` only — deliberately no `dir="rtl"`, per the note at the top of this
 * file about keeping the layout left-to-right.
 */
export function applyLocaleToDocument(locale: Locale): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("lang", INTL_TAG[locale]);
}

/**
 * Picker label, e.g. `Arabic (العربية)`.
 *
 * The endonym is wrapped in a Unicode LTR isolate so the brackets around an
 * RTL run (Arabic, Russian) cannot be reordered by the bidi algorithm into
 * `العربية)Arabic (`. The isolate characters are invisible and carry no meaning.
 */
export function localeLabel(locale: Locale): string {
  const native = ENDONYM[locale];
  if (locale === "en") return native;
  return `${ENGLISH_NAME[locale]} (\u2066${native}\u2069)`;
}

/** `Intl` tag for locale-aware dates and numbers. */
export function intlTag(locale: Locale): string {
  return INTL_TAG[locale];
}
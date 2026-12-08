"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { en } from "./dictionaries/en";
import {
  DEFAULT_LOCALE,
  LOCALE_UPDATED_EVENT,
  applyLocaleToDocument,
  getLocale,
  setLocale as persistLocale,
  type Locale,
} from "./locales";

/**
 * Every dictionary is typed against `en`, so a missing or misspelled key in
 * any translation is a compile error rather than an English string leaking
 * through at runtime.
 *
 * The mapped type widens VALUES to `string` on purpose. A plain `typeof en`
 * would carry `as const` through and demand that every translation literally
 * equal `"Cancel"` — no translation could ever type-check. Mapping the keys
 * keeps the guarantee that matters (the key set must match exactly) while
 * letting each language supply its own text.
 */
export type Dictionary = { readonly [K in keyof typeof en]: string };

/**
 * English is the only dictionary in the initial client bundle. The other three
 * (~150 KB of strings) are loaded only after the user actually selects them —
 * they used to sit in the root-layout chunk and were downloaded by everybody,
 * including the 404 page.
 */
type LazyLocale = Exclude<Locale, "en">;

const DICTIONARY_LOADERS: {
  [L in LazyLocale]: () => Promise<Dictionary>;
} = {
  ar: () => import("./dictionaries/ar").then((m) => m.ar),
  de: () => import("./dictionaries/de").then((m) => m.de),
  ru: () => import("./dictionaries/ru").then((m) => m.ru),
};

/** Values substituted into `{placeholder}` slots in a translated string. */
export type Vars = Record<string, string | number>;

type TContext = {
  locale: Locale;
  t: (key: keyof Dictionary & string, vars?: Vars) => string;
  setLocale: (locale: Locale) => void;
};

const I18nContext = createContext<TContext | null>(null);

function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
  );
}

/**
 * localStorage is an external store, so the locale is read through
 * `useSyncExternalStore` rather than copied into state with an effect.
 *
 * The effect version rendered English first and then swapped on mount, and it
 * tripped `react-hooks/set-state-in-effect`: an effect that only mirrors an
 * external value into state is a cascading render by definition. This hook
 * subscribes properly and returns the right value on the very first render.
 */
function subscribe(onChange: () => void): () => void {
  window.addEventListener(LOCALE_UPDATED_EVENT, onChange);
  // Another tab writing the key never fires our custom event.
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(LOCALE_UPDATED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const getSnapshot = (): Locale => getLocale();

/** The server has no localStorage, so the first paint must use the default. */
const getServerSnapshot = (): Locale => DEFAULT_LOCALE;

export function I18nProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [dictionaries, setDictionaries] = useState<Partial<Record<Locale, Dictionary>>>(
    () => ({ en })
  );

  // Setting an attribute is a DOM side effect, not state, so this belongs in an
  // effect. It has to run after mount because the snapshot is the default until
  // the client takes over.
  useEffect(() => {
    applyLocaleToDocument(locale);
  }, [locale]);

  // Fetch a non-default locale only when it is actually active. Until its
  // chunk arrives `t` falls back to English, so the UI never blocks on it.
  useEffect(() => {
    if (locale === "en" || dictionaries[locale]) return;
    let cancelled = false;
    void DICTIONARY_LOADERS[locale]()
      .then((dictionary) => {
        if (!cancelled) {
          setDictionaries((prev) => ({ ...prev, [locale]: dictionary }));
        }
      })
      .catch(() => {
        /* Chunk failed to load — keep the English fallback. */
      });
    return () => {
      cancelled = true;
    };
  }, [locale, dictionaries]);

  const setLocale = useCallback((next: Locale) => {
    persistLocale(next);
  }, []);

  const activeDictionary = dictionaries[locale] ?? en;
  const t = useCallback(
    (key: keyof Dictionary & string, vars?: Vars) =>
      interpolate(activeDictionary[key] ?? en[key] ?? key, vars),
    [activeDictionary]
  );

  const value = useMemo(() => ({ locale, t, setLocale }), [locale, t, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/**
 * Access the active locale and its translator.
 *
 * Throws when used outside `I18nProvider` rather than silently falling back to
 * English — a missing provider is a wiring bug, and quietly rendering the wrong
 * language hides it.
 */
export function useI18n(): TContext {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>");
  return ctx;
}

/** Just the translator, for the common case. */
export function useT(): TContext["t"] {
  return useI18n().t;
}
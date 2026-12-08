// Supported interface languages (see PROJECT_BRIEF.md, section 7).
export const locales = ["en", "he", "hi", "th", "si"] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";

// Name of each language written in that language, for the language picker.
export const localeNames: Record<Locale, string> = {
  en: "English",
  he: "עברית",
  hi: "हिन्दी",
  th: "ไทย",
  si: "සිංහල",
};

const rtlLocales: readonly Locale[] = ["he"];

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

export function getDirection(locale: Locale): "rtl" | "ltr" {
  return rtlLocales.includes(locale) ? "rtl" : "ltr";
}

// Cookie that remembers the language the user picked.
export const LOCALE_COOKIE = "lang";

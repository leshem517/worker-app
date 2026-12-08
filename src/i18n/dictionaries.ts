import "server-only";
import type { Locale } from "./config";
import type en from "./dictionaries/en.json";

export type Dictionary = typeof en;

const dictionaries: Record<Locale, () => Promise<Dictionary>> = {
  en: () => import("./dictionaries/en.json").then((m) => m.default),
  he: () => import("./dictionaries/he.json").then((m) => m.default),
  hi: () => import("./dictionaries/hi.json").then((m) => m.default),
  th: () => import("./dictionaries/th.json").then((m) => m.default),
  si: () => import("./dictionaries/si.json").then((m) => m.default),
};

export const getDictionary = (locale: Locale) => dictionaries[locale]();

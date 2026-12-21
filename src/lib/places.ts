import type { Locale } from "@/i18n/config";
import { cityKey, type City } from "./city-search";
import localities from "./localities.json";

// Countries most foreign workers in Israel come from, as ISO codes.
// Names are shown in the reader's language automatically (Intl.DisplayNames).
export const originCountries = [
  "IN", // India
  "TH", // Thailand
  "LK", // Sri Lanka
  "PH", // Philippines
  "NP", // Nepal
  "CN", // China
  "MD", // Moldova
  "UA", // Ukraine
  "UZ", // Uzbekistan
  "GE", // Georgia
  "ER", // Eritrea
] as const;

export function countryName(code: string, lang: Locale): string {
  try {
    return new Intl.DisplayNames([lang], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

// The best-known cities and areas. Stored by id so communities can be searched
// by city (task 8) no matter which language people use. Shown in English +
// Hebrew, the way they appear on road signs.
// Every other place in Israel is in localities.json: [id, English, Hebrew,
// official English spelling]. The id is the government's number for the place
// (data.gov.il); most English names come from Wikidata.
const commonCities: { id: string; en: string; he: string; also?: string }[] = [
  { id: "tel-aviv", en: "Tel Aviv-Yafo", he: "תל אביב-יפו" },
  { id: "jerusalem", en: "Jerusalem", he: "ירושלים", also: "Yerushalayim" },
  { id: "haifa", en: "Haifa", he: "חיפה" },
  { id: "rishon-lezion", en: "Rishon LeZion", he: "ראשון לציון" },
  { id: "petah-tikva", en: "Petah Tikva", he: "פתח תקווה" },
  { id: "ashdod", en: "Ashdod", he: "אשדוד" },
  { id: "netanya", en: "Netanya", he: "נתניה" },
  { id: "beersheba", en: "Beersheba", he: "באר שבע", also: "Beer Sheva" },
  { id: "holon", en: "Holon", he: "חולון" },
  { id: "bnei-brak", en: "Bnei Brak", he: "בני ברק" },
  { id: "ramat-gan", en: "Ramat Gan", he: "רמת גן" },
  { id: "bat-yam", en: "Bat Yam", he: "בת ים" },
  { id: "rehovot", en: "Rehovot", he: "רחובות" },
  { id: "ashkelon", en: "Ashkelon", he: "אשקלון" },
  { id: "herzliya", en: "Herzliya", he: "הרצליה" },
  { id: "kfar-saba", en: "Kfar Saba", he: "כפר סבא" },
  { id: "raanana", en: "Ra'anana", he: "רעננה" },
  { id: "hadera", en: "Hadera", he: "חדרה" },
  { id: "modiin", en: "Modi'in", he: "מודיעין", also: "מודיעין מכבים רעות" },
  { id: "lod", en: "Lod", he: "לוד" },
  { id: "ramla", en: "Ramla", he: "רמלה" },
  { id: "nazareth", en: "Nazareth", he: "נצרת", also: "Natzrat" },
  { id: "afula", en: "Afula", he: "עפולה" },
  { id: "tiberias", en: "Tiberias", he: "טבריה", also: "Tveria" },
  { id: "kiryat-gat", en: "Kiryat Gat", he: "קריית גת" },
  { id: "nahariya", en: "Nahariya", he: "נהריה" },
  { id: "karmiel", en: "Karmiel", he: "כרמיאל" },
  { id: "eilat", en: "Eilat", he: "אילת" },
  { id: "arava", en: "Arava", he: "ערבה" },
  { id: "golan", en: "Golan Heights", he: "רמת הגולן" },
  { id: "jordan-valley", en: "Jordan Valley", he: "בקעת הירדן" },
];

export function cityName(id: string, lang: Locale): string {
  const common = commonCities.find((c) => c.id === id);
  if (common) return label(common.en, common.he, lang);
  const place = localities.find((l) => l[0] === id);
  return place ? label(place[1], place[2], lang) : id;
}

function label(en: string, he: string, lang: Locale) {
  return lang === "he" ? he : `${en} · ${he}`;
}

// Ready-made, sorted choices for drop-down lists.
export function countryOptions(lang: Locale) {
  return originCountries
    .map((code) => ({ value: code as string, label: countryName(code, lang) }))
    .sort((a, b) => a.label.localeCompare(b.label, lang));
}

/** Every place in Israel, sorted by name. Big: load it only when needed. */
export function allCities(lang: Locale): City[] {
  const { compare } = new Intl.Collator(lang === "he" ? "he" : "en");
  return [
    ...commonCities.map((c) => ({ id: c.id, label: label(c.en, c.he, lang), common: true, keys: [c.en, c.he, c.also ?? c.en].map(cityKey) })),
    ...localities.map(([id, en, he, official]) => ({
      id,
      label: label(en, he, lang),
      common: false,
      keys: [cityKey(en), cityKey(he), cityKey(official)],
    })),
  ].sort((a, b) => compare(a.label, b.label));
}

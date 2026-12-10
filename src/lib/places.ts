import type { Locale } from "@/i18n/config";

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

// Cities and areas. Stored by id so communities can be searched by city
// (task 8) no matter which language people use. Shown in English + Hebrew,
// the way they appear on road signs.
export const cities: { id: string; en: string; he: string }[] = [
  { id: "tel-aviv", en: "Tel Aviv-Yafo", he: "תל אביב-יפו" },
  { id: "jerusalem", en: "Jerusalem", he: "ירושלים" },
  { id: "haifa", en: "Haifa", he: "חיפה" },
  { id: "rishon-lezion", en: "Rishon LeZion", he: "ראשון לציון" },
  { id: "petah-tikva", en: "Petah Tikva", he: "פתח תקווה" },
  { id: "ashdod", en: "Ashdod", he: "אשדוד" },
  { id: "netanya", en: "Netanya", he: "נתניה" },
  { id: "beersheba", en: "Beersheba", he: "באר שבע" },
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
  { id: "modiin", en: "Modi'in", he: "מודיעין" },
  { id: "lod", en: "Lod", he: "לוד" },
  { id: "ramla", en: "Ramla", he: "רמלה" },
  { id: "nazareth", en: "Nazareth", he: "נצרת" },
  { id: "afula", en: "Afula", he: "עפולה" },
  { id: "tiberias", en: "Tiberias", he: "טבריה" },
  { id: "kiryat-gat", en: "Kiryat Gat", he: "קריית גת" },
  { id: "nahariya", en: "Nahariya", he: "נהריה" },
  { id: "karmiel", en: "Karmiel", he: "כרמיאל" },
  { id: "eilat", en: "Eilat", he: "אילת" },
  { id: "arava", en: "Arava", he: "ערבה" },
  { id: "golan", en: "Golan Heights", he: "רמת הגולן" },
  { id: "jordan-valley", en: "Jordan Valley", he: "בקעת הירדן" },
];

export function cityName(id: string, lang: Locale): string {
  const city = cities.find((c) => c.id === id);
  if (!city) return id;
  return lang === "he" ? city.he : `${city.en} · ${city.he}`;
}

// Ready-made, sorted choices for drop-down lists.
export function countryOptions(lang: Locale) {
  return originCountries
    .map((code) => ({ value: code as string, label: countryName(code, lang) }))
    .sort((a, b) => a.label.localeCompare(b.label, lang));
}

export function cityOptions(lang: Locale) {
  return cities
    .map((c) => ({ value: c.id, label: cityName(c.id, lang) }))
    .sort((a, b) => a.label.localeCompare(b.label, lang));
}

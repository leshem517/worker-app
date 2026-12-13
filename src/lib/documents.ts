import type { IconName } from "@/components/icon";
import type { Dictionary } from "@/i18n/dictionaries";

export const DOC_BUCKET = "documents";

export const DOC_KINDS = ["passport", "visa", "work_permit", "insurance", "id_card", "other"] as const;
export type DocKind = (typeof DOC_KINDS)[number];

export const DOC_ICONS: Record<DocKind, IconName> = {
  passport: "passport",
  visa: "file",
  work_permit: "work",
  insurance: "doctor",
  id_card: "idCard",
  other: "paperclip",
};

export type DocumentRow = {
  id: string;
  kind: DocKind;
  title: string | null;
  number: string | null;
  expires_on: string | null; // "YYYY-MM-DD"
  notes: string | null;
  files: string[];
};

export const DOC_COLUMNS = "id, kind, title, number, expires_on, notes, files";

// Documents expiring within this many days are highlighted.
export const SOON_DAYS = 60;

export function docName(doc: Pick<DocumentRow, "kind" | "title">, t: Dictionary["docs"]) {
  if (doc.kind === "other" && doc.title) return doc.title;
  return t[`k_${doc.kind}`];
}

// Today's date in Israel, as "YYYY-MM-DD".
function todayInIsrael() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
}

// Days from today until the expiry date (negative = already expired).
export function daysLeft(expiresOn: string) {
  const day = 24 * 60 * 60 * 1000;
  return Math.round((Date.parse(expiresOn) - Date.parse(todayInIsrael())) / day);
}

export type ExpiryStatus = { tone: "ok" | "soon" | "expired"; label: string } | null;

export function expiryStatus(expiresOn: string | null, t: Dictionary["docs"]): ExpiryStatus {
  if (!expiresOn) return null;
  const n = daysLeft(expiresOn);
  if (n < 0) return { tone: "expired", label: t.expired };
  if (n === 0) return { tone: "expired", label: t.expiresToday };
  if (n <= SOON_DAYS) return { tone: "soon", label: t.expiresIn.replace("{n}", String(n)) };
  return { tone: "ok", label: t.valid };
}

export const TONE_CLASSES = {
  ok: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  soon: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  expired: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
} as const;

export function formatDate(date: string, lang: string) {
  return new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(date));
}

// The last expiry date that counts as "soon", as "YYYY-MM-DD".
export function soonLimit() {
  return new Date(Date.now() + SOON_DAYS * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// The weekly list for a company, as a file Excel opens.
export type Lead = {
  id: string;
  provider: string;
  full_name: string;
  phone: string;
  language: string;
  best_time: string;
  created_at: string;
  sent_at: string | null;
};

const LANGUAGES: Record<string, string> = { en: "אנגלית", he: "עברית", hi: "הינדית", th: "תאילנדית", si: "סינהלית" };
export const TIMES: Record<string, string> = { morning: "בוקר", noon: "צהריים", evening: "ערב" };
export const languageName = (code: string) => LANGUAGES[code] ?? code;

/** +972501234567 -> 050-123-4567. The dashes keep Excel from dropping the 0. */
export function localPhone(phone: string): string {
  const israeli = phone.match(/^\+972(5\d)(\d{3})(\d{4})$/);
  return israeli ? `0${israeli[1]}-${israeli[2]}-${israeli[3]}` : `00-${phone.slice(1)}`;
}

function cell(text: string): string {
  // Excel would run a name that starts like a formula.
  const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/[\r\n\t]+/g, " ").replace(/"/g, '""')}"`;
}

export function leadsCsv(leads: Lead[]): string {
  const day = (iso: string) => new Date(iso).toLocaleDateString("he-IL", { timeZone: "Asia/Jerusalem" });
  const rows = leads.map((l) => [l.full_name, localPhone(l.phone), languageName(l.language), TIMES[l.best_time] ?? "", day(l.created_at)]);
  // The first character tells Excel the file is in Unicode (Hebrew, Thai…).
  return "\uFEFF" + [["שם", "טלפון", "שפה", "שעה נוחה", "תאריך פנייה"], ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

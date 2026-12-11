import type { PayslipAnalysis } from "@/lib/read-payslip";

export type PayslipRow = {
  id: string;
  files: string[];
  period: string | null;
  net_pay: number | null;
  analysis: PayslipAnalysis | null;
  analysis_lang: string | null;
  created_at: string;
};

export const PAYSLIP_COLUMNS = "id, files, period, net_pay, analysis, analysis_lang, created_at";

export function monthName(period: string, lang: string) {
  return new Intl.DateTimeFormat(lang, { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${period}-01T00:00:00Z`),
  );
}

export function money(amount: number, currency = "₪") {
  return `${currency}${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export const KAV_LAOVED = "https://www.kavlaoved.org.il/en/";

export const FUNDS = ["pension", "severance", "study_fund", "national_insurance", "health", "income_tax", "other"] as const;

// Gross pay per hour actually worked (0 when the hours aren't known).
export function perHour(a: { gross: number; hours: number; hourly_rate: number }) {
  if (a.hourly_rate > 0) return a.hourly_rate;
  return a.hours > 0 ? a.gross / a.hours : 0;
}

// Read pay slips, oldest month first.
export function readSlips(slips: PayslipRow[]) {
  return slips
    .filter((s) => s.period && s.analysis?.is_payslip)
    .sort((x, y) => (x.period! < y.period! ? -1 : 1)) as (PayslipRow & {
    period: string;
    analysis: PayslipAnalysis;
  })[];
}

const average = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function overview(slips: PayslipRow[]) {
  const read = readSlips(slips);
  const withHours = read.filter((s) => (s.analysis.hours ?? 0) > 0);
  const funds = new Map<string, { employee: number; employer: number; toDate: number }>();
  for (const s of read) {
    for (const c of s.analysis.contributions ?? []) {
      const f = funds.get(c.fund) ?? { employee: 0, employer: 0, toDate: 0 };
      f.employee += c.employee;
      f.employer += c.employer;
      // The newest slip's printed running total wins.
      if (c.to_date > 0) f.toDate = c.to_date;
      funds.set(c.fund, f);
    }
  }
  return {
    count: read.length,
    avgHours: average(withHours.map((s) => s.analysis.hours)),
    avgHourly: average(withHours.map((s) => perHour(s.analysis))),
    avgNet: average(read.map((s) => s.analysis.net)),
    last: read.at(-1),
    before: read.at(-2),
    funds: FUNDS.filter((f) => funds.has(f)).map((f) => ({ fund: f, ...funds.get(f)! })),
  };
}

// Change from `before` to `now`, as "+12%" / "−5%" ("" when not comparable).
export function change(now: number, before: number) {
  if (!(now > 0) || !(before > 0)) return "";
  const pct = Math.round(((now - before) / before) * 100);
  return pct === 0 ? "=" : `${pct > 0 ? "+" : "−"}${Math.abs(pct)}%`;
}

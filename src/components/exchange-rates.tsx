import { Icon } from "@/components/icon";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { getRates } from "@/lib/rates";

// Currencies of the app's languages: the worker's own one is shown first.
const LOCAL: { lang: Locale; code: string; flag: string; sign: string }[] = [
  { lang: "hi", code: "INR", flag: "🇮🇳", sign: "₹" },
  { lang: "th", code: "THB", flag: "🇹🇭", sign: "฿" },
  { lang: "si", code: "LKR", flag: "🇱🇰", sign: "Rs" },
];

const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n < 10 ? 3 : 2 });

export async function ExchangeRates({ lang, t }: { lang: Locale; t: Dictionary["myInfo"] }) {
  const rates = await getRates();
  if (!rates) return null;
  const r = rates.perShekel;
  const locals = [...LOCAL].sort((a, b) => Number(b.lang === lang) - Number(a.lang === lang));
  const rows = [
    { flag: "🇺🇸", left: "1 $", right: `${fmt(1 / r.USD)} ₪`, mine: false },
    { flag: "🇪🇺", left: "1 €", right: `${fmt(1 / r.EUR)} ₪`, mine: false },
    ...locals.map((c) => ({ flag: c.flag, left: "1 ₪", right: `${fmt(r[c.code])} ${c.sign}`, mine: c.lang === lang })),
  ];
  const updated = new Intl.DateTimeFormat(lang, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jerusalem",
  }).format(new Date(rates.updated));

  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-surface p-4 shadow-soft">
      <h2 className="font-bold"><Icon name="rates" lead />{t.rates}</h2>
      <ul className="grid grid-cols-1 gap-1.5">
        {rows.map((row) => (
          <li
            key={row.flag}
            dir="ltr"
            className={`flex items-center justify-between rounded-xl px-3 py-2 ${row.mine ? "bg-brand-soft font-semibold" : "bg-background"}`}
          >
            <span className="flex items-center gap-2">
              <span className="text-xl">{row.flag}</span>
              {row.left}
            </span>
            <span className="font-semibold">= {row.right}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">
        {t.ratesUpdated.replace("{time}", updated)} ·{" "}
        <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer" className="underline">
          Rates By Exchange Rate API
        </a>
      </p>
    </section>
  );
}

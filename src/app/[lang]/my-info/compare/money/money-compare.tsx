"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { compare, RATE_COUNTRIES, type Need, type ProviderRates, type RateCountry, type Result } from "@/lib/offers";
import { JoinRequest } from "./join-request";

type T = Dictionary["offers"];
const AMOUNTS = [1000, 2000, 3000, 5000];
const LEAST = 50;
const MOST = 50_000;
const NEEDS: Need[] = ["currencies", "friends"];

const whole = (n: number) => Math.round(n).toLocaleString("en-US");
// In numbers: browsers don't have month names in Sinhala.
const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { timeZone: "Asia/Jerusalem" });
const money = (n: number) => `₪${n.toLocaleString("en-US", { maximumFractionDigits: 1 })}`;

export function MoneyCompare({
  lang,
  t,
  checked,
  shekelsPerDollar,
  rates,
  countries,
  startCountry,
  person,
  asked,
}: {
  lang: Locale;
  t: T;
  checked: string;
  shekelsPerDollar: number;
  rates: ProviderRates;
  countries: { id: RateCountry; name: string }[];
  startCountry: RateCountry | null;
  person: { id: string; name: string; phone: string };
  asked: string[];
}) {
  // The answers live only here: they are never saved or sent.
  const [amount, setAmount] = useState<number | null>(null);
  const [typing, setTyping] = useState(false); // their own amount
  const [country, setCountry] = useState<RateCountry | "other" | null>(startCountry);
  const [times, setTimes] = useState<number | null>(null);
  const [card, setCard] = useState<boolean | null>(null);
  const [needs, setNeeds] = useState<Need[]>([]);
  const [showing, setShowing] = useState(false);

  const sends = amount !== null && amount > 0;
  const validAmount = amount === 0 || (amount !== null && amount >= LEAST && amount <= MOST);
  const ready = validAmount && (!sends || (times !== null && country !== null)) && card !== null;

  function show(next: boolean) {
    setShowing(next);
    window.scrollTo({ top: 0 });
  }

  if (!showing || !ready) {
    return (
      <div className="flex flex-col gap-6 px-5 pt-3">
        <div>
          <h2 className="text-2xl font-bold">{t.title}</h2>
          <p className="mt-1 text-muted">{t.intro}</p>
        </div>
        <Question title={t.qAmount}>
          <Choice on={amount === 0 && !typing} onClick={() => { setAmount(0); setTyping(false); }}>{t.none}</Choice>
          {AMOUNTS.map((a) => (
            <Choice key={a} on={amount === a && !typing} onClick={() => { setAmount(a); setTyping(false); }}>
              <bdi dir="ltr">{money(a)}</bdi>
            </Choice>
          ))}
          <Choice on={typing} onClick={() => { if (!typing) setAmount(null); setTyping(true); }}>{t.otherAmount}</Choice>
          {typing && (
            <label className="flex w-full items-center gap-2">
              <span aria-hidden>₪</span>
              <input
                autoFocus
                inputMode="numeric"
                dir="ltr"
                maxLength={6}
                aria-label={t.qAmount}
                value={amount ?? ""}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "");
                  setAmount(digits && Number(digits) > 0 ? Number(digits) : null);
                }}
                className="min-h-12 w-40 rounded-2xl border border-line bg-background px-4 outline-none focus:border-brand"
              />
            </label>
          )}
          {typing && amount !== null && !validAmount && (
            <p className="w-full text-sm text-red-700 dark:text-red-300">
              {t.amountLimits.replace("{a}", money(LEAST)).replace("{b}", money(MOST))}
            </p>
          )}
        </Question>
        {sends && (
          <Question title={t.qCountry}>
            {countries.map((c) => (
              <Choice key={c.id} on={country === c.id} onClick={() => setCountry(c.id)}>{c.name}</Choice>
            ))}
            <Choice on={country === "other"} onClick={() => setCountry("other")}>{t.otherCountry}</Choice>
          </Question>
        )}
        {sends && (
          <Question title={t.qTimes}>
            {[1, 2, 3, 4].map((n) => (
              <Choice key={n} on={times === n} onClick={() => setTimes(n)}>
                {n === 4 ? t.timesOrMore.replace("{n}", "4") : n}
              </Choice>
            ))}
          </Question>
        )}
        <Question title={t.qCard}>
          <Choice on={card === true} onClick={() => setCard(true)}>{t.yes}</Choice>
          <Choice on={card === false} onClick={() => setCard(false)}>{t.no}</Choice>
        </Question>
        <Question title={t.qNeeds} hint={t.optional}>
          {NEEDS.map((n) => (
            <Choice
              key={n}
              on={needs.includes(n)}
              onClick={() => setNeeds(needs.includes(n) ? needs.filter((x) => x !== n) : [...needs, n])}
            >
              {t[`need_${n}`]}
            </Choice>
          ))}
        </Question>
        <button
          type="button"
          disabled={!ready}
          onClick={() => show(true)}
          className="min-h-12 rounded-2xl bg-brand font-semibold text-white disabled:opacity-50"
        >
          {t.show}
        </button>
        <p className="text-center text-sm text-muted"><Icon name="lock" lead />{t.private}</p>
      </div>
    );
  }

  const sending = sends ? times! : 0;
  const to = sends && country && country !== "other" ? country : null;
  const results = compare({ amount, times: sending, to, card, needs }, rates, shekelsPerDollar);
  const final = results.every((r) => r.receives !== null);
  return (
    <div className="flex flex-col gap-4 px-5 pt-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">{t.results}</h2>
        <button type="button" onClick={() => show(false)} className="min-h-11 shrink-0 font-semibold text-brand">
          <Icon name="edit" lead />{t.change}
        </button>
      </div>
      <SideBySide t={t} results={results} amount={amount} times={sending} to={to} card={card} />
      <p className="text-sm text-muted">{final ? t.sortedByTotal : t.sortedBy}</p>
      {results.map((r, i) => (
        <Offer key={r.provider.id} lang={lang} t={t} r={r} badge={i === 0 ? (final ? t.bestTotal : t.best) : null} times={sending} card={card} person={person} asked={asked.includes(r.provider.id)} />
      ))}
      <p className="text-xs text-muted">
        {t.checked.replace("{date}", checked)} {t.disclaimer}
      </p>
    </div>
  );
}

// One table, the same lines for every company, down to what the family gets.
function SideBySide({
  t,
  results,
  amount,
  times,
  to,
  card,
}: {
  t: T;
  results: Result[];
  amount: number;
  times: number;
  to: RateCountry | null;
  card: boolean;
}) {
  const currency = to && RATE_COUNTRIES[to].currency;
  const minus = (n: number) => (n > 0 ? `-${money(n)}` : t.free);
  const rows: { label: string; cell: (r: Result) => string; strong?: boolean }[] = [
    ...(times ? [{ label: t.setAside, cell: () => money(amount) }] : []),
    { label: t.account, cell: (r) => minus(r.account) },
    ...(card ? [{ label: t.card, cell: (r: Result) => (r.card ? minus(r.card) : t.included) }] : []),
    ...(times ? [{ label: t.sending.replace("{n}", times === 4 ? "4+" : String(times)), cell: (r: Result) => minus(r.sending) }] : []),
    { label: t.allFees, cell: (r) => money(r.fees), strong: !currency },
    ...(currency
      ? [
          { label: t.left, cell: (r: Result) => money(r.left) },
          { label: t.rate, cell: (r: Result) => (r.rate ? r.rate.rate.toLocaleString("en-US", { maximumFractionDigits: 3 }) : "—") },
        ]
      : []),
  ];

  let verdict: string;
  const unknown = results.filter((r) => r.receives === null);
  if (currency && unknown.length) {
    verdict = t.cantTotal.replace("{x}", unknown.map((r) => r.provider.name).join(", "));
  } else if (currency) {
    const [first, second] = results;
    const more = first.receives! - second.receives!;
    // Rates move during the day, so a tiny gap isn't a real difference.
    verdict =
      more <= first.receives! * 0.003
        ? t.tie
        : (second.mayGetMore ? t.winsPublished : t.wins).replace("{x}", first.provider.name).replace("{n}", `${whole(more)} ${currency}`);
  } else {
    const [low, high] = [...results].sort((a, b) => a.fees - b.fees);
    verdict = high.fees - low.fees < 1 ? t.tie : t.cheaper.replace("{x}", low.provider.name).replace("{n}", money(Math.round(high.fees - low.fees)));
  }
  const unsure = currency ? results.find((r) => r.mayGetMore) : undefined;
  const oldest = results.flatMap((r) => (r.rate ? [r.rate.updated] : [])).sort()[0];

  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-surface p-4 shadow-soft">
      <p className="rounded-2xl bg-fan p-3 text-lg font-bold">{verdict}</p>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line">
            <td />
            {results.map((r) => (
              <th key={r.provider.id} scope="col" className="py-2 ps-2 text-end text-base font-bold"><bdi>{r.provider.name}</bdi></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className={row.strong ? "border-t border-line text-base font-bold" : ""}>
              <th scope="row" className={`py-1.5 text-start ${row.strong ? "" : "font-normal text-muted"}`}>{row.label}</th>
              {results.map((r) => (
                <td key={r.provider.id} className="py-1.5 ps-2 text-end"><bdi>{row.cell(r)}</bdi></td>
              ))}
            </tr>
          ))}
          {currency && (
            <tr className="border-t border-line align-top">
              <th scope="row" className="py-2 text-start font-bold">{t.familyGets}</th>
              {results.map((r) => (
                <td key={r.provider.id} className="py-2 ps-2 text-end">
                  {r.receives === null ? (
                    "—"
                  ) : (
                    <>
                      <bdi dir="ltr" className="text-lg font-extrabold">{whole(r.receives)}{r.mayGetMore && "+"}</bdi>
                      <span className="block text-xs text-muted">{currency}</span>
                    </>
                  )}
                </td>
              ))}
            </tr>
          )}
        </tbody>
      </table>
      {unsure && (
        <p className="text-sm"><Icon name="warning" lead />{t.mayGetMore.replaceAll("{x}", unsure.provider.name).replace("{n}", money(unsure.provider.betterRateFrom!))}</p>
      )}
      {times > 0 && (
        <p className="text-xs text-muted">
          {oldest &&
            `${t.rateFrom.replace("{date}", date(oldest))} `}
          {t.rateNote}
        </p>
      )}
    </section>
  );
}

function Offer({
  lang,
  t,
  r,
  badge,
  times,
  card,
  person,
  asked,
}: {
  lang: Locale;
  t: T;
  r: Result;
  badge: string | null;
  times: number;
  card: boolean;
  person: { id: string; name: string; phone: string };
  asked: boolean;
}) {
  const p = r.provider;
  const usd = p.sendUsd > 0 && times > 0;
  // Every company gets the same lines in the same order.
  const costs = [
    { label: t.account, value: p.monthly.max === 0 ? t.free : p.monthly.min === p.monthly.max ? money(p.monthly.max) : `₪${p.monthly.min}–${p.monthly.max}` },
    ...(card ? [{ label: t.card, value: p.card === 0 ? t.included : money(p.card) }] : []),
    ...(times ? [{ label: t.sending.replace("{n}", times === 4 ? "4+" : String(times)), value: usd ? `${t.about} ${money(Math.round(r.sending))}` : t.free }] : []),
  ];
  const facts = [
    { label: t.card, value: p.card === 0 ? t.cardIncluded : t.cardOptional.replace("{n}", String(p.card)) },
    { label: t.factCash, value: t.places.replace("{n}", p.cashPlaces) },
    { label: t.factAtm, value: t.notListed },
    { label: t.factFriends, value: p.has.friends ? t.friendsNeema : t.notListed },
    { label: t.factCurrencies, value: p.has.currencies ? t.currenciesNeema : t.notListed },
  ];
  const pros = p.id === "remitly" ? [t.remitly_pro1, t.remitly_pro2, t.remitly_pro3] : [t.neema_pro1, t.neema_pro2, t.neema_pro3];
  const cons = p.id === "remitly" ? [t.remitly_con1, t.remitly_con2] : [t.neema_con1, t.neema_con2];

  return (
    <article className="flex flex-col gap-4 rounded-3xl bg-surface p-4 shadow-soft">
      {badge && (
        <p className="self-start rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand">
          <Icon name="checkCircle" lead />{badge}
        </p>
      )}
      <header className="flex items-end justify-between gap-3">
        <div>
          <h3 className="text-xl font-bold"><bdi>{p.name}</bdi></h3>
          {p.formerly && <p className="text-sm text-muted">{t.formerly.replace("{x}", p.formerly)}</p>}
        </div>
        <p className="text-end">
          {usd && <span className="text-sm text-muted">{t.about} </span>}
          <bdi dir="ltr" className="text-2xl font-extrabold">{money(Math.round(r.fees))}</bdi>
          <span className="block text-sm text-muted">{t.perMonth}</span>
        </p>
      </header>
      <dl className="flex flex-col gap-1.5 rounded-2xl bg-background p-3 text-sm">
        {costs.map((c) => (
          <div key={c.label} className="flex justify-between gap-3">
            <dt className="text-muted">{c.label}</dt>
            <dd className="font-semibold"><bdi>{c.value}</bdi></dd>
          </div>
        ))}
      </dl>
      {times > 0 && (
        <a href={p.rateUrl} target="_blank" rel="noopener noreferrer" className="-my-2 inline-flex min-h-11 items-center self-start text-sm font-semibold text-brand underline">
          {t.seeRate}<Icon name="external" className="ms-1.5" />
        </a>
      )}
      {r.missing.length > 0 && (
        <p className="text-sm"><Icon name="warning" lead />{t.missing.replace("{x}", r.missing.map((n) => t[`need_${n}`]).join(", "))}</p>
      )}
      <Points title={t.pros} icon="check" items={pros} />
      <Points title={t.cons} icon="close" items={cons} />
      <dl className="flex flex-col gap-2 border-t border-line pt-3 text-sm">
        {facts.map((f) => (
          <div key={f.label} className="grid grid-cols-2 gap-3">
            <dt className="text-muted">{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        ))}
      </dl>
      <JoinRequest lang={lang} t={t} provider={p.id} providerName={p.name} person={person} alreadyAsked={asked} />
    </article>
  );
}

function Points({ title, icon, items }: { title: string; icon: "check" | "close"; items: string[] }) {
  return (
    <div>
      <h4 className="font-semibold">{title}</h4>
      <ul className="mt-1 flex flex-col gap-1 text-sm">
        {items.map((text) => (
          <li key={text} className="flex gap-2">
            <span className={icon === "check" ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}>
              <Icon name={icon} />
            </span>
            {text}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Question({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="font-semibold">
        {title}
        {hint && <span className="ms-2 text-sm font-normal text-muted">{hint}</span>}
      </legend>
      <div className="mt-2 flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-11 min-w-14 rounded-2xl border-2 px-4 py-2 text-start ${
        on ? "border-brand bg-brand-soft font-semibold" : "border-line bg-background"
      }`}
    >
      {children}
    </button>
  );
}

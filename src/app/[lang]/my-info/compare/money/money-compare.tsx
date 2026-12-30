"use client";

import { useState } from "react";
import { Icon, type IconName } from "@/components/icon";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import {
  compare,
  RATE_COUNTRIES,
  type Need,
  type Provider,
  type ProviderId,
  type ProviderRates,
  type RateCountry,
  type Result,
} from "@/lib/offers";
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
  return (
    <div className="flex flex-col gap-4 px-4 pt-3">
      <div className="flex items-center justify-between gap-3 px-1">
        <h2 className="text-2xl font-bold">{t.results}</h2>
        <button type="button" onClick={() => show(false)} className="min-h-11 shrink-0 font-semibold text-brand">
          <Icon name="edit" lead />{t.change}
        </button>
      </div>
      <Results t={t} lang={lang} results={results} amount={amount} times={sending} to={to} card={card} person={person} asked={asked} />
      <p className="px-1 text-xs text-muted">
        {t.checked.replace("{date}", checked)} {t.disclaimer}
      </p>
    </div>
  );
}

// Each company keeps its own color, so it's easy to follow down the page.
const LOOK: Record<ProviderId, { full: string; soft: string; text: string }> = {
  neema: {
    full: "bg-linear-to-br from-[#0f766e] to-[#115e74] text-white",
    soft: "bg-linear-to-br from-[#dcf4f2] to-[#e0f3ea] dark:from-[#183635] dark:to-[#1b3829]",
    text: "text-[#0f6b64] dark:text-[#8cd8cd]",
  },
  remitly: {
    full: "bg-linear-to-br from-[#3f4fc0] to-[#6a43b5] text-white",
    soft: "bg-linear-to-br from-[#e4e9ff] to-[#efe6ff] dark:from-[#262c52] dark:to-[#33274f]",
    text: "text-[#4350b8] dark:text-[#b3bcff]",
  },
};

function Results({
  t,
  lang,
  results,
  amount,
  times,
  to,
  card,
  person,
  asked: askedBefore,
}: {
  t: T;
  lang: Locale;
  results: Result[];
  amount: number;
  times: number;
  to: RateCountry | null;
  card: boolean;
  person: { id: string; name: string; phone: string };
  asked: string[];
}) {
  const [joining, setJoining] = useState<ProviderId | null>(null);
  const [asked, setAsked] = useState(askedBefore);
  const currency = to && RATE_COUNTRIES[to].currency;
  const unknown = results.filter((r) => r.receives === null);
  const final = !!currency && unknown.length === 0;
  const estimated = results.some((r) => r.rate?.estimated);

  let verdict: string;
  let winner: ProviderId | null = null;
  if (currency && !final) {
    verdict = t.cantTotal.replace("{x}", unknown.map((r) => r.provider.name).join(", "));
  } else if (final) {
    const [first, second] = results;
    const more = first.receives! - second.receives!;
    // Rates move during the day, so a tiny gap isn't a real difference. An
    // estimate needs a bigger one.
    if (more <= first.receives! * (estimated ? 0.006 : 0.003)) verdict = t.tie;
    else {
      winner = first.provider.id;
      verdict = (second.mayGetMore || estimated ? t.winsPublished : t.wins)
        .replace("{x}", first.provider.name)
        .replace("{n}", `${whole(more)} ${currency}`);
    }
  } else {
    const [low, high] = [...results].sort((x, y) => x.fees - y.fees);
    if (high.fees - low.fees < 1) verdict = t.tie;
    else {
      winner = low.provider.id;
      verdict = t.cheaper.replace("{x}", low.provider.name).replace("{n}", money(Math.round(high.fees - low.fees)));
    }
  }
  const unsure = currency ? results.find((r) => r.mayGetMore) : undefined;
  const oldest = results.flatMap((r) => (r.rate ? [r.rate.updated] : [])).sort()[0];
  const minus = (n: number) => (n > 0 ? `-${money(n)}` : t.free);
  const steps: { icon: IconName; label: string; cell: (r: Result) => string; strong?: boolean }[] = [
    ...(times ? [{ icon: "money" as const, label: t.setAside, cell: () => money(amount) }] : []),
    { icon: "bank", label: t.account, cell: (r) => minus(r.account) },
    ...(card ? [{ icon: "card" as const, label: t.card, cell: (r: Result) => (r.card ? minus(r.card) : t.included) }] : []),
    ...(times
      ? [{ icon: "send" as const, label: t.sending.replace("{n}", times === 4 ? "4+" : String(times)), cell: (r: Result) => minus(r.sending) }]
      : []),
    ...(currency
      ? [
          { icon: "money" as const, label: t.left, cell: (r: Result) => money(r.left), strong: true },
          {
            icon: "refresh" as const,
            label: t.rate,
            cell: (r: Result) => (r.rate ? (r.rate.estimated ? "≈" : "") + r.rate.rate.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "—"),
          },
        ]
      : [{ icon: "money" as const, label: t.allFees, cell: (r: Result) => money(r.fees), strong: true }]),
  ];

  return (
    <>
      <p className="flex items-center gap-3 rounded-3xl bg-fan p-4 text-lg leading-snug font-bold shadow-soft">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-background text-xl text-brand">
          <Icon name={winner ? "sparkles" : "info"} />
        </span>
        {verdict}
      </p>

      <div className="grid grid-cols-2 gap-3">
        {results.map((r) => {
          const { id, name, formerly } = r.provider;
          const won = winner === id;
          const look = LOOK[id];
          return (
            <section key={id} className={`flex min-w-0 flex-col gap-3 rounded-3xl p-3.5 shadow-soft ${won ? look.full : look.soft}`}>
              <p className={`min-h-7 self-start rounded-full text-xs font-bold ${won ? "bg-white/20 px-2 py-1.5" : ""}`}>
                {won && <><Icon name="checkCircle" lead />{final ? t.bestTotal : t.bestFees}</>}
              </p>
              <div>
                <h3 className="text-xl font-extrabold"><bdi>{name}</bdi></h3>
                <p className="min-h-4 text-xs opacity-80">{formerly && t.formerly.replace("{x}", formerly)}</p>
              </div>
              {currency && (
                <div>
                  <p className="text-xs opacity-80">{t.familyGets}</p>
                  {r.receives === null ? (
                    <p className="text-2xl font-extrabold">—</p>
                  ) : (
                    <p>
                      <bdi dir="ltr" className="text-2xl font-extrabold">
                        {r.rate!.estimated && "≈"}{whole(r.receives)}{r.mayGetMore && "+"}
                      </bdi>
                      <span className="block text-xs opacity-80">{currency}</span>
                    </p>
                  )}
                </div>
              )}
              <p>
                <span className="block text-xs opacity-80">{t.allFees}</span>
                <bdi dir="ltr" className="text-lg font-bold">{money(Math.round(r.fees))}</bdi> <span className="text-xs opacity-80">{t.perMonth}</span>
              </p>
              <button
                type="button"
                aria-expanded={joining === id}
                onClick={() => setJoining(joining === id ? null : id)}
                className={`mt-auto min-h-12 rounded-2xl px-2 text-sm font-bold ${won ? "bg-white text-[#2d2945]" : "bg-background"}`}
              >
                {asked.includes(id) ? <><Icon name="check" lead />{t.sent}</> : t.join}
              </button>
            </section>
          );
        })}
      </div>

      {joining && (
        <JoinRequest
          key={joining}
          lang={lang}
          t={t}
          provider={joining}
          providerName={results.find((r) => r.provider.id === joining)!.provider.name}
          person={person}
          asked={asked.includes(joining)}
          onAsked={(yes) => setAsked((list) => (yes ? [...list, joining] : list.filter((p) => p !== joining)))}
          onClose={() => setJoining(null)}
        />
      )}

      {unsure && (
        <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          <Icon name="warning" lead />{t.mayGetMore.replaceAll("{x}", unsure.provider.name).replace("{n}", money(unsure.provider.betterRateFrom!))}
        </p>
      )}

      <section className="overflow-hidden rounded-3xl bg-surface shadow-soft">
        <h3 className="px-4 pt-4 pb-2 text-lg font-bold">{t.howCounted}</h3>
        <table className="w-full table-fixed text-sm">
          <Head results={results} />
          <tbody>
            {steps.map((row, i) => (
              <tr key={row.label} className={`${i % 2 ? "" : "bg-brand-soft/50"} ${row.strong ? "text-base font-bold" : ""}`}>
                <th scope="row" className={`py-2.5 ps-4 text-start leading-tight ${row.strong ? "" : "font-medium"}`}>
                  <Icon name={row.icon} lead className="text-brand" />{row.label}
                </th>
                {results.map((r) => (
                  <td key={r.provider.id} className="px-1 py-2.5 text-center"><bdi>{row.cell(r)}</bdi></td>
                ))}
              </tr>
            ))}
            {currency && (
              <tr>
                <th scope="row" className="py-3 ps-4 text-start text-base leading-tight font-bold">
                  <Icon name="home" lead className="text-brand" />{t.familyGets}
                </th>
                {results.map((r) => (
                  <td key={r.provider.id} className="p-1 text-center">
                    <span className={`block rounded-2xl px-1 py-2 ${winner === r.provider.id ? LOOK[r.provider.id].full : LOOK[r.provider.id].soft}`}>
                      <bdi dir="ltr" className="block text-base font-extrabold">
                        {r.receives === null ? "—" : `${r.rate!.estimated ? "≈" : ""}${whole(r.receives)}${r.mayGetMore ? "+" : ""}`}
                      </bdi>
                      <span className="block text-xs opacity-80">{currency}</span>
                    </span>
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
        {times > 0 && (
          <p className="px-4 pt-2 pb-4 text-xs text-muted">
            {oldest && `${t.rateFrom.replace("{date}", date(oldest))} `}
            {estimated && `${t.estimated} `}
            {t.rateNote}
          </p>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3">
        {results.map((r) => (
          <GoodAndBad key={r.provider.id} t={t} r={r} rates={times > 0} />
        ))}
      </div>

      <details className="group overflow-hidden rounded-3xl bg-surface shadow-soft">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-4 font-bold [&::-webkit-details-marker]:hidden">
          {t.moreDetails}
          <Icon name="down" className="transition-transform group-open:rotate-180" />
        </summary>
        <table className="w-full table-fixed text-xs">
          <Head results={results} />
          <tbody>
            {facts(t).map((f, i) => (
              <tr key={f.label} className={`align-top ${i % 2 ? "" : "bg-brand-soft/50"}`}>
                <th scope="row" className="py-2.5 ps-4 text-start font-medium">{f.label}</th>
                {results.map((r) => (
                  <td key={r.provider.id} className="px-1.5 py-2.5 text-center">{f.cell(r.provider)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

function Head({ results }: { results: Result[] }) {
  return (
    <thead>
      <tr>
        <td className="w-[38%]" />
        {results.map((r) => (
          <th key={r.provider.id} scope="col" className={`px-1 py-2 text-center text-base font-extrabold ${LOOK[r.provider.id].text}`}>
            <bdi>{r.provider.name}</bdi>
          </th>
        ))}
      </tr>
    </thead>
  );
}

const facts = (t: T): { label: string; cell: (p: Provider) => string }[] => [
  { label: t.card, cell: (p) => (p.card === 0 ? t.cardIncluded : t.cardOptional.replace("{n}", String(p.card))) },
  { label: t.factCash, cell: (p) => t.places.replace("{n}", p.cashPlaces) },
  { label: t.factAtm, cell: () => t.notListed },
  { label: t.factFriends, cell: (p) => (p.has.friends ? t.friendsNeema : t.notListed) },
  { label: t.factCurrencies, cell: (p) => (p.has.currencies ? t.currenciesNeema : t.notListed) },
];

function GoodAndBad({ t, r, rates }: { t: T; r: Result; rates: boolean }) {
  const p = r.provider;
  const pros = p.id === "remitly" ? [t.remitly_pro1, t.remitly_pro2, t.remitly_pro3] : [t.neema_pro1, t.neema_pro2, t.neema_pro3];
  const cons = p.id === "remitly" ? [t.remitly_con1, t.remitly_con2] : [t.neema_con1, t.neema_con2];
  const missing = r.missing.map((n) => t.missing.replace("{x}", t[`need_${n}`]));
  return (
    <section className="flex min-w-0 flex-col gap-2 text-sm">
      <h3 className={`px-1 text-lg font-extrabold ${LOOK[p.id].text}`}><bdi>{p.name}</bdi></h3>
      <Points title={t.pros} icon="check" items={pros} className="bg-emerald-50 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100" />
      <Points title={t.cons} icon="close" items={[...missing, ...cons]} className="bg-rose-50 text-rose-950 dark:bg-rose-950 dark:text-rose-100" />
      {rates && (
        <a href={p.rateUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center px-1 font-semibold text-brand underline">
          <span>{t.seeRate}<Icon name="external" className="ms-1.5" /></span>
        </a>
      )}
    </section>
  );
}

function Points({ title, icon, items, className }: { title: string; icon: "check" | "close"; items: string[]; className: string }) {
  return (
    <div className={`rounded-2xl p-3 ${className} ${icon === "check" ? "" : "flex-1"}`}>
      <h4 className="font-bold">{title}</h4>
      <ul className="mt-1.5 flex flex-col gap-1.5 leading-snug">
        {items.map((text) => (
          <li key={text} className="flex gap-1.5">
            <Icon name={icon} className="mt-0.5" />
            <span className="min-w-0">{text}</span>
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

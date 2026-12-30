"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { rank, RATE_COUNTRIES, type Need, type RateCountry, type Result } from "@/lib/offers";
import type { ProviderRate, ProviderRates } from "@/lib/provider-rates";
import { JoinRequest } from "./join-request";

type T = Dictionary["offers"];
const AMOUNTS = [
  { min: 0, max: 0 },
  { min: 1, max: 1000 },
  { min: 1000, max: 3000 },
  { min: 3000, max: 5000 },
  { min: 5000, max: Infinity },
];
const NEEDS: Need[] = ["currencies", "friends"];

const money = (n: number) => `₪${n.toLocaleString("en-US", { maximumFractionDigits: 1 })}`;
const range = ({ min, max }: { min: number; max: number }, whole = false) => {
  const show = (n: number) => (whole ? Math.round(n).toLocaleString("en-US") : String(n));
  return show(min) === show(max) ? `₪${show(min)}` : `₪${show(min)}–${show(max)}`;
};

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
  const [country, setCountry] = useState<RateCountry | "other" | null>(startCountry);
  const [times, setTimes] = useState<number | null>(null);
  const [card, setCard] = useState<boolean | null>(null);
  const [needs, setNeeds] = useState<Need[]>([]);
  const [showing, setShowing] = useState(false);

  const sends = amount !== null && amount > 0;
  const ready = amount !== null && (!sends || (times !== null && country !== null)) && card !== null;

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
          {AMOUNTS.map((a, i) => (
            <Choice key={i} on={amount === i} onClick={() => setAmount(i)}>
              {a.max === 0
                ? t.none
                : a.min === 1
                  ? t.upTo.replace("{n}", "1,000")
                  : a.max === Infinity
                    ? t.over.replace("{n}", "5,000")
                    : <bdi dir="ltr">₪{a.min.toLocaleString("en-US")}–{a.max.toLocaleString("en-US")}</bdi>}
            </Choice>
          ))}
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
  const results = rank({ amount: AMOUNTS[amount], times: sending, card, needs }, shekelsPerDollar);
  return (
    <div className="flex flex-col gap-4 px-5 pt-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">{t.results}</h2>
        <button type="button" onClick={() => show(false)} className="min-h-11 shrink-0 font-semibold text-brand">
          <Icon name="edit" lead />{t.change}
        </button>
      </div>
      <p className="-mt-3 text-sm text-muted">{t.sortedBy}</p>
      <section className="rounded-2xl bg-brand-soft p-4 text-sm">
        <h3 className="font-bold"><Icon name="info" lead />{t.rateTitle}</h3>
        <p className="mt-1">{t.rateNote}</p>
      </section>
      {results.map((r, i) => (
        <Offer key={r.provider.id} lang={lang} t={t} r={r} first={i === 0} times={sending} to={to} rate={to ? rates[to]?.[r.provider.id] : undefined} card={card} person={person} asked={asked.includes(r.provider.id)} />
      ))}
      <p className="text-xs text-muted">
        {t.checked.replace("{date}", checked)} {t.disclaimer}
      </p>
    </div>
  );
}

function Offer({
  lang,
  t,
  r,
  first,
  times,
  to,
  rate,
  card,
  person,
  asked,
}: {
  lang: Locale;
  t: T;
  r: Result;
  first: boolean;
  times: number;
  to: RateCountry | null;
  rate: ProviderRate | undefined;
  card: boolean;
  person: { id: string; name: string; phone: string };
  asked: boolean;
}) {
  const p = r.provider;
  const usd = p.sendUsd > 0 && times > 0;
  // Every company gets the same lines in the same order.
  const costs = [
    { label: t.account, value: r.account.max === 0 ? t.free : range(r.account) },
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
      {first && (
        <p className="self-start rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand">
          <Icon name="checkCircle" lead />{t.best}
        </p>
      )}
      <header className="flex items-end justify-between gap-3">
        <div>
          <h3 className="text-xl font-bold"><bdi>{p.name}</bdi></h3>
          {p.formerly && <p className="text-sm text-muted">{t.formerly.replace("{x}", p.formerly)}</p>}
        </div>
        <p className="text-end">
          {usd && <span className="text-sm text-muted">{t.about} </span>}
          <bdi dir="ltr" className="text-2xl font-extrabold">{range(r.total, true)}</bdi>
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
        <div className="rounded-2xl bg-fan p-3">
          <p className="text-sm">{t.receives.replace("{n}", "1,000")}</p>
          {to && rate ? (
            <>
              <p>
                <bdi dir="ltr" className="text-xl font-extrabold">
                  {Math.round((1000 - rate.fee) * rate.rate).toLocaleString("en-US")} {RATE_COUNTRIES[to].currency}
                </bdi>
                {p.betterRateFrom && <span className="font-semibold"> {t.orMore}</span>}
              </p>
              <p className="text-xs text-foreground/70">
                {t.rateFrom.replace(
                  "{date}",
                  new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", timeZone: "Asia/Jerusalem" }).format(new Date(rate.updated)),
                )}
              </p>
            </>
          ) : (
            <p className="font-semibold">{t.noRate}</p>
          )}
          <a href={p.rateUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline">
            {t.seeRate}<Icon name="external" className="ms-1.5" />
          </a>
        </div>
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

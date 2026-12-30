// The companies in the price comparison. Prices are the companies' own
// published ones; update them here, and CHECKED with them.
//
// When every company's rate is known, the order is by what the family gets in
// the end: the amount, minus every fee, at that company's rate.

/** Off: only staff see the comparison. Turn on after the lawyer's approval. */
export const COMPARE_OPEN = false;

export const CHECKED = "2026-12";

export type ProviderId = "remitly" | "neema";
export type Need = "currencies" | "friends";

// Countries we can show an exchange rate for. page: in Remitly's web address.
export const RATE_COUNTRIES = {
  IN: { currency: "INR", page: "india" },
  TH: { currency: "THB", page: "thailand" },
  LK: { currency: "LKR", page: "sri-lanka" },
  PH: { currency: "PHP", page: "philippines" },
} as const;
export type RateCountry = keyof typeof RATE_COUNTRIES;

export type Provider = {
  id: ProviderId;
  name: string;
  formerly?: string;
  monthly: { min: number; max: number }; // ₪ for the account
  card: number; // ₪ a month for the card, on top of the account; 0 = included
  sendUsd: number; // $ for each transfer abroad
  betterRateFrom?: number; // ₪ in one transfer; the published rate is for less
  rateUrl: string; // where the company shows today's rate
  cashPlaces: string;
  has: Partial<Record<Need, true>>; // what the company says it offers
};

export const providers: Provider[] = [
  {
    // remitly.com/blog/lp/landing-en and .../remitly-card-get-started-english
    id: "remitly",
    name: "Remitly",
    formerly: "Rewire",
    monthly: { min: 19.9, max: 22.9 },
    card: 0,
    sendUsd: 0,
    betterRateFrom: 1000,
    rateUrl: "https://www.remitly.com/il/en",
    cashPlaces: "300+",
    has: {},
  },
  {
    // The company's brochure, December 2026
    id: "neema",
    name: "Neema",
    monthly: { min: 0, max: 0 },
    card: 18,
    sendUsd: 4,
    rateUrl: "https://getneema.com/en/personal/",
    cashPlaces: "160",
    has: { currencies: true, friends: true },
  },
];

export const providerName = (id: string) => providers.find((p) => p.id === id)?.name ?? id;

/** For ₪1: how much arrives. fee: ₪ for each transfer. */
export type ProviderRate = {
  rate: number;
  fee: number;
  updated: string;
  estimated?: boolean; // worked out from an earlier reading and today's market
};

// Neema's website doesn't let our server read its calculator, so this is a
// reading made by hand (bank account; the same rate for ₪1,000 and ₪3,000).
// market: the market rate that day. A company keeps about the same distance
// from the market, so for a while later days can be estimated from it.
export const NEEMA_READING = {
  day: "2026-12-30",
  goodForDays: 30,
  rates: {
    IN: { rate: 27.961, fee: 13.36, market: 28.225234 },
    TH: { rate: 10.06, fee: 13.44, market: 10.241259 },
    LK: { rate: 99.598, fee: 13.42, market: 98.90446 },
    PH: { rate: 19.161, fee: 13.36, market: 19.387042 },
  } satisfies Record<RateCountry, { rate: number; fee: number; market: number }>,
};
/** large: the rate from betterRateFrom in one transfer, when we know it. */
export type CompanyRates = ProviderRate & { large?: ProviderRate };
export type ProviderRates = Partial<Record<RateCountry, Partial<Record<ProviderId, CompanyRates>>>>;

export type Answers = {
  amount: number; // ₪ set aside for home in a month, fees included; 0 = doesn't send
  times: number;
  to: RateCountry | null; // null: a country without rates
  card: boolean;
  needs: Need[];
};

export type Result = {
  provider: Provider;
  account: number; // the highest published price, so nobody pays more than shown
  card: number;
  sending: number;
  fees: number; // everything, ₪ a month
  left: number; // ₪ that are exchanged
  rate: ProviderRate | null;
  receives: number | null; // in the family's currency, a month
  mayGetMore: boolean; // a better rate applies, but the company doesn't publish it
  missing: Need[];
};

export function compare(answers: Answers, rates: ProviderRates, shekelsPerDollar: number): Result[] {
  const { amount, to } = answers;
  const times = amount > 0 ? answers.times : 0;
  const results = providers.map((provider): Result => {
    const known = times && to ? rates[to]?.[provider.id] : undefined;
    const large = times > 0 && !!provider.betterRateFrom && amount / times >= provider.betterRateFrom;
    const rate = (large && known?.large) || known || null;
    const card = answers.card ? provider.card : 0;
    const sending = times * (rate ? rate.fee : provider.sendUsd * shekelsPerDollar);
    const fees = provider.monthly.max + card + sending;
    const left = Math.max(0, amount - fees);
    return {
      provider,
      account: provider.monthly.max,
      card,
      sending,
      fees,
      left,
      rate,
      receives: rate ? left * rate.rate : null,
      mayGetMore: large && !!known && !known.large,
      missing: answers.needs.filter((n) => !provider.has[n]),
    };
  });
  if (results.every((r) => r.receives !== null)) return results.sort((a, b) => b.receives! - a.receives!);
  return results.sort((a, b) => a.missing.length - b.missing.length || a.fees - b.fees);
}

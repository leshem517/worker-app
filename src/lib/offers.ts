// The companies in the price comparison. Prices are the companies' own
// published ones; update them here, and CHECKED with them.
//
// The order never depends on the exchange rate: it changes all the time, and
// Remitly's better rate from ₪1,000 isn't on its public page. What the family
// gets for ₪1,000 is shown next to it instead (see provider-rates.ts).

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

export type Answers = {
  amount: { min: number; max: number }; // ₪ sent home in a month
  times: number;
  card: boolean;
  needs: Need[];
};

export type Result = {
  provider: Provider;
  account: { min: number; max: number };
  card: number;
  sending: number;
  total: { min: number; max: number };
  missing: Need[];
};

/** What fits best first: what was asked for, then the lower monthly cost. */
export function rank(answers: Answers, shekelsPerDollar: number): Result[] {
  const times = answers.amount.max === 0 ? 0 : answers.times;
  return providers
    .map((provider) => {
      const card = answers.card ? provider.card : 0;
      const sending = times * provider.sendUsd * shekelsPerDollar;
      const { min, max } = provider.monthly;
      return {
        provider,
        account: provider.monthly,
        card,
        sending,
        total: { min: min + card + sending, max: max + card + sending },
        missing: answers.needs.filter((n) => !provider.has[n]),
      };
    })
    .sort((a, b) => a.missing.length - b.missing.length || a.total.min + a.total.max - b.total.min - b.total.max);
}

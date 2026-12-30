import "server-only";
import { cacheLife } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getRates } from "@/lib/rates";
import { RATE_COUNTRIES, type ProviderRate, type ProviderRates, type RateCountry } from "@/lib/offers";

const DAYS_SHOWN = 2;

/** A company's rate is always close to the market's; anything else is a mistake. */
export function plausible(rate: number, market: number | undefined): boolean {
  return !!market && rate > market * 0.85 && rate < market * 1.05;
}

// Remitly's public page for each country says "1 ILS = 27.48 INR": its
// everyday rate, without a fee. Read about once an hour.
async function remitlyRate(country: RateCountry): Promise<ProviderRate | null> {
  "use cache";
  cacheLife("hours");
  const { currency, page } = RATE_COUNTRIES[country];
  try {
    const res = await fetch(`https://www.remitly.com/il/en/money-transfer/send-money-to-${page}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const found = (await res.text()).replace(/<[^>]*>/g, " ").match(new RegExp(`1\\s+ILS\\s*=\\s*([\\d,.]+)\\s+${currency}`));
    const rate = Number(found?.[1].replace(/,/g, ""));
    if (!rate) throw new Error("rate not found");
    return { rate, fee: 0, updated: new Date().toISOString() };
  } catch (error) {
    console.error("remitly rate failed:", country, error);
    return null;
  }
}

/** Every rate that is fresh and makes sense. */
export async function getProviderRates(): Promise<ProviderRates> {
  const countries = Object.keys(RATE_COUNTRIES) as RateCountry[];
  const supabase = await createClient();
  const [market, remitly, { data: typed, error }] = await Promise.all([
    getRates(),
    Promise.all(countries.map(remitlyRate)),
    supabase
      .from("provider_rates")
      .select("provider, country, rate, fee, updated_at")
      .gte("updated_at", new Date(Date.now() - DAYS_SHOWN * 86_400_000).toISOString()),
  ]);
  if (error) console.error("provider rates failed:", error.message);
  const out: ProviderRates = {};
  countries.forEach((country, i) => {
    const real = market?.perShekel[RATE_COUNTRIES[country].currency];
    const byHand = (provider: string): ProviderRate | undefined => {
      const row = typed?.find((r) => r.country === country && r.provider === provider);
      if (!row || !plausible(Number(row.rate), real)) return undefined;
      return { rate: Number(row.rate), fee: Number(row.fee), updated: row.updated_at as string };
    };
    const everyday = remitly[i];
    const neema = byHand("neema");
    out[country] = {
      // Remitly's page has only the rate for small transfers; staff can add
      // the better one, for ₪1,000 or more, from its app.
      ...(everyday && plausible(everyday.rate, real) ? { remitly: { ...everyday, large: byHand("remitly") } } : {}),
      ...(neema ? { neema } : {}),
    };
  });
  return out;
}

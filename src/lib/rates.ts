import { cacheLife } from "next/cache";

export type Rates = { updated: string; perShekel: Record<string, number> };

/**
 * Exchange rates against the shekel, refreshed about once an hour.
 * Free rates by ExchangeRate-API (open access, needs a credit link).
 */
export async function getRates(): Promise<Rates | null> {
  "use cache";
  cacheLife("hours");
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/ILS", { signal: AbortSignal.timeout(8000) });
    const data = (await res.json()) as { result: string; time_last_update_utc: string; rates: Record<string, number> };
    if (data.result !== "success") return null;
    return { updated: data.time_last_update_utc, perShekel: data.rates };
  } catch (error) {
    console.error("rates: failed", error);
    return null;
  }
}

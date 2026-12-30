import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { countryName } from "@/lib/places";
import { getRates } from "@/lib/rates";
import { providers, RATE_COUNTRIES, type RateCountry } from "@/lib/offers";
import { createClient } from "@/lib/supabase/server";
import { RateRow } from "./rate-row";

// For staff (in Hebrew): type in Neema's exchange rates from its website.
export default function RatesPage() {
  return (
    <main dir="rtl" lang="he" className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
      <Suspense fallback={<p className="p-6 text-muted">טוען…</p>}>
        <Rates />
      </Suspense>
    </main>
  );
}

async function Rates() {
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect(`/he/login?next=/he/staff/rates`);
  const supabase = await createClient();
  const { data: isStaff } = await supabase.rpc("is_staff");
  if (isStaff !== true) notFound();
  const [{ data }, market] = await Promise.all([
    supabase.from("provider_rates").select("country, rate, fee, updated_at").eq("provider", "neema"),
    getRates(),
  ]);

  return (
    <>
      <header className="flex items-center gap-3 border-b border-line bg-background px-3 py-2">
        <Link href="/he/staff" aria-label="חזרה" className="rounded-full p-2 text-2xl leading-none hover:bg-surface">
          <Icon name="back" />
        </Link>
        <h1 className="text-lg font-semibold"><Icon name="rates" lead />שערי ההמרה של נימה</h1>
      </header>
      <div className="flex flex-col gap-4 p-4">
        <p>
          פתחו את{" "}
          <a href={providers.find((p) => p.id === "neema")!.rateUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">
            המחשבון של נימה
          </a>
          , בחרו מדינה, חשבון בנק וסכום של 1,000 ₪, והעתיקו לכאן את השער ואת העמלה.
        </p>
        <p className="text-sm text-muted">העובדים רואים כל שער יומיים מהעדכון, ואז הוא מוסתר. השערים של רמיטלי מתעדכנים לבד.</p>
        {(Object.keys(RATE_COUNTRIES) as RateCountry[]).map((country) => {
          const row = data?.find((r) => r.country === country);
          return (
            <RateRow
              key={country}
              country={country}
              name={countryName(country, "he")}
              currency={RATE_COUNTRIES[country].currency}
              market={market?.perShekel[RATE_COUNTRIES[country].currency] ?? null}
              saved={row ? { rate: Number(row.rate), fee: Number(row.fee), updated: row.updated_at as string } : null}
            />
          );
        })}
      </div>
    </>
  );
}

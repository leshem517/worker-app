import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { countryName } from "@/lib/places";
import { getRates } from "@/lib/rates";
import { providers, RATE_COUNTRIES, type ProviderId, type RateCountry } from "@/lib/offers";
import { createClient } from "@/lib/supabase/server";
import { RateRow } from "./rate-row";

// For staff (in Hebrew): type in the exchange rates that can't be read
// automatically: Neema's, and Remitly's better one for ₪1,000 or more.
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
    supabase.from("provider_rates").select("provider, country, rate, fee, updated_at"),
    getRates(),
  ]);

  const rows = (provider: ProviderId) =>
    (Object.keys(RATE_COUNTRIES) as RateCountry[]).map((country) => {
      const row = data?.find((r) => r.country === country && r.provider === provider);
      const { currency } = RATE_COUNTRIES[country];
      return (
        <RateRow
          key={country}
          provider={provider}
          country={country}
          name={countryName(country, "he")}
          currency={currency}
          market={market?.perShekel[currency] ?? null}
          saved={row ? { rate: Number(row.rate), fee: Number(row.fee), updated: row.updated_at as string } : null}
        />
      );
    });

  return (
    <>
      <header className="flex items-center gap-3 border-b border-line bg-background px-3 py-2">
        <Link href="/he/staff" aria-label="חזרה" className="rounded-full p-2 text-2xl leading-none hover:bg-surface">
          <Icon name="back" />
        </Link>
        <h1 className="text-lg font-semibold"><Icon name="rates" lead />שערי ההמרה</h1>
      </header>
      <div className="flex flex-col gap-4 p-4">
        <p className="text-sm text-muted">שער שמקלידים כאן מוצג יומיים. אחרי זה, אצל נימה מוצגת הערכה לפי הקריאה האחרונה ושער השוק.</p>
        <h2 className="text-lg font-bold">נימה</h2>
        <p>
          פתחו את{" "}
          <a href={providers.find((p) => p.id === "neema")!.rateUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">
            המחשבון של נימה
          </a>
          , בחרו מדינה, חשבון בנק וסכום של 1,000 ₪, והעתיקו לכאן את השער ואת העמלה.
        </p>
        {rows("neema")}
        <h2 className="mt-4 text-lg font-bold">רמיטלי, בהעברה של 1,000 ₪ ומעלה</h2>
        <p>
          השער הרגיל של רמיטלי מתעדכן לבד. השער הטוב יותר, מ-1,000 ₪, מופיע רק אצלם: בחרו מדינה וסכום של 1,000 ₪, והעתיקו אותו לכאן. בלי זה נכתוב לעובד שאולי יקבל יותר.
        </p>
        {rows("remitly")}
      </div>
    </>
  );
}

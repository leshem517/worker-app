import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { BackHeader } from "@/components/back-header";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { getRates } from "@/lib/rates";
import { getProviderRates } from "@/lib/provider-rates";
import { countryName } from "@/lib/places";
import { CHECKED, COMPARE_OPEN, RATE_COUNTRIES, type RateCountry } from "@/lib/offers";
import { createClient } from "@/lib/supabase/server";
import { canCompare } from "../access";
import { MoneyCompare } from "./money-compare";

// Accounts for salary and sending money home: a few questions, then the
// companies in the order that fits the answers.
export default async function MoneyPage({ params }: PageProps<"/[lang]/my-info/compare/money">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-4">
      <BackHeader lang={lang} href={`/${lang}/my-info/compare`} backLabel={dict.offers.back} title={dict.compare.title} />
      <Suspense fallback={<div className="h-96" />}>
        <Loader lang={lang} t={dict.offers} />
      </Suspense>
    </main>
  );
}

async function Loader({ lang, t }: { lang: Locale; t: Dictionary["offers"] }) {
  const { user, profile } = await getCurrentUserAndProfile();
  const here = `/${lang}/my-info/compare/money`;
  if (!user) redirect(`/${lang}/login?next=${here}`);
  if (!profile) redirect(`/${lang}/profile?next=${here}`);
  if (!(await canCompare())) notFound();

  const supabase = await createClient();
  const [{ data: open }, rates, providerRates] = await Promise.all([
    supabase.from("leads").select("provider").eq("user_id", user.id).is("sent_at", null),
    getRates(),
    getProviderRates(),
  ]);
  const countries = (Object.keys(RATE_COUNTRIES) as RateCountry[]).map((id) => ({ id, name: countryName(id, lang) }));
  const checked = new Intl.DateTimeFormat(lang, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${CHECKED}-01`));

  return (
    <>
      {!COMPARE_OPEN && <p className="mx-5 mt-2 rounded-2xl bg-brand-soft px-4 py-2 text-sm">{t.preview}</p>}
      <MoneyCompare
        lang={lang}
        t={t}
        checked={checked}
        // Only used to turn "about $4" into shekels.
        shekelsPerDollar={rates?.perShekel.USD ? 1 / rates.perShekel.USD : 3.4}
        rates={providerRates}
        countries={countries}
        startCountry={countries.find((c) => c.id === profile.origin_country)?.id ?? null}
        person={{ id: user.id, name: profile.display_name, phone: user.phone ? `+${user.phone.replace(/^\+/, "")}` : "" }}
        asked={(open ?? []).map((l) => l.provider as string)}
      />
    </>
  );
}

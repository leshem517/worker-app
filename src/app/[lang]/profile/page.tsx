import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { cities, cityName, countryName, originCountries } from "@/lib/places";
import { ProfileForm } from "./profile-form";

// Create or edit your profile. New users land here right after signing in.
export default async function ProfilePage({ params }: PageProps<"/[lang]/profile">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-10">
      <Suspense fallback={<div className="h-96" />}>
        <ProfileLoader lang={lang} t={t.profile} />
      </Suspense>
    </main>
  );
}

async function ProfileLoader({ lang, t }: { lang: Locale; t: Dictionary["profile"] }) {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login`);

  const countries = originCountries
    .map((code) => ({ value: code, label: countryName(code, lang) }))
    .sort((a, b) => a.label.localeCompare(b.label, lang));
  const cityOptions = cities
    .map((c) => ({ value: c.id, label: cityName(c.id, lang) }))
    .sort((a, b) => a.label.localeCompare(b.label, lang));

  return (
    <>
      <div className="flex flex-col gap-2 text-center">
        <h1 className="text-3xl font-bold">{profile ? t.titleEdit : t.titleNew}</h1>
        <p className="text-muted">{t.intro}</p>
      </div>
      <ProfileForm
        lang={lang}
        t={t}
        userId={user.id}
        initial={{
          displayName:
            profile?.display_name ??
            (user.user_metadata?.full_name as string | undefined) ??
            "",
          avatarUrl:
            profile?.avatar_url ??
            (user.user_metadata?.avatar_url as string | undefined) ??
            null,
          originCountry: profile?.origin_country ?? "",
          homeCity: profile?.home_city ?? "",
          workCity: profile?.work_city ?? "",
        }}
        countries={countries}
        cities={cityOptions}
      />
    </>
  );
}

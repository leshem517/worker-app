import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDirection, isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { cities, cityName, countryName, originCountries } from "@/lib/places";
import { safeNextPath } from "@/lib/format";
import { ProfileForm } from "./profile-form";
import { SignOutButton } from "../sign-out-button";

// Create or edit your profile. New users land here right after signing in.
export default async function ProfilePage({
  params,
  searchParams,
}: PageProps<"/[lang]/profile">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-6">
      <Suspense fallback={<div className="h-96" />}>
        <ProfileLoader lang={lang} t={t} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ProfileLoader({
  lang,
  t,
  searchParams,
}: {
  lang: Locale;
  t: Dictionary;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login`);
  const nextParam = (await searchParams).next;
  const next = safeNextPath(typeof nextParam === "string" ? nextParam : null);

  const countries = originCountries
    .map((code) => ({ value: code, label: countryName(code, lang) }))
    .sort((a, b) => a.label.localeCompare(b.label, lang));
  const cityOptions = cities
    .map((c) => ({ value: c.id, label: cityName(c.id, lang) }))
    .sort((a, b) => a.label.localeCompare(b.label, lang));

  return (
    <>
      {profile && (
        <Link
          href={`/${lang}`}
          className="self-start rounded-full px-2 py-1 text-brand hover:bg-surface"
        >
          {getDirection(lang) === "rtl" ? "→" : "←"} {t.chats.title}
        </Link>
      )}
      <div className="flex flex-col gap-2 text-center">
        <h1 className="text-3xl font-bold">{profile ? t.profile.titleEdit : t.profile.titleNew}</h1>
        <p className="text-muted">{t.profile.intro}</p>
      </div>
      <ProfileForm
        lang={lang}
        t={t.profile}
        userId={user.id}
        next={next}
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
      <div className="mt-4 flex flex-col items-center gap-4 border-t border-line pt-6">
        {(user.email || user.phone) && (
          <p className="text-center text-sm text-muted">
            {t.profile.signedInAs}{" "}
            <bdi dir="ltr" className="font-semibold text-foreground">
              {user.email || `+${user.phone}`}
            </bdi>
          </p>
        )}
        <Link href={`/${lang}/language`} className="text-muted underline">
          {t.home.changeLanguage}
        </Link>
        <SignOutButton lang={lang} label={t.home.signOut} />
      </div>
    </>
  );
}

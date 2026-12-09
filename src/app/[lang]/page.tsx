import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { cityName, countryName } from "@/lib/places";
import { Avatar } from "@/components/avatar";
import { SignOutButton } from "./sign-out-button";

// Home screen. Not signed in -> sign-in screen. No profile yet -> profile setup.
// Chats replace the placeholder text in task 5.
export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-8 px-4 py-12 text-center">
      <p className="text-sm font-medium text-brand">{t.app.name}</p>

      {/* Reading the sign-in needs the request, so it streams in. */}
      <Suspense fallback={<div className="h-64" />}>
        <SignedInHome lang={lang} t={t.home} />
      </Suspense>

      <Link href={`/${lang}/language`} className="text-sm text-muted underline">
        {t.home.changeLanguage}
      </Link>
    </main>
  );
}

async function SignedInHome({ lang, t }: { lang: Locale; t: Dictionary["home"] }) {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login`);
  if (!profile) redirect(`/${lang}/profile`);

  const details = [
    profile.origin_country && countryName(profile.origin_country, lang),
    profile.home_city && cityName(profile.home_city, lang),
  ].filter(Boolean);

  return (
    <div className="flex flex-col items-center gap-5">
      <Avatar url={profile.avatar_url} name={profile.display_name} size={96} />
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">
          {t.welcome}, <bdi>{profile.display_name}</bdi>
        </h1>
        {details.length > 0 && <p className="text-muted">{details.join(" · ")}</p>}
      </div>
      <Link href={`/${lang}/profile`} className="font-semibold text-brand underline">
        {t.editProfile}
      </Link>
      <p className="rounded-xl bg-surface px-4 py-3 text-muted">{t.comingSoon}</p>
      <SignOutButton lang={lang} label={t.signOut} />
    </div>
  );
}

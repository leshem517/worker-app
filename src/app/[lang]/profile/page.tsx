import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { cityName, countryName, originCountries } from "@/lib/places";
import { safeNextPath } from "@/lib/format";
import { ProfileForm } from "./profile-form";
import { DeleteAccount } from "./delete-account";
import { ProfileHero } from "./profile-hero";
import { Fold, Group, ROW, RowBody } from "./rows";
import { OnlineSwitch, PhotoChoice } from "./settings";
import { Icon, type IconName } from "@/components/icon";
import { createClient } from "@/lib/supabase/server";
import { CHATS_OPEN } from "@/lib/features";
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
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 pt-6 pb-4">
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

  const form = (
    <ProfileForm
      lang={lang}
      t={t.profile}
      tc={t.cities}
      userId={user.id}
      next={next}
      editing={!!profile}
      initial={{
        displayName: profile?.display_name ?? (user.user_metadata?.full_name as string | undefined) ?? "",
        avatarUrl: profile?.avatar_url ?? (user.user_metadata?.avatar_url as string | undefined) ?? null,
        originCountry: profile?.origin_country ?? "",
        homeCity: profile?.home_city ?? "",
        workCity: profile?.work_city ?? "",
      }}
      countries={countries}
      cityNames={{
        home: profile?.home_city ? cityName(profile.home_city, lang) : "",
        work: profile?.work_city ? cityName(profile.work_city, lang) : "",
      }}
    />
  );
  const signedInAs = user.email || (user.phone ? `+${user.phone}` : null);

  // First visit: just the form.
  if (!profile) {
    return (
      <>
        <div className="flex flex-col gap-2 text-center">
          <h1 className="text-3xl font-bold">{t.profile.titleNew}</h1>
          {CHATS_OPEN && <p className="text-muted">{t.profile.intro}</p>}
        </div>
        {form}
        <SignOutButton lang={lang} className="min-h-11 text-muted">
          <Icon name="leave" lead />
          {t.home.signOut}
        </SignOutButton>
      </>
    );
  }

  const supabase = await createClient();
  const { data: presence } = await supabase.from("presence").select("show_online").maybeSingle();
  const facts: { icon: IconName; text: string }[] = [];
  if (profile.origin_country) facts.push({ icon: "globe", text: countryName(profile.origin_country, lang) });
  if (profile.home_city) facts.push({ icon: "home", text: cityName(profile.home_city, lang) });
  if (profile.work_city) facts.push({ icon: "work", text: cityName(profile.work_city, lang) });

  return (
    <>
      <ProfileHero
        t={t.profile}
        me={t.me}
        userId={user.id}
        name={profile.display_name}
        avatarUrl={profile.avatar_url}
        status={profile.status_text}
        facts={facts}
      />
      <Group title={t.me.details}>
        <Fold icon="user" title={t.me.editDetails}>
          {form}
        </Fold>
      </Group>
      {CHATS_OPEN && (
        <>
          <Group title={t.me.privacy}>
            <OnlineSwitch initial={presence?.show_online !== false} me={t.me} />
          </Group>
          <Group title={t.me.photos}>
            <PhotoChoice me={t.me} />
          </Group>
        </>
      )}
      <Group title={t.me.account}>
        {signedInAs && (
          <div className={ROW}>
            <RowBody
              icon="info"
              title={t.profile.signedInAs}
              hint={
                <bdi dir="ltr" className="break-all">
                  {signedInAs}
                </bdi>
              }
            />
          </div>
        )}
        <Link href={`/${lang}/language`} className={ROW}>
          <RowBody icon="languages" title={t.home.changeLanguage} />
          <Icon name="next" className="text-muted/60" />
        </Link>
        <SignOutButton lang={lang} className={ROW}>
          <RowBody icon="leave" title={t.home.signOut} />
        </SignOutButton>
      </Group>
      <DeleteAccount lang={lang} t={t.account} />
    </>
  );
}

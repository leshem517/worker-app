import { Icon } from "@/components/icon";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { cityName, countryOptions } from "@/lib/places";
import { NewGroupForm } from "./new-group-form";

// Create a closed group or an open community.
export default async function NewGroupPage({ params }: PageProps<"/[lang]/new">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-6">
      <Link href={`/${lang}`} className="self-start rounded-full px-2 py-1 text-brand hover:bg-surface">
        <Icon name="back" /> {t.chats.title}
      </Link>
      <h1 className="text-3xl font-bold">{t.groups.newTitle}</h1>
      <Suspense fallback={<div className="h-96" />}>
        <NewGroupLoader lang={lang} t={t} />
      </Suspense>
    </main>
  );
}

async function NewGroupLoader({ lang, t }: { lang: Locale; t: Dictionary }) {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login?next=/${lang}/new`);
  if (!profile) redirect(`/${lang}/profile?next=/${lang}/new`);

  return (
    <NewGroupForm
      lang={lang}
      t={t.groups}
      tc={t.cities}
      countries={countryOptions(lang)}
      cityLabel={profile.work_city ? cityName(profile.work_city, lang) : ""}
      defaults={{ city: profile.work_city ?? "", origin: profile.origin_country ?? "" }}
    />
  );
}

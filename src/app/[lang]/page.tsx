import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { io } from "next/cache";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { createClient } from "@/lib/supabase/server";
import { SignOutButton } from "./sign-out-button";

// Home screen. People who aren't signed in are sent to the sign-in screen.
// Profile and chats replace this in tasks 3 and 5.
export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-8 px-4 py-12 text-center">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-brand">{t.app.name}</p>
        <h1 className="text-3xl font-bold">{t.home.welcome}</h1>
      </div>

      {/* Reading the sign-in needs the request, so it streams in. */}
      <Suspense fallback={<div className="h-24" />}>
        <SignedInUser lang={lang} t={t.home} />
      </Suspense>

      <Link href={`/${lang}/language`} className="text-sm text-muted underline">
        {t.home.changeLanguage}
      </Link>
    </main>
  );
}

async function SignedInUser({ lang, t }: { lang: Locale; t: Dictionary["home"] }) {
  // Supabase checks the clock when it reads the sign-in, so this part
  // must run per request, not while pages are pre-built.
  await io();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${lang}/login`);

  const shownAs =
    (user.user_metadata?.full_name as string | undefined) ??
    user.email ??
    (user.phone ? `+${user.phone}` : "");

  return (
    <div className="flex flex-col items-center gap-4">
      <p className="text-muted">
        {t.signedInAs} <bdi className="font-semibold text-foreground">{shownAs}</bdi>
      </p>
      <p className="rounded-xl bg-surface px-4 py-3 text-muted">{t.comingSoon}</p>
      <SignOutButton lang={lang} label={t.signOut} />
    </div>
  );
}

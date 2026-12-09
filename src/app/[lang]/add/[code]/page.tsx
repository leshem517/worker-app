import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";

// Someone opened a friend's personal link: start (or reopen) a chat with them.
// The link code isn't known ahead of time, so everything here happens per request.
export default function AddContactPage({ params }: PageProps<"/[lang]/add/[code]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 px-4 py-12 text-center">
      <Suspense fallback={<p className="text-muted">…</p>}>
        <AddContactLoader params={params} />
      </Suspense>
    </main>
  );
}

async function AddContactLoader({ params }: { params: Promise<{ lang: string; code: string }> }) {
  const { lang, code } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return <AddContact lang={lang} code={code} t={t.chats} />;
}

async function AddContact({ lang, code, t }: { lang: Locale; code: string; t: Dictionary["chats"] }) {
  const { user, profile } = await getCurrentUserAndProfile();
  const here = `/${lang}/add/${encodeURIComponent(code)}`;
  // Sign in first, then come straight back here.
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(here)}`);
  if (!profile) redirect(`/${lang}/profile?next=${encodeURIComponent(here)}`);

  const supabase = await createClient();
  const { data: conversationId, error } = await supabase.rpc("start_direct_with_link", {
    p_code: code,
  });
  if (!error && conversationId) redirect(`/${lang}/chat/${conversationId}`);

  const message = error?.message.includes("own link") ? t.ownLink : t.linkInvalid;
  return (
    <>
      <p className="text-lg">{message}</p>
      <Link href={`/${lang}`} className="font-semibold text-brand underline">
        {t.title}
      </Link>
    </>
  );
}

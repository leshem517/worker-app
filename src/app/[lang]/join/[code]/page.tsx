import { Icon } from "@/components/icon";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/avatar";
import { JoinButton } from "@/components/join-button";

// Someone opened an invite link (or scanned its QR code): show what they're
// invited to, and let them join.
export default function JoinPage({ params }: PageProps<"/[lang]/join/[code]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-5 px-4 py-12 text-center">
      <Suspense fallback={<p className="text-muted">…</p>}>
        <JoinLoader params={params} />
      </Suspense>
    </main>
  );
}

async function JoinLoader({ params }: { params: Promise<{ lang: string; code: string }> }) {
  const { lang, code } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return <Join lang={lang} code={code} t={t} />;
}

async function Join({ lang, code, t }: { lang: Locale; code: string; t: Dictionary }) {
  const { user, profile } = await getCurrentUserAndProfile();
  const here = `/${lang}/join/${encodeURIComponent(code)}`;
  // Sign in first, then come straight back here.
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(here)}`);
  if (!profile) redirect(`/${lang}/profile?next=${encodeURIComponent(here)}`);

  const g = t.groups;
  const supabase = await createClient();
  const { data } = await supabase.rpc("invite_preview", { p_code: code });
  const invite = (data as
    | {
        conversation_id: string;
        type: string;
        name: string | null;
        description: string | null;
        avatar_url: string | null;
        member_count: number;
        already_member: boolean;
      }[]
    | null)?.[0];

  if (!invite) {
    return (
      <>
        <p className="text-lg">{g.inviteInvalid}</p>
        <Link href={`/${lang}`} className="font-semibold text-brand underline">
          {t.chats.title}
        </Link>
      </>
    );
  }
  if (invite.already_member) redirect(`/${lang}/chat/${invite.conversation_id}`);

  const name = invite.name ?? "?";
  return (
    <>
      <p className="text-muted">{g.joinTitle}</p>
      <Avatar url={invite.avatar_url} name={name} size={96} />
      <bdi className="text-2xl font-bold">{name}</bdi>
      <p className="text-muted">
        {invite.type === "community" ? <><Icon name="community" lead />{g.community}</> : <><Icon name="lock" lead />{g.group}</>} ·{" "}
        {g.membersCount.replace("{n}", String(invite.member_count))}
      </p>
      {invite.description && (
        <p dir="auto" className="whitespace-pre-wrap">{invite.description}</p>
      )}
      <JoinButton
        lang={lang}
        how={{ invite: code }}
        labels={{ join: g.join, joining: g.joining, error: g.joinError }}
        className="min-h-14 w-full rounded-2xl bg-brand text-lg font-semibold text-white disabled:opacity-50"
      />
      <Link href={`/${lang}`} className="text-muted underline">
        {t.chats.title}
      </Link>
    </>
  );
}

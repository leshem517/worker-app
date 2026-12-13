import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { formatChatTime } from "@/lib/format";
import { Avatar } from "@/components/avatar";
import { Logo } from "@/components/logo";
import { ShareLinkButton } from "./share-link-button";
import { InviteContacts } from "./invite-contacts";
import { ChatListLive } from "./chat-list-live";

type ChatRow = {
  id: string;
  type: "direct" | "group" | "community";
  name: string | null;
  avatar_url: string | null;
  last_message_at: string;
  last_body: string | null;
  last_kind: "text" | "voice" | "image" | "file" | "location" | "contact" | null;
  last_sender: string | null;
  unread: boolean;
  other_user: string | null;
  other_name: string | null;
  other_avatar: string | null;
};

// Home screen = the chat list.
// Not signed in -> sign-in screen. No profile yet -> profile setup.
export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-4">
      <Suspense fallback={<div className="h-64" />}>
        <ChatList lang={lang} t={t} />
      </Suspense>
    </main>
  );
}

async function ChatList({ lang, t }: { lang: Locale; t: Dictionary }) {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login`);
  if (!profile) redirect(`/${lang}/profile`);

  const supabase = await createClient();
  const { data } = await supabase.rpc("my_conversations");
  const chats = (data ?? []) as ChatRow[];
  const { data: isStaff } = await supabase.rpc("is_staff");
  const now = new Date();

  function preview(c: ChatRow) {
    const text =
      c.last_kind === "image" ? `📷 ${t.chats.photo}`
      : c.last_kind === "voice" ? `🎤 ${t.chats.voice}`
      : c.last_kind === "location" ? `📍 ${t.chats.location}`
      : c.last_kind === "contact" ? `👤 ${t.chats.contact}`
      : c.last_kind === "file" ? `📄 ${c.last_body ?? t.chats.document}`
      : c.last_body ?? "";
    return c.last_sender === user!.id && text ? `${t.chats.you}: ${text}` : text;
  }

  return (
    <>
      <ChatListLive />
      <header className="sticky top-0 z-10 flex items-center justify-between bg-background/90 px-5 py-3 backdrop-blur-md">
        <Logo name={t.app.name} />
        <div className="flex items-center gap-2">
          {isStaff === true && (
            <Link
              href="/he/staff"
              aria-label="מסך ניהול"
              title="מסך ניהול"
              className="flex size-10 items-center justify-center rounded-full text-xl hover:bg-surface"
            >
              🛡️
            </Link>
          )}
          <Link
            href={`/${lang}/new`}
            className="flex h-10 items-center rounded-full bg-brand px-4 font-semibold text-white shadow-soft"
          >
            + {t.groups.new}
          </Link>
        </div>
      </header>

      <h1 className="px-5 pb-2 text-3xl font-bold">{t.chats.title}</h1>
      {chats.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-12 text-center">
          <p className="text-lg text-muted">{t.chats.empty}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2 px-4 pt-1">
          {chats.map((c) => {
            const title = c.type === "direct" ? c.other_name ?? t.chats.deletedUser : c.name ?? "?";
            const picture = c.type === "direct" ? c.other_avatar : c.avatar_url;
            return (
              <li key={c.id}>
                <Link
                  href={`/${lang}/chat/${c.id}`}
                  className={`flex items-center gap-3 rounded-2xl border bg-background px-3 py-3 shadow-soft transition-colors hover:bg-surface ${
                    c.unread ? "border-brand/40 ring-1 ring-brand/20" : "border-line"
                  }`}
                >
                  <Avatar url={picture} name={title} size={52} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-baseline justify-between gap-2">
                      <bdi className={`truncate ${c.unread ? "font-bold" : "font-semibold"}`}>{title}</bdi>
                      <span className={`shrink-0 text-xs ${c.unread ? "font-semibold text-brand" : "text-muted"}`}>
                        {c.last_body || c.last_kind ? formatChatTime(c.last_message_at, lang, now) : ""}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <bdi className={`truncate text-sm ${c.unread ? "text-foreground" : "text-muted"}`}>
                        {preview(c)}
                      </bdi>
                      {c.unread && <span className="size-3 shrink-0 rounded-full bg-brand shadow-soft" aria-hidden="true" />}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mx-4 mt-4 flex flex-col gap-3 rounded-2xl bg-brand-soft p-4">
        <ShareLinkButton
          lang={lang}
          labels={{
            shareLink: t.chats.shareLink,
            linkCopied: t.chats.linkCopied,
            shareText: t.chats.shareText,
            error: t.profile.error,
          }}
        />
        <InviteContacts
          labels={{
            inviteContacts: t.chats.inviteContacts,
            inviteHint: t.chats.inviteHint,
            whatsapp: t.chats.whatsapp,
            sms: t.chats.sms,
            contactsNotSupported: t.chats.contactsNotSupported,
            noPhone: t.chats.noPhone,
            shareText: t.chats.shareText,
            error: t.profile.error,
          }}
        />
      </div>
    </>
  );
}

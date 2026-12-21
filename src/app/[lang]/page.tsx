import { Icon, type IconName } from "@/components/icon";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { formatChatTime } from "@/lib/format";
import { OnlineDot } from "@/components/presence";
import { Avatar } from "@/components/avatar";
import { Logo } from "@/components/logo";
import { ShareLinkButton } from "./share-link-button";
import { InviteContacts } from "./invite-contacts";
import { ChatListLive } from "./chat-list-live";
import { DraftPreview } from "./draft-preview";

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

  // What the last message was: an icon for photos, recordings and so on.
  function preview(c: ChatRow) {
    const kinds: Partial<Record<NonNullable<ChatRow["last_kind"]>, [IconName, string]>> = {
      image: ["camera", t.chats.photo],
      voice: ["mic", t.chats.voice],
      location: ["pin", t.chats.location],
      contact: ["contact", t.chats.contact],
      file: ["file", c.last_body ?? t.chats.document],
    };
    const kind = c.last_kind ? kinds[c.last_kind] : undefined;
    const text = kind ? kind[1] : c.last_body ?? "";
    if (!text) return null;
    return (
      <>
        {c.last_sender === user!.id && `${t.chats.you}: `}
        {kind && <Icon name={kind[0]} lead />}
        {text}
      </>
    );
  }

  return (
    <>
      <ChatListLive />
      <header className="flex items-center justify-between px-5 pt-4 pb-2">
        <Logo name={t.app.name} />
        <div className="flex items-center gap-2">
          {isStaff === true && (
            <Link
              href="/he/staff"
              aria-label="מסך ניהול"
              title="מסך ניהול"
              className="flex size-10 items-center justify-center rounded-full text-xl hover:bg-surface"
            >
              <Icon name="shield" />
            </Link>
          )}
          <Link
            href={`/${lang}/new`}
            className="flex h-10 items-center rounded-full bg-background/80 px-4 text-sm font-semibold text-brand shadow-soft"
          >
            <Icon name="plus" lead />{t.groups.new}
          </Link>
        </div>
      </header>

      <h1 className="px-5 pt-1 pb-2.5 text-2xl leading-tight font-extrabold tracking-tight">{t.chats.title}</h1>
      {chats.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-12 text-center">
          <p className="text-lg text-muted">{t.chats.empty}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-1 px-4">
          {chats.map((c) => {
            const title = c.type === "direct" ? c.other_name ?? t.chats.deletedUser : c.name ?? "?";
            const picture = c.type === "direct" ? c.other_avatar : c.avatar_url;
            return (
              <li key={c.id}>
                <Link
                  href={`/${lang}/chat/${c.id}`}
                  className={`flex items-center gap-2.5 rounded-2xl px-3 py-1 shadow-soft transition-colors ${
                    c.unread ? "bg-fan" : "bg-background/75"
                  }`}
                >
                  <span className="relative shrink-0">
                    <Avatar url={picture} name={title} size={34} />
                    {c.type === "direct" && c.other_user && <OnlineDot userId={c.other_user} label={t.chats.online} />}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-baseline justify-between gap-2">
                      <bdi className={`truncate text-[15px] leading-[1.35rem] ${c.unread ? "font-bold" : "font-semibold"}`}>{title}</bdi>
                      <span className={`shrink-0 text-[11px] ${c.unread ? "font-semibold text-brand" : "text-muted"}`}>
                        {c.last_body || c.last_kind ? formatChatTime(c.last_message_at, lang, now) : ""}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <bdi className={`truncate text-[13px] leading-[1.1rem] ${c.unread ? "text-foreground" : "text-muted"}`}>
                        <DraftPreview userId={user.id} conversationId={c.id} label={t.chats.draft}>
                          {preview(c)}
                        </DraftPreview>
                      </bdi>
                      {c.unread && <span className="size-2 shrink-0 rounded-full bg-(--brand)" aria-hidden="true" />}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mx-5 mt-6 flex flex-col gap-2.5 rounded-[1.75rem] bg-background/55 p-4">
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

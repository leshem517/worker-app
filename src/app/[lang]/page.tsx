import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { formatChatTime } from "@/lib/format";
import { Avatar } from "@/components/avatar";
import { ShareLinkButton } from "./share-link-button";
import { ChatListLive } from "./chat-list-live";

type ChatRow = {
  id: string;
  type: "direct" | "group" | "community";
  name: string | null;
  avatar_url: string | null;
  last_message_at: string;
  last_body: string | null;
  last_kind: "text" | "voice" | "image" | null;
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
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col">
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
      : c.last_body ?? "";
    return c.last_sender === user!.id && text ? `${t.chats.you}: ${text}` : text;
  }

  return (
    <>
      <ChatListLive />
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-background px-4 py-3">
        <h1 className="text-2xl font-bold">{t.chats.title}</h1>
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
            href={`/${lang}/communities`}
            aria-label={t.groups.searchCommunities}
            title={t.groups.searchCommunities}
            className="flex size-10 items-center justify-center rounded-full text-xl hover:bg-surface"
          >
            🔍
          </Link>
          <Link
            href={`/${lang}/new`}
            className="flex h-10 items-center rounded-full bg-brand px-4 font-semibold text-white"
          >
            + {t.groups.new}
          </Link>
          <Link href={`/${lang}/profile`} aria-label={t.chats.myProfile}>
            <Avatar url={profile.avatar_url} name={profile.display_name} size={40} />
          </Link>
        </div>
      </header>

      {chats.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-12 text-center">
          <p className="text-lg text-muted">{t.chats.empty}</p>
        </div>
      ) : (
        <ul className="flex-1 divide-y divide-line">
          {chats.map((c) => {
            const title = c.type === "direct" ? c.other_name ?? "?" : c.name ?? "?";
            const picture = c.type === "direct" ? c.other_avatar : c.avatar_url;
            return (
              <li key={c.id}>
                <Link
                  href={`/${lang}/chat/${c.id}`}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-surface"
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
                      {c.unread && <span className="size-2.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <div className="sticky bottom-0 border-t border-line bg-background px-4 py-4">
        <ShareLinkButton
          lang={lang}
          labels={{
            shareLink: t.chats.shareLink,
            linkCopied: t.chats.linkCopied,
            shareText: t.chats.shareText,
            error: t.profile.error,
          }}
        />
      </div>
    </>
  );
}

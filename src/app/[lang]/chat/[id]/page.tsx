import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDirection, isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/avatar";
import { UserMenu } from "@/components/safety";
import { MESSAGE_COLUMNS } from "./types";
import { ChatRoom, type ChatMessage } from "./chat-room";
import type { TranslationMap } from "./actions";

const PAGE_SIZE = 50;

// The chat id isn't known ahead of time, so everything here happens per request.
export default function ChatPage({ params }: PageProps<"/[lang]/chat/[id]">) {
  return (
    <main className="mx-auto flex h-dvh w-full max-w-md flex-col">
      <Suspense fallback={<div className="flex-1" />}>
        <ChatParams params={params} />
      </Suspense>
    </main>
  );
}

async function ChatParams({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return <ChatLoader lang={lang} id={id} t={t.chats} groupsT={t.groups} safetyT={t.safety} />;
}

async function ChatLoader({
  lang,
  id,
  t,
  groupsT,
  safetyT,
}: {
  lang: Locale;
  id: string;
  t: Dictionary["chats"];
  groupsT: Dictionary["groups"];
  safetyT: Dictionary["safety"];
}) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();

  // The rules only return the chat if I'm a member of it (or it's an open community).
  const { data: conversation } = await supabase
    .from("conversations")
    .select("id, type, name, avatar_url, admins_only_post, pinned_message_id")
    .eq("id", id)
    .maybeSingle();
  if (!conversation) notFound();

  const { data: memberRows } = await supabase
    .from("members")
    .select("user_id, role")
    .eq("conversation_id", id);
  const memberIds = (memberRows ?? []).map((m) => m.user_id as string);
  // An open community I haven't joined: join it from the search screen first.
  if (!memberIds.includes(user.id)) redirect(`/${lang}/communities`);
  const myRole = memberRows?.find((m) => m.user_id === user.id)?.role as string | undefined;
  const isAdmin = conversation.type !== "direct" && (myRole === "owner" || myRole === "admin");

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_url")
    .in("id", memberIds);
  const people = Object.fromEntries(
    (profiles ?? []).map((p) => [p.id, { name: p.display_name as string, avatar: p.avatar_url as string | null }]),
  );

  const { data: latest } = await supabase
    .from("messages")
    .select(MESSAGE_COLUMNS)
    .eq("conversation_id", id)
    .order("created_at", { ascending: false })
    .limit(PAGE_SIZE);
  const messages = ((latest ?? []) as ChatMessage[]).reverse();

  // The pinned message may be older than the messages loaded above.
  const pinnedId = conversation.pinned_message_id as string | null;
  let pinned = (pinnedId && messages.find((m) => m.id === pinnedId)) || null;
  if (pinnedId && !pinned) {
    const { data } = await supabase
      .from("messages")
      .select(MESSAGE_COLUMNS)
      .eq("id", pinnedId)
      .maybeSingle();
    pinned = (data as ChatMessage | null) ?? null;
  }

  // Translations into my language that were already made (saved once, reused).
  const { data: saved } = await supabase
    .from("translations")
    .select("message_id, text")
    .eq("lang", lang)
    .in("message_id", [...messages.map((m) => m.id), ...(pinned ? [pinned.id] : [])]);
  const translations: TranslationMap = Object.fromEntries(
    (saved ?? []).map((row) => [row.message_id as string, { source: null, text: row.text as string }]),
  );

  const other =
    conversation.type === "direct" ? memberIds.find((m) => m !== user.id) : undefined;
  const title =
    conversation.type === "direct"
      ? (other ? people[other]?.name || "?" : t.deletedUser)
      : conversation.name ?? "?";
  // Did I block the other person in this personal chat?
  let blocked = false;
  if (other) {
    const { data: block } = await supabase
      .from("blocks")
      .select("blocked_user_id")
      .eq("user_id", user.id)
      .eq("blocked_user_id", other)
      .maybeSingle();
    blocked = !!block;
  }
  const picture =
    conversation.type === "direct"
      ? (other && people[other]?.avatar) || null
      : conversation.avatar_url;

  return (
    <>
      <header className="z-10 mx-3 mt-[max(0.5rem,env(safe-area-inset-top))] flex items-center gap-3 rounded-3xl border border-line bg-background/90 px-2 py-1.5 shadow-soft backdrop-blur-md">
        <Link
          href={`/${lang}`}
          aria-label={t.back}
          className="rounded-full p-2 text-2xl leading-none hover:bg-surface"
        >
          {/* Points "back" in both directions of reading. */}
          {getDirection(lang) === "rtl" ? "→" : "←"}
        </Link>
        {conversation.type === "direct" ? (
          <>
            <Avatar url={picture} name={title} size={40} />
            <bdi className="truncate text-lg font-semibold">{title}</bdi>
            {other && (
              <UserMenu myId={user.id} userId={other} name={title} blocked={blocked} t={safetyT} />
            )}
          </>
        ) : (
          // Groups and communities: tap the name for members and invites.
          <Link
            href={`/${lang}/chat/${id}/info`}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-xl hover:bg-surface"
          >
            <Avatar url={picture} name={title} size={40} />
            <span className="flex min-w-0 flex-col">
              <bdi className="truncate text-lg font-semibold">{title}</bdi>
              <span className="truncate text-xs text-muted">
                {conversation.type === "community" ? "🌍" : "🔒"}{" "}
                {groupsT.membersCount.replace("{n}", String(memberIds.length))}
              </span>
            </span>
          </Link>
        )}
      </header>
      <ChatRoom
        lang={lang}
        t={t}
        conversationId={id}
        myId={user.id}
        isGroup={conversation.type !== "direct"}
        people={people}
        initialMessages={messages}
        initialTranslations={translations}
        isAdmin={isAdmin}
        s={safetyT}
        blocked={blocked}
        initialAdminsOnly={!!conversation.admins_only_post}
        initialPinned={pinned}
        g={{
          pin: groupsT.pin,
          unpin: groupsT.unpin,
          pinned: groupsT.pinned,
          photo: groupsT.photo,
          voice: groupsT.voice,
          adminsOnlyNotice: groupsT.adminsOnlyNotice,
        }}
      />
    </>
  );
}

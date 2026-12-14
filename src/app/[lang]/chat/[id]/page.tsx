import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { UserMenu } from "@/components/safety";
import { Icon } from "@/components/icon";
import { PersonLine } from "@/components/presence";
import { readStatus } from "@/lib/status";
import { MESSAGE_COLUMNS } from "./types";
import { ChatFrame } from "./chat-frame";
import { ChatRoom, type ChatMessage } from "./chat-room";
import type { TranslationMap } from "./actions";

const PAGE_SIZE = 50;

// The chat id isn't known ahead of time, so everything here happens per request.
export default function ChatPage({ params }: PageProps<"/[lang]/chat/[id]">) {
  return (
    <ChatFrame>
      <Suspense fallback={<div className="flex-1" />}>
        <ChatParams params={params} />
      </Suspense>
    </ChatFrame>
  );
}

async function ChatParams({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return <ChatLoader lang={lang} id={id} t={t.chats} me={t.me} groupsT={t.groups} safetyT={t.safety} />;
}

async function ChatLoader({
  lang,
  id,
  t,
  me,
  groupsT,
  safetyT,
}: {
  lang: Locale;
  id: string;
  t: Dictionary["chats"];
  me: Dictionary["me"];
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
    .select("id, display_name, avatar_url, status_text")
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
  const status = readStatus(profiles?.find((p) => p.id === other)?.status_text as string | null | undefined, me);
  const picture =
    conversation.type === "direct"
      ? (other && people[other]?.avatar) || null
      : conversation.avatar_url;

  return (
    <>
      <ChatRoom
        lang={lang}
        t={t}
        conversationId={id}
        back={
          <Link
            href={`/${lang}`}
            aria-label={t.back}
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-foreground/70 hover:bg-surface"
          >
            {/* Points "back" in both directions of reading. */}
            <svg viewBox="0 0 24 24" className="size-6 rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
        }
        title={title}
        picture={picture}
        // Groups and communities: tap the name for members and invites.
        infoHref={conversation.type === "direct" ? null : `/${lang}/chat/${id}/info`}
        subtitle={
          conversation.type !== "direct" ? (
            <span className="truncate text-xs text-muted">
              <Icon name={conversation.type === "community" ? "community" : "lock"} lead />
              {groupsT.membersCount.replace("{n}", String(memberIds.length))}
            </span>
          ) : other && !blocked ? (
            <PersonLine userId={other} label={t.online} status={status} />
          ) : null
        }
        menu={
          other ? <UserMenu myId={user.id} userId={other} name={title} blocked={blocked} t={safetyT} /> : null
        }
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

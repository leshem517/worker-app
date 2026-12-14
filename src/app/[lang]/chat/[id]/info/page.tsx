import { Icon } from "@/components/icon";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { cityName, countryName } from "@/lib/places";
import { readStatus } from "@/lib/status";
import { Avatar } from "@/components/avatar";
import { InviteBox } from "./invite-box";
import { LeaveButton } from "./leave-button";
import { AddMembers, AdminsOnlyToggle, MemberActions } from "./admin-tools";

// Details of a group or community: who's in it, and how to invite people.
export default function GroupInfoPage({ params }: PageProps<"/[lang]/chat/[id]/info">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <Suspense fallback={<div className="h-96" />}>
        <InfoParams params={params} />
      </Suspense>
    </main>
  );
}

async function InfoParams({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return <InfoLoader lang={lang} id={id} t={t} />;
}

const ROLE_ORDER = { owner: 0, admin: 1, member: 2 } as const;

async function InfoLoader({ lang, id, t }: { lang: Locale; id: string; t: Dictionary }) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const { data: conversation } = await supabase
    .from("conversations")
    .select("id, type, name, description, avatar_url, city, origin_tag, admins_only_post")
    .eq("id", id)
    .maybeSingle();
  if (!conversation || conversation.type === "direct") notFound();

  const { data: memberRows } = await supabase
    .from("members")
    .select("user_id, role")
    .eq("conversation_id", id);
  const members = (memberRows ?? []) as { user_id: string; role: keyof typeof ROLE_ORDER }[];
  const me = members.find((m) => m.user_id === user.id);
  // Not a member (e.g. an open community found in search): nothing to show here.
  if (!me) redirect(`/${lang}/communities`);

  // People I blocked (only my own list is visible to me).
  const { data: blockRows } = await supabase.from("blocks").select("blocked_user_id");
  const blockedIds = new Set((blockRows ?? []).map((b) => b.blocked_user_id as string));

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_url, status_text")
    .in("id", members.map((m) => m.user_id));
  const people = new Map((profiles ?? []).map((p) => [p.id as string, p]));

  members.sort(
    (a, b) =>
      ROLE_ORDER[a.role] - ROLE_ORDER[b.role] ||
      String(people.get(a.user_id)?.display_name ?? "").localeCompare(
        String(people.get(b.user_id)?.display_name ?? ""),
        lang,
      ),
  );

  const isCommunity = conversation.type === "community";
  const isAdmin = me.role === "owner" || me.role === "admin";
  const canInvite = isCommunity || isAdmin;
  const g = t.groups;
  const title = conversation.name ?? "?";
  const tags = [
    conversation.city ? <span key="city"><Icon name="pin" lead />{cityName(conversation.city, lang)}</span> : null,
    conversation.origin_tag ? <span key="origin"><Icon name="languages" lead />{countryName(conversation.origin_tag, lang)}</span> : null,
  ].filter(Boolean);

  return (
    <>
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-background/70 px-3 py-2 backdrop-blur-xl">
        <Link
          href={`/${lang}/chat/${id}`}
          aria-label={g.back}
          className="rounded-full p-2 text-2xl leading-none hover:bg-surface"
        >
          <Icon name="back" />
        </Link>
        <h1 className="truncate text-lg font-semibold">{g.info}</h1>
      </header>

      <section className="flex flex-col items-center gap-2 px-4 py-6 text-center">
        <Avatar url={conversation.avatar_url} name={title} size={96} />
        <bdi className="text-2xl font-bold">{title}</bdi>
        <p className="text-muted">
          {isCommunity ? <><Icon name="community" lead />{g.community}</> : <><Icon name="lock" lead />{g.group}</>} ·{" "}
          {g.membersCount.replace("{n}", String(members.length))}
        </p>
        {tags.length > 0 && <p className="flex flex-wrap justify-center gap-x-3 text-sm text-muted">{tags}</p>}
        {conversation.description && (
          <p dir="auto" className="whitespace-pre-wrap">{conversation.description}</p>
        )}
      </section>

      {canInvite && (
        <InviteBox
          conversationId={id}
          labels={{
            invite: g.invite,
            inviteHint: g.inviteHint,
            copyLink: g.copyLink,
            linkCopied: g.linkCopied,
            share: g.share,
            shareText: g.shareText,
            name: title,
          }}
        />
      )}

      {isAdmin && (
        <section className="flex flex-col gap-3 border-t border-line px-4 py-4">
          <h2 className="text-lg font-semibold">{g.settings}</h2>
          <AdminsOnlyToggle
            conversationId={id}
            value={!!conversation.admins_only_post}
            labels={{ adminsOnly: g.adminsOnly, error: g.actionError }}
          />
          <AddMembers
            conversationId={id}
            labels={{
              addMembers: g.addMembers,
              addHint: g.addHint,
              noContacts: g.noContacts,
              add: g.add,
              error: g.actionError,
            }}
          />
        </section>
      )}

      <section className="border-t border-line px-4 py-4">
        <h2 className="mb-2 text-lg font-semibold">{g.members}</h2>
        <ul className="divide-y divide-line">
          {members.map((m) => {
            const p = people.get(m.user_id);
            const name = (p?.display_name as string | undefined) ?? "?";
            const status = readStatus(p?.status_text as string | null | undefined, t.me);
            return (
              <li key={m.user_id} className="flex items-center gap-3 py-2">
                <Avatar url={(p?.avatar_url as string | null) ?? null} name={name} size={40} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <bdi className="truncate">
                    {name}
                    {m.user_id === user.id && <span className="text-muted"> ({g.you})</span>}
                  </bdi>
                  {status && (
                    <span className="text-xs break-words text-muted">
                      {status.icon && <Icon name={status.icon} lead />}
                      <bdi>{status.text}</bdi>
                    </span>
                  )}
                </div>
                {m.role !== "member" && (
                  <span className="rounded-full bg-surface px-2 py-0.5 text-xs text-brand">
                    {m.role === "owner" ? g.roleOwner : g.roleAdmin}
                  </span>
                )}
                {m.user_id !== user.id && (
                  <MemberActions
                    conversationId={id}
                    myId={user.id}
                    blocked={blockedIds.has(m.user_id)}
                    safety={t.safety}
                    userId={m.user_id}
                    name={name}
                    role={m.role}
                    myRole={me.role}
                    labels={{
                      makeAdmin: g.makeAdmin,
                      removeAdmin: g.removeAdmin,
                      remove: g.removeMember,
                      removeConfirm: g.removeConfirm,
                      error: g.actionError,
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {me.role !== "owner" && (
        <section className="border-t border-line px-4 py-6">
          <LeaveButton
            lang={lang}
            conversationId={id}
            userId={user.id}
            labels={{ leave: g.leave, confirm: g.leaveConfirm }}
          />
        </section>
      )}
    </>
  );
}

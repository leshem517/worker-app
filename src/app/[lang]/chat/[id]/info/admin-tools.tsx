"use client";

import { Icon } from "@/components/icon";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/avatar";
import { SafetyItems } from "@/components/safety";
import type { Dictionary } from "@/i18n/dictionaries";

type Role = "owner" | "admin" | "member";

function useAction(errorText: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(action: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true);
    setError(null);
    const { error } = await action();
    setBusy(false);
    if (error) {
      console.error("admin action failed:", error.message);
      setError(errorText);
      return false;
    }
    router.refresh();
    return true;
  }
  return { busy, error, run };
}

const small =
  "min-h-10 rounded-xl border-2 px-3 text-sm font-semibold disabled:opacity-50";

// The "more" menu next to a member: report or block them, and for admins also
// make or unmake admin and remove from the group.
export function MemberActions({
  conversationId,
  myId,
  userId,
  name,
  role,
  myRole,
  blocked,
  labels,
  safety,
}: {
  conversationId: string;
  myId: string;
  userId: string;
  name: string;
  role: Role;
  myRole: Role;
  blocked: boolean;
  labels: { makeAdmin: string; removeAdmin: string; remove: string; removeConfirm: string; error: string };
  safety: Dictionary["safety"];
}) {
  const { busy, error, run } = useAction(labels.error);
  // Admins manage regular members; only the owner manages other admins.
  const canManage =
    (myRole === "owner" && role !== "owner") || (myRole === "admin" && role === "member");

  const supabase = createClient();
  const setRole = (r: "admin" | "member") =>
    run(() => supabase.rpc("set_member_role", { p_conversation: conversationId, p_user: userId, p_role: r }));
  const remove = () => {
    if (!window.confirm(labels.removeConfirm.replace("{name}", name))) return;
    run(() => supabase.from("members").delete().eq("conversation_id", conversationId).eq("user_id", userId));
  };

  return (
    <details className="relative">
      <summary
        aria-label={safety.options}
        className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full text-xl hover:bg-surface"
      >
        <Icon name="more" />
      </summary>
      <div className="absolute end-0 z-10 mt-1 flex w-60 flex-col gap-2 rounded-xl border border-line bg-background p-2 shadow-lg">
        {canManage && (role === "member" ? (
          <button type="button" disabled={busy} onClick={() => setRole("admin")} className={`${small} border-brand text-brand`}>
            {labels.makeAdmin}
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={() => setRole("member")} className={`${small} border-line`}>
            {labels.removeAdmin}
          </button>
        ))}
        {canManage && (
          <button
            type="button"
            disabled={busy}
            onClick={remove}
            className={`${small} border-red-300 text-red-700 dark:text-red-300`}
          >
            {labels.remove}
          </button>
        )}
        <SafetyItems myId={myId} userId={userId} name={name} blocked={blocked} t={safety} />
        {error && (
          <p role="alert" className="text-xs text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}

// Group settings: "only admins can send messages".
export function AdminsOnlyToggle({
  conversationId,
  value,
  labels,
}: {
  conversationId: string;
  value: boolean;
  labels: { adminsOnly: string; error: string };
}) {
  const { busy, error, run } = useAction(labels.error);
  return (
    <>
      <label className="flex min-h-12 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={value}
          disabled={busy}
          onChange={(e) => {
            const next = e.target.checked;
            run(() =>
              createClient().from("conversations").update({ admins_only_post: next }).eq("id", conversationId),
            );
          }}
          className="h-6 w-6 accent-[var(--color-brand)]"
        />
        <span className="flex-1">{labels.adminsOnly}</span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </>
  );
}

type Contact = { id: string; display_name: string; avatar_url: string | null };

// Add people the admin already chats with.
export function AddMembers({
  conversationId,
  labels,
}: {
  conversationId: string;
  labels: { addMembers: string; addHint: string; noContacts: string; add: string; error: string };
}) {
  const [open, setOpen] = useState(false);
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const { busy, error, run } = useAction(labels.error);

  async function load() {
    setOpen(true);
    const { data, error } = await createClient().rpc("addable_contacts", { p_conversation: conversationId });
    if (error) console.error("contacts failed:", error.message);
    setContacts((data ?? []) as Contact[]);
  }

  async function add(id: string) {
    const ok = await run(() =>
      createClient().rpc("add_member", { p_conversation: conversationId, p_user: id }),
    );
    if (ok) setContacts((current) => current?.filter((c) => c.id !== id) ?? null);
  }

  if (!open) {
    return (
      <button type="button" onClick={load} className="min-h-12 w-full rounded-2xl border-2 border-brand font-semibold text-brand">
        <Icon name="plus" lead />{labels.addMembers}
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted">{labels.addHint}</p>
      {contacts === null ? (
        <p className="text-muted">…</p>
      ) : contacts.length === 0 ? (
        <p className="text-muted">{labels.noContacts}</p>
      ) : (
        <ul className="divide-y divide-line">
          {contacts.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-2">
              <Avatar url={c.avatar_url} name={c.display_name} size={40} />
              <bdi className="flex-1 truncate">{c.display_name}</bdi>
              <button
                type="button"
                disabled={busy}
                onClick={() => add(c.id)}
                className="min-h-10 rounded-xl bg-brand px-4 font-semibold text-white disabled:opacity-50"
              >
                {labels.add}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

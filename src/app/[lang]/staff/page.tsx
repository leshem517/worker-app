import { Icon } from "@/components/icon";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { translateMessages } from "@/lib/translate";
import { ReportActions, UnbanButton } from "./staff-actions";

// The staff screen (in Hebrew): open reports, translated into Hebrew, with
// buttons to remove content and block users. Only staff can open it.
export default function StaffPage() {
  return (
    <main dir="rtl" lang="he" className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
      <Suspense fallback={<p className="p-6 text-muted">טוען…</p>}>
        <Staff />
      </Suspense>
    </main>
  );
}

type Report = {
  id: string;
  reporter_id: string | null;
  target_type: "message" | "user" | "conversation";
  target_id: string;
  reason: string | null;
  reason_he: string | null;
  created_at: string;
};
type Message = {
  id: string;
  conversation_id: string;
  sender_id: string | null;
  kind: "text" | "voice" | "image" | "file" | "location" | "contact";
  body: string | null;
  media_url: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
  deleted_role: string | null;
  created_at: string;
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Jerusalem" });

async function Staff() {
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect(`/he/login?next=/he/staff`);
  const supabase = await createClient();
  const { data: isStaff } = await supabase.rpc("is_staff");
  if (isStaff !== true) notFound();

  const { data: reportRows } = await supabase
    .from("reports")
    .select("id, reporter_id, target_type, target_id, reason, reason_he, created_at")
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(100);
  const reports = (reportRows ?? []) as Report[];

  // The reported messages, and the chats they're in.
  const messageIds = reports.filter((r) => r.target_type === "message").map((r) => r.target_id);
  const { data: messageRows } = messageIds.length
    ? await supabase
        .from("messages")
        .select("id, conversation_id, sender_id, kind, body, media_url, deleted_at, deleted_by, deleted_role, created_at")
        .in("id", messageIds)
    : { data: [] };
  const messages = new Map(((messageRows ?? []) as Message[]).map((m) => [m.id, m]));
  // Deleted messages: their content is kept in the staff-only archive.
  const deletedIds = [...messages.values()].filter((m) => m.deleted_at).map((m) => m.id);
  const { data: archiveRows } = deletedIds.length
    ? await supabase.from("message_archive").select("message_id, body, media_url").in("message_id", deletedIds)
    : { data: [] };
  for (const a of archiveRows ?? []) {
    const m = messages.get(a.message_id as string);
    if (m) {
      m.body = a.body as string | null;
      m.media_url = a.media_url as string | null;
    }
  }
  const conversationIds = [...new Set([...messages.values()].map((m) => m.conversation_id))];
  const { data: convRows } = conversationIds.length
    ? await supabase.from("conversations").select("id, type, name").in("id", conversationIds)
    : { data: [] };
  const conversations = new Map((convRows ?? []).map((c) => [c.id as string, c]));

  const { data: banRows } = await supabase
    .from("bans")
    .select("user_id, reason, created_at")
    .order("created_at", { ascending: false });
  const banned = new Set((banRows ?? []).map((b) => b.user_id as string));

  // Names of everyone involved.
  const peopleIds = new Set<string>();
  for (const r of reports) {
    if (r.reporter_id) peopleIds.add(r.reporter_id);
    if (r.target_type === "user") peopleIds.add(r.target_id);
  }
  for (const m of messages.values()) {
    if (m.sender_id) peopleIds.add(m.sender_id);
    if (m.deleted_by) peopleIds.add(m.deleted_by);
  }
  for (const b of banRows ?? []) peopleIds.add(b.user_id as string);
  const { data: profileRows } = peopleIds.size
    ? await supabase.from("profiles").select("id, display_name").in("id", [...peopleIds])
    : { data: [] };
  const names = new Map((profileRows ?? []).map((p) => [p.id as string, p.display_name as string]));
  const nameOf = (id: string | null) => (id && names.get(id)) || "(לא ידוע)";

  // Hebrew for the staff member: reported messages and report reasons.
  const admin = createAdminClient();
  const hebrew = new Map<string, string>();
  const textMessages = [...messages.values()].filter((m) => m.body);
  if (textMessages.length) {
    const { data: saved } = await supabase
      .from("translations")
      .select("message_id, text")
      .eq("lang", "he")
      .in("message_id", textMessages.map((m) => m.id));
    for (const row of saved ?? []) hebrew.set(row.message_id as string, row.text as string);
    const missing = textMessages.filter((m) => !hebrew.has(m.id));
    if (missing.length) {
      const translated = await translateMessages(
        missing.slice(0, 20).map((m) => ({ id: m.id, text: m.body! })),
        "he",
      );
      const needed = translated.filter((t) => t.source !== "he" && t.source !== "und");
      for (const t of needed) hebrew.set(t.id, t.text);
      if (needed.length) {
        await admin
          .from("translations")
          .upsert(needed.map((t) => ({ message_id: t.id, lang: "he", text: t.text })), {
            onConflict: "message_id,lang",
            ignoreDuplicates: true,
          });
      }
    }
  }
  const reasonsMissing = reports.filter((r) => r.reason && !r.reason_he);
  if (reasonsMissing.length) {
    const translated = await translateMessages(
      reasonsMissing.slice(0, 20).map((r) => ({ id: r.id, text: r.reason! })),
      "he",
    );
    for (const t of translated) {
      const original = reasonsMissing.find((r) => r.id === t.id)!;
      original.reason_he = t.source === "he" ? original.reason : t.text;
      await admin.from("reports").update({ reason_he: original.reason_he }).eq("id", t.id);
    }
  }

  // Short-lived links to see reported photos and hear recordings.
  const mediaLinks = new Map<string, string>();
  await Promise.all(
    [...messages.values()]
      .filter((m) => m.media_url)
      .map(async (m) => {
        const { data } = await admin.storage.from("chat-media").createSignedUrl(m.media_url!, 600);
        if (data?.signedUrl) mediaLinks.set(m.id, data.signedUrl);
      }),
  );

  return (
    <>
      <header className="flex items-center gap-3 border-b border-line bg-background px-3 py-2">
        <Link href="/he" aria-label="חזרה" className="rounded-full p-2 text-2xl leading-none hover:bg-surface">
          <Icon name="back" />
        </Link>
        <h1 className="text-lg font-semibold"><Icon name="shield" lead />מסך ניהול – דיווחים פתוחים ({reports.length})</h1>
      </header>
      <Link href="/he/staff/leads" className="mx-4 mt-4 flex min-h-12 items-center justify-between rounded-2xl bg-surface px-4 font-semibold shadow-soft">
        <span><Icon name="contact" lead />רוצים להצטרף לספק (השוואת מחירים)</span>
        <Icon name="next" />
      </Link>
      <Link href="/he/staff/rates" className="mx-4 mt-2 flex min-h-12 items-center justify-between rounded-2xl bg-surface px-4 font-semibold shadow-soft">
        <span><Icon name="rates" lead />שערי ההמרה (השוואת מחירים)</span>
        <Icon name="next" />
      </Link>

      {reports.length === 0 ? (
        <p className="px-4 py-12 text-center text-muted">אין דיווחים פתוחים.</p>
      ) : (
        <ul className="divide-y divide-line">
          {reports.map((r) => {
            const m = r.target_type === "message" ? messages.get(r.target_id) : undefined;
            const conv = m ? conversations.get(m.conversation_id) : undefined;
            const offender = m ? m.sender_id : r.target_type === "user" ? r.target_id : null;
            const link = m ? mediaLinks.get(m.id) : undefined;
            return (
              <li key={r.id} className="flex flex-col gap-2 px-4 py-4">
                <p className="text-xs text-muted">
                  {when(r.created_at)} · דיווח של <bdi>{nameOf(r.reporter_id)}</bdi>
                </p>

                {r.target_type === "user" && (
                  <p className="font-semibold">
                    דיווח על המשתמש: <bdi>{nameOf(r.target_id)}</bdi>
                    {banned.has(r.target_id) && <span className="ms-2 text-red-700"> (חסום)</span>}
                  </p>
                )}

                {r.target_type === "message" && !m && <p className="text-muted">ההודעה כבר לא קיימת.</p>}
                {m && (
                  <div className="flex flex-col gap-1 rounded-xl bg-surface p-3">
                    <p className="text-xs text-muted">
                      הודעה של <bdi className="font-semibold">{nameOf(m.sender_id)}</bdi>
                      {m.sender_id && banned.has(m.sender_id) && <span className="text-red-700"> (חסום)</span>}
                      {" · "}
                      {conv?.type === "direct" ? "צ׳אט אישי" : <>בקבוצה <bdi>{(conv?.name as string) ?? "?"}</bdi></>}
                      {" · "}
                      {when(m.created_at)}
                      {m.deleted_at && (
                        <span className="text-red-700">
                          {" · "}
                          {m.deleted_role === "staff"
                            ? "הוסרה על ידי הצוות"
                            : m.deleted_role === "admin"
                              ? <>נמחקה על ידי המנהל <bdi>{nameOf(m.deleted_by)}</bdi></>
                              : "נמחקה על ידי השולח"}
                        </span>
                      )}
                    </p>
                    {m.kind === "image" && link && (
                      // eslint-disable-next-line @next/next/no-img-element -- short-lived private link
                      <img src={link} alt="התמונה שדווחה" className="max-h-64 w-auto rounded-lg object-contain" />
                    )}
                    {m.kind === "voice" && link && <audio controls src={link} className="w-full" />}
                    {m.kind === "file" && link && (
                      <a href={link} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">
                        <Icon name="file" lead />פתיחת הקובץ
                      </a>
                    )}
                    {m.body && (
                      <>
                        {hebrew.has(m.id) && <p className="font-semibold">{hebrew.get(m.id)}</p>}
                        <p dir="auto" className={hebrew.has(m.id) ? "text-sm text-muted" : ""}>
                          {hebrew.has(m.id) && "מקור: "}
                          {m.body}
                        </p>
                      </>
                    )}
                  </div>
                )}

                {r.reason && (
                  <p>
                    <span className="font-semibold">סיבה: </span>
                    {r.reason_he ?? r.reason}
                    {r.reason_he && r.reason_he !== r.reason && (
                      <span dir="auto" className="block text-sm text-muted">
                        מקור: {r.reason}
                      </span>
                    )}
                  </p>
                )}

                <ReportActions
                  reportId={r.id}
                  staffId={user.id}
                  messageId={m?.id ?? null}
                  messageRemoved={!!m?.deleted_at}
                  offenderId={offender}
                  offenderBanned={!!offender && banned.has(offender)}
                />
              </li>
            );
          })}
        </ul>
      )}

      <section className="border-t-4 border-line px-4 py-4">
        <h2 className="mb-2 text-lg font-semibold">משתמשים חסומים ({banRows?.length ?? 0})</h2>
        {(banRows ?? []).length === 0 ? (
          <p className="text-muted">אין משתמשים חסומים.</p>
        ) : (
          <ul className="divide-y divide-line">
            {(banRows ?? []).map((b) => (
              <li key={b.user_id as string} className="flex items-center gap-3 py-2">
                <bdi className="flex-1">{nameOf(b.user_id as string)}</bdi>
                <span className="text-xs text-muted">{when(b.created_at as string)}</span>
                <UnbanButton userId={b.user_id as string} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

"use client";

import { Icon } from "@/components/icon";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const button = "min-h-10 rounded-xl border-2 px-3 text-sm font-semibold disabled:opacity-50";

// Staff buttons for one report. The database rules only allow these for staff.
export function ReportActions({
  reportId,
  staffId,
  messageId,
  messageRemoved,
  offenderId,
  offenderBanned,
}: {
  reportId: string;
  staffId: string;
  messageId: string | null;
  messageRemoved: boolean;
  offenderId: string | null;
  offenderBanned: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function run(action: () => PromiseLike<{ error: { message: string } | null }>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError(false);
    const { error } = await action();
    setBusy(false);
    if (error) {
      console.error("staff action failed:", error.message);
      setError(true);
      return;
    }
    router.refresh();
  }

  const supabase = createClient();
  const close = (status: "resolved" | "dismissed") =>
    run(() =>
      supabase
        .from("reports")
        .update({ status, resolved_by: staffId, resolved_at: new Date().toISOString() })
        .eq("id", reportId),
    );

  return (
    <div className="flex flex-wrap gap-2">
      {messageId && !messageRemoved && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(
              () => supabase.rpc("delete_message", { p_message: messageId, p_for_everyone: true }),
              "להסיר את ההודעה? היא תיעלם מהצ׳אט אצל כולם.",
            )
          }
          className={`${button} border-red-300 text-red-700 dark:text-red-300`}
        >
          <Icon name="trash" lead />הסרת ההודעה
        </button>
      )}
      {offenderId &&
        (offenderBanned ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => supabase.from("bans").delete().eq("user_id", offenderId), "לבטל את החסימה?")}
            className={`${button} border-line`}
          >
            ביטול חסימת המשתמש
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(
                () => supabase.from("bans").insert({ user_id: offenderId, reason: `דיווח ${reportId}` }),
                "לחסום את המשתמש? הוא לא יוכל לשלוח הודעות או לפתוח קבוצות.",
              )
            }
            className={`${button} border-red-300 text-red-700 dark:text-red-300`}
          >
            <Icon name="ban" lead />חסימת המשתמש
          </button>
        ))}
      <button type="button" disabled={busy} onClick={() => close("resolved")} className={`${button} border-brand text-brand`}>
        <Icon name="checkCircle" lead />טופל
      </button>
      <button type="button" disabled={busy} onClick={() => close("dismissed")} className={`${button} border-line`}>
        לא נדרש טיפול
      </button>
      {error && (
        <p role="alert" className="w-full text-sm text-red-700 dark:text-red-300">
          הפעולה לא הצליחה. נסו שוב.
        </p>
      )}
    </div>
  );
}

// Unban someone from the list of banned users.
export function UnbanButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        if (!window.confirm("לבטל את החסימה?")) return;
        setBusy(true);
        const { error } = await createClient().from("bans").delete().eq("user_id", userId);
        setBusy(false);
        if (error) console.error("unban failed:", error.message);
        router.refresh();
      }}
      className={`${button} border-line`}
    >
      ביטול חסימה
    </button>
  );
}

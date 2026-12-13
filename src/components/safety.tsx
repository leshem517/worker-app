"use client";

import { Icon } from "@/components/icon";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { submitReport } from "@/lib/report-actions";
import type { Dictionary } from "@/i18n/dictionaries";

type T = Dictionary["safety"];

const menuButton = "min-h-10 rounded-xl border-2 px-3 text-sm font-semibold disabled:opacity-50";

// A window for reporting a message or a person, with an optional reason.
export function ReportDialog({
  target,
  title,
  t,
  onClose,
}: {
  target: { type: "message" | "user"; id: string };
  title: string;
  t: T;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function send() {
    setState("sending");
    const ok = await submitReport(target.type, target.id, reason).catch(() => false);
    setState(ok ? "sent" : "error");
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex w-full max-w-sm flex-col gap-3 rounded-2xl bg-background p-4 text-foreground shadow-xl">
        <h2 className="text-lg font-semibold"><Icon name="flag" lead />{title}</h2>
        {state === "sent" ? (
          <>
            <p>{t.sent}</p>
            <button type="button" onClick={onClose} className="min-h-12 rounded-2xl bg-brand font-semibold text-white">
              OK
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">{t.reportHint}</p>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
              rows={3}
              dir="auto"
              placeholder={t.reasonPlaceholder}
              className="rounded-xl border border-line bg-background p-2 outline-none focus:border-brand"
            />
            {state === "error" && (
              <p role="alert" className="text-sm text-red-700 dark:text-red-300">
                {t.error}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={send}
                disabled={state === "sending"}
                className="min-h-12 flex-1 rounded-2xl bg-red-700 font-semibold text-white disabled:opacity-50"
              >
                {state === "sending" ? "…" : t.send}
              </button>
              <button type="button" onClick={onClose} className="min-h-12 rounded-2xl border border-line px-4">
                {t.cancel}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// "Report this person" and "Block / unblock" buttons, for a menu.
export function SafetyItems({
  myId,
  userId,
  name,
  blocked,
  t,
}: {
  myId: string;
  userId: string;
  name: string;
  blocked: boolean;
  t: T;
}) {
  const router = useRouter();
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function toggleBlock() {
    if (!blocked && !window.confirm(t.blockConfirm.replace("{name}", name))) return;
    setBusy(true);
    setError(false);
    const supabase = createClient();
    const { error } = blocked
      ? await supabase.from("blocks").delete().eq("user_id", myId).eq("blocked_user_id", userId)
      : await supabase.from("blocks").insert({ blocked_user_id: userId });
    setBusy(false);
    if (error) {
      console.error("block failed:", error.message);
      setError(true);
      return;
    }
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={() => setReporting(true)} className={`${menuButton} border-line`}>
        <Icon name="flag" lead />{t.reportUser.replace("{name}", name)}
      </button>
      <button
        type="button"
        onClick={toggleBlock}
        disabled={busy}
        className={`${menuButton} border-red-300 text-red-700 dark:text-red-300`}
      >
        {(blocked ? t.unblock : t.block).replace("{name}", name)}
      </button>
      {error && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-300">
          {t.error}
        </p>
      )}
      {reporting && (
        <ReportDialog
          target={{ type: "user", id: userId }}
          title={t.reportUser.replace("{name}", name)}
          t={t}
          onClose={() => setReporting(false)}
        />
      )}
    </>
  );
}

// The "more" menu in a personal chat's header.
export function UserMenu(props: { myId: string; userId: string; name: string; blocked: boolean; t: T }) {
  return (
    <details className="relative shrink-0">
      <summary
        aria-label={props.t.options}
        className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full text-xl text-foreground/60 hover:bg-surface"
      >
        <Icon name="more" />
      </summary>
      <div className="absolute end-0 z-10 mt-1 flex w-60 flex-col gap-2 rounded-xl border border-line bg-background p-2 text-foreground shadow-lg">
        <SafetyItems {...props} />
      </div>
    </details>
  );
}

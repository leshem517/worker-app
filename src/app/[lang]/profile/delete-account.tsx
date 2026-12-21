"use client";

import { Icon } from "@/components/icon";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { clearDrafts } from "@/lib/drafts";
import type { Dictionary } from "@/i18n/dictionaries";
import { deleteAccount } from "./actions";

// "Delete my account": explains what is erased, and asks twice.
export function DeleteAccount({ lang, t }: { lang: string; t: Dictionary["account"] }) {
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    const result = await deleteAccount().catch(() => "error" as const);
    if (result !== "ok") {
      setError(result === "banned" ? t.banned : t.error);
      setBusy(false);
      return;
    }
    // Forget the sign-in on this phone, then start clean.
    await createClient().auth.signOut({ scope: "local" }).catch(() => {});
    clearDrafts();
    window.location.replace(`/${lang}/language`);
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 self-center text-sm text-red-700 dark:text-red-300">
        <Icon name="trash" lead />
        {t.delete}
      </button>
    );
  }
  return (
    <section className="flex w-full flex-col gap-3 rounded-3xl border border-red-300 p-4 text-start dark:border-red-900">
      <h2 className="font-bold"><Icon name="trash" lead />{t.delete}</h2>
      <p>{t.erased}</p>
      <p>{t.stays}</p>
      <p className="font-semibold">{t.forever}</p>
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={sure}
          onChange={(e) => setSure(e.target.checked)}
          disabled={busy}
          className="mt-1 size-5 shrink-0 accent-red-600"
        />
        <span>{t.sure}</span>
      </label>
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setSure(false);
            setError(null);
          }}
          disabled={busy}
          className="min-h-12 flex-1 rounded-xl border border-line font-semibold disabled:opacity-50"
        >
          {t.cancel}
        </button>
        <button
          type="button"
          onClick={run}
          disabled={!sure || busy}
          className="min-h-12 flex-1 rounded-xl bg-red-600 px-2 font-semibold text-white disabled:opacity-40"
        >
          {busy ? t.deleting : t.confirm}
        </button>
      </div>
    </section>
  );
}

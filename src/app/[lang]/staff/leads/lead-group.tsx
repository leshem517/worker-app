"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icon";
import { createClient } from "@/lib/supabase/client";
import { languageName, leadsCsv, localPhone, TIMES, type Lead } from "@/lib/leads-file";

const day = (iso: string) => new Date(iso).toLocaleDateString("he-IL", { timeZone: "Asia/Jerusalem" });
const button = "min-h-11 rounded-xl border-2 px-4 text-sm font-semibold disabled:opacity-50";

/** One company's list: download it for Excel, then mark it as passed on. */
export function LeadGroup({ title, provider, leads, waiting }: { title: string; provider: string; leads: Lead[]; waiting: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  function download() {
    const url = URL.createObjectURL(new Blob([leadsCsv(leads)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    const date = new Date(leads[0].sent_at ?? Date.now()).toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
    link.download = `${provider}-${date}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async function markSent() {
    if (!window.confirm(`לסמן ש-${leads.length} הפניות האלה הועברו ל-${title}? אחרי זה הן לא יופיעו ברשימה הבאה.`)) return;
    setBusy(true);
    setError(false);
    // Only the people on this screen: someone who joined since stays waiting.
    const { error } = await createClient().rpc("mark_leads_sent", { p_leads: leads.map((l) => l.id) });
    setBusy(false);
    if (error) {
      console.error("mark sent failed:", error.message);
      setError(true);
      return;
    }
    router.refresh();
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4 shadow-soft">
      <h3 className="font-bold">
        <bdi>{title}</bdi> ({leads.length}){leads[0].sent_at && <span className="font-normal text-muted"> · הועבר ב-{day(leads[0].sent_at)}</span>}
      </h3>
      {waiting && (
        <ul className="divide-y divide-line">
          {leads.map((l) => (
            <li key={l.id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
              <bdi className="font-semibold">{l.full_name}</bdi>
              <a href={`tel:${l.phone}`} dir="ltr" className="text-brand underline">{localPhone(l.phone)}</a>
              <span className="w-full text-xs text-muted">
                {languageName(l.language)} · {TIMES[l.best_time]} · {day(l.created_at)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={download} className={`${button} border-brand text-brand`}>
          <Icon name="file" lead />הורדה לאקסל
        </button>
        {waiting && (
          <button type="button" disabled={busy} onClick={markSent} className={`${button} border-line`}>
            <Icon name="checkCircle" lead />הועבר לספק
          </button>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">הפעולה לא הצליחה. נסו שוב.</p>}
    </section>
  );
}

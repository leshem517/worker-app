import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { providerName } from "@/lib/offers";
import type { Lead } from "@/lib/leads-file";
import { LeadGroup } from "./lead-group";

// For staff (in Hebrew): people who asked a company to call them, by company.
export default function LeadsPage() {
  return (
    <main dir="rtl" lang="he" className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
      <Suspense fallback={<p className="p-6 text-muted">טוען…</p>}>
        <Leads />
      </Suspense>
    </main>
  );
}

async function Leads() {
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect(`/he/login?next=/he/staff/leads`);
  const supabase = await createClient();
  const { data: isStaff } = await supabase.rpc("is_staff");
  if (isStaff !== true) notFound();

  const fields = "id, provider, full_name, phone, language, best_time, created_at, sent_at";
  const [waitingRes, sentRes] = await Promise.all([
    supabase.from("leads").select(fields).is("sent_at", null).order("created_at").limit(1000),
    supabase.from("leads").select(fields).not("sent_at", "is", null).order("sent_at", { ascending: false }).limit(1000),
  ]);
  const failed = waitingRes.error ?? sentRes.error;
  if (failed) console.error("leads failed:", failed.message);
  const waiting = Map.groupBy((waitingRes.data ?? []) as Lead[], (l) => l.provider);
  // One group for each time a list was passed on.
  const sent = Map.groupBy((sentRes.data ?? []) as Lead[], (l) => `${l.provider}|${l.sent_at}`);

  return (
    <>
      <header className="flex items-center gap-3 border-b border-line bg-background px-3 py-2">
        <Link href="/he/staff" aria-label="חזרה" className="rounded-full p-2 text-2xl leading-none hover:bg-surface">
          <Icon name="back" />
        </Link>
        <h1 className="text-lg font-semibold"><Icon name="contact" lead />רוצים להצטרף לספק</h1>
      </header>
      {failed && <p role="alert" className="m-4 text-red-700">הרשימה לא נטענה. נסו לרענן.</p>}
      <div className="flex flex-col gap-4 p-4">
        <p className="text-sm text-muted">
          פעם בשבוע: מורידים את הקובץ של כל ספק, שולחים לו, ואז לוחצים ״הועבר לספק״. פניות שהועברו נמחקות אחרי 90 יום.
        </p>
        <h2 className="text-lg font-bold">מחכים להעברה</h2>
        {waiting.size === 0 && !failed && <p className="text-muted">אין פניות חדשות.</p>}
        {[...waiting].map(([id, leads]) => (
          <LeadGroup key={id} title={providerName(id)} provider={id} leads={leads} waiting />
        ))}
        {sent.size > 0 && <h2 className="mt-4 text-lg font-bold">כבר הועברו</h2>}
        {[...sent].map(([key, leads]) => (
          <LeadGroup key={key} title={providerName(leads[0].provider)} provider={leads[0].provider} leads={leads} waiting={false} />
        ))}
      </div>
    </>
  );
}

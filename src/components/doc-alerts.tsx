import { Icon, IconTile } from "@/components/icon";
import Link from "next/link";
import { cookies } from "next/headers";
import { ALERTS_COOKIE, ClosableAlert } from "./doc-alerts-close";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { createClient } from "@/lib/supabase/server";
import { DOC_ICONS, docName, expiryStatus, soonLimit, TONE_CLASSES, type DocKind } from "@/lib/documents";

// A warning about the person's documents that expire soon (or already did).
export async function DocAlerts({ lang, t }: { lang: Locale; t: Dictionary["docs"] }) {
  const limit = soonLimit();
  const supabase = await createClient();
  const { data } = await supabase
    .from("documents")
    .select("id, kind, title, expires_on")
    .lte("expires_on", limit)
    .order("expires_on", { ascending: true })
    .limit(5);
  const docs = (data ?? []) as { id: string; kind: DocKind; title: string | null; expires_on: string }[];
  if (docs.length === 0) return null;
  const urgent = docs.some((d) => expiryStatus(d.expires_on, t)?.tone === "expired");
  // Closed by the person: stays closed until the list or a status changes.
  const hideKey = docs.map((d) => `${d.id.slice(0, 8)}:${expiryStatus(d.expires_on, t)?.tone}`).join(",");
  const closed = (await cookies()).get(ALERTS_COOKIE)?.value;
  if (closed && decodeURIComponent(closed) === hideKey) return null;

  return (
    <ClosableAlert
      hideKey={hideKey}
      closeLabel={t.close}
      className={`flex flex-col gap-2 rounded-2xl border-2 p-3 ${
        urgent ? "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/50" : "border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/50"
      }`}
    >
      <div className="pe-8">
        <h2 className="font-bold"><Icon name="bell" lead />{t.alertTitle}</h2>
        <p className="text-sm text-muted">{t.alertHint}</p>
      </div>
      <ul className="flex flex-col gap-1.5">
        {docs.map((d) => {
          const status = expiryStatus(d.expires_on, t);
          return (
            <li key={d.id}>
              <Link
                href={`/${lang}/my-info/documents/${d.id}`}
                className="flex items-center gap-3 rounded-xl bg-background px-3 py-2"
              >
                <IconTile name={DOC_ICONS[d.kind]} className="size-9 text-base" />
                <bdi className="min-w-0 flex-1 truncate font-semibold">{docName(d, t)}</bdi>
                {status && (
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${TONE_CLASSES[status.tone]}`}>
                    {status.label}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </ClosableAlert>
  );
}

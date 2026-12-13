import { Icon, IconTile } from "@/components/icon";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { BackHeader } from "@/components/back-header";
import { DocAlerts } from "@/components/doc-alerts";
import {
  DOC_COLUMNS,
  DOC_ICONS,
  docName,
  expiryStatus,
  formatDate,
  SOON_DAYS,
  TONE_CLASSES,
  type DocumentRow,
} from "@/lib/documents";

// The person's documents, soonest to expire first.
export default async function DocumentsPage({ params }: PageProps<"/[lang]/my-info/documents">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-10">
      <BackHeader lang={lang} href={`/${lang}/my-info`} backLabel={t.docs.back} title={<><Icon name="passport" lead />{t.docs.title}</>} />
      <Suspense fallback={<div className="h-64" />}>
        <DocumentList lang={lang} t={t} />
      </Suspense>
    </main>
  );
}

async function DocumentList({ lang, t }: { lang: Locale; t: Dictionary }) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login?next=/${lang}/my-info/documents`);
  const d = t.docs;

  const supabase = await createClient();
  const { data } = await supabase
    .from("documents")
    .select(DOC_COLUMNS)
    .order("expires_on", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  const docs = (data ?? []) as DocumentRow[];

  return (
    <div className="flex flex-col gap-4 px-5 pt-4">
      <p className="rounded-2xl bg-brand-soft p-3 text-sm"><Icon name="lock" lead />{d.privacy}</p>
      <DocAlerts lang={lang} t={d} />
      <p className="text-sm text-muted"><Icon name="bell" lead />{d.alertsOn.replace("{n}", String(SOON_DAYS))}</p>

      {docs.length === 0 ? (
        <p className="py-6 text-center text-muted">{d.empty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {docs.map((doc) => {
            const status = expiryStatus(doc.expires_on, d);
            return (
              <li key={doc.id}>
                <Link
                  href={`/${lang}/my-info/documents/${doc.id}`}
                  className="flex items-center gap-4 rounded-2xl bg-surface p-4 shadow-soft"
                >
                  <IconTile name={DOC_ICONS[doc.kind]} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <bdi className="truncate font-semibold">{docName(doc, d)}</bdi>
                    <span className="text-sm text-muted">
                      {doc.expires_on ? `${d.expires}: ${formatDate(doc.expires_on, lang)}` : d.noExpiry}
                    </span>
                  </span>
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
      )}

      <Link
        href={`/${lang}/my-info/documents/new`}
        className="flex min-h-12 items-center justify-center rounded-2xl bg-brand font-semibold text-white shadow-soft"
      >
        <Icon name="plus" lead />{d.add}
      </Link>
    </div>
  );
}

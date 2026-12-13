import { Icon } from "@/components/icon";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { BackHeader } from "@/components/back-header";
import {
  DOC_COLUMNS,
  DOC_ICONS,
  docName,
  expiryStatus,
  formatDate,
  TONE_CLASSES,
  type DocumentRow,
} from "@/lib/documents";
import { DocPhotos } from "../doc-photos";
import { DeleteDocument } from "../document-form";
import { ShareDocument } from "../share-document";

// One document: its photos and details.
export default async function DocumentPage({ params }: PageProps<"/[lang]/my-info/documents/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-10">
      <Suspense fallback={<div className="h-96" />}>
        <DocumentLoader params={params} />
      </Suspense>
    </main>
  );
}

async function DocumentLoader({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const t = await getDictionary(lang);
  return <DocumentView lang={lang} id={id} t={t.docs} />;
}

async function DocumentView({ lang, id, t }: { lang: Locale; id: string; t: Dictionary["docs"] }) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login`);
  const supabase = await createClient();
  const { data } = await supabase.from("documents").select(DOC_COLUMNS).eq("id", id).maybeSingle();
  if (!data) notFound();
  const doc = data as DocumentRow;
  const status = expiryStatus(doc.expires_on, t);

  return (
    <>
      <BackHeader lang={lang} href={`/${lang}/my-info/documents`} backLabel={t.back} title={<><Icon name={DOC_ICONS[doc.kind]} lead />{docName(doc, t)}</>}>
        <Link
          href={`/${lang}/my-info/documents/${doc.id}/edit`}
          className="rounded-full border-2 border-brand px-4 py-1.5 text-sm font-semibold text-brand"
        >
          <Icon name="edit" lead />{t.edit}
        </Link>
      </BackHeader>
      <div className="flex flex-col gap-5 px-5 py-4">
        {doc.files.length > 0 && <DocPhotos paths={doc.files} closeLabel={t.close} openFileLabel={t.openFile} pageLabel={t.pageOf} />}
        <dl className="flex flex-col gap-3 rounded-2xl bg-surface p-4 shadow-soft">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">{t.expires}</dt>
            <dd className="flex items-center gap-2 font-semibold">
              {doc.expires_on ? formatDate(doc.expires_on, lang) : t.noExpiry}
              {status && (
                <span className={`rounded-full px-2.5 py-1 text-xs ${TONE_CLASSES[status.tone]}`}>{status.label}</span>
              )}
            </dd>
          </div>
          {doc.number && (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">{t.number.replace(/\s*\(.*\)/, "")}</dt>
              <dd dir="ltr" className="font-mono font-semibold select-all">{doc.number}</dd>
            </div>
          )}
          {doc.notes && (
            <div className="flex flex-col gap-1">
              <dt className="text-muted">{t.notes.replace(/\s*\(.*\)/, "")}</dt>
              <dd dir="auto" className="whitespace-pre-wrap">{doc.notes}</dd>
            </div>
          )}
        </dl>
        <ShareDocument
          files={doc.files}
          fileName={docName(doc, t).replace(/[^\p{L}\p{N}]+/gu, "-")}
          text={
            (doc.expires_on
              ? t.shareText.replace("{name}", docName(doc, t)).replace("{date}", formatDate(doc.expires_on, lang))
              : docName(doc, t)) + (doc.number ? `\n${doc.number}` : "")
          }
          t={t}
        />
        <DeleteDocument lang={lang} doc={doc} t={t} />
      </div>
    </>
  );
}

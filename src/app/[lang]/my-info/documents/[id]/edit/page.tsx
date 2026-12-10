import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { BackHeader } from "@/components/back-header";
import { DOC_COLUMNS, type DocumentRow } from "@/lib/documents";
import { DocumentForm } from "../../document-form";

// Change a document.
export default async function EditDocumentPage({ params }: PageProps<"/[lang]/my-info/documents/[id]/edit">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-10">
      <Suspense fallback={<div className="h-96" />}>
        <EditLoader params={params} />
      </Suspense>
    </main>
  );
}

async function EditLoader({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const t = await getDictionary(lang);
  return <EditDocument lang={lang} id={id} t={t.docs} />;
}

async function EditDocument({ lang, id, t }: { lang: Locale; id: string; t: Dictionary["docs"] }) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login`);
  const supabase = await createClient();
  const { data } = await supabase.from("documents").select(DOC_COLUMNS).eq("id", id).maybeSingle();
  if (!data) notFound();
  return (
    <>
      <BackHeader lang={lang} href={`/${lang}/my-info/documents/${id}`} backLabel={t.back} title={t.edit} />
      <DocumentForm lang={lang} userId={user.id} t={t} initial={data as DocumentRow} />
    </>
  );
}

import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { BackHeader } from "@/components/back-header";
import { DocumentForm } from "../document-form";

// Add a document.
export default async function NewDocumentPage({ params }: PageProps<"/[lang]/my-info/documents/new">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-10">
      <BackHeader lang={lang} href={`/${lang}/my-info/documents`} backLabel={t.docs.back} title={t.docs.add} />
      <Suspense fallback={<div className="h-96" />}>
        <NewDocument lang={lang} t={t.docs} />
      </Suspense>
    </main>
  );
}

async function NewDocument({ lang, t }: { lang: Locale; t: Dictionary["docs"] }) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login?next=/${lang}/my-info/documents/new`);
  return <DocumentForm lang={lang} userId={user.id} t={t} />;
}

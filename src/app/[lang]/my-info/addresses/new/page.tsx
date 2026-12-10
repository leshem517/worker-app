import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { BackHeader } from "@/components/back-header";
import { AddressForm } from "../address-form";

// Add an address.
export default async function NewAddressPage({ params }: PageProps<"/[lang]/my-info/addresses/new">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-10">
      <BackHeader lang={lang} href={`/${lang}/my-info/addresses`} backLabel={t.addr.back} title={t.addr.add} />
      <Suspense fallback={<div className="h-96" />}>
        <NewAddress lang={lang} t={t.addr} />
      </Suspense>
    </main>
  );
}

async function NewAddress({ lang, t }: { lang: Locale; t: Dictionary["addr"] }) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login?next=/${lang}/my-info/addresses/new`);
  return <AddressForm lang={lang} t={t} />;
}

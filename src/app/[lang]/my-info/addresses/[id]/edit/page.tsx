import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { BackHeader } from "@/components/back-header";
import { ADDR_COLUMNS, type AddressRow } from "@/lib/addresses";
import { AddressForm } from "../../address-form";

// Change or delete an address.
export default async function EditAddressPage({ params }: PageProps<"/[lang]/my-info/addresses/[id]/edit">) {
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
  return <EditAddress lang={lang} id={id} t={t.addr} />;
}

async function EditAddress({ lang, id, t }: { lang: Locale; id: string; t: Dictionary["addr"] }) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login`);
  const supabase = await createClient();
  const { data } = await supabase.from("addresses").select(ADDR_COLUMNS).eq("id", id).maybeSingle();
  if (!data) notFound();
  return (
    <>
      <BackHeader lang={lang} href={`/${lang}/my-info/addresses`} backLabel={t.back} title={t.edit} />
      <AddressForm lang={lang} t={t} initial={data as AddressRow} />
    </>
  );
}

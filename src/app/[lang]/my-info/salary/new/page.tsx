import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { BackHeader } from "@/components/back-header";
import { PayslipUpload } from "../payslip-upload";

// Add a pay slip.
export default async function NewPayslipPage({ params }: PageProps<"/[lang]/my-info/salary/new">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-10">
      <BackHeader lang={lang} href={`/${lang}/my-info/salary`} backLabel={t.pay.back} title={t.pay.add} />
      <Suspense fallback={<div className="h-96" />}>
        <NewPayslip lang={lang} t={t.pay} />
      </Suspense>
    </main>
  );
}

async function NewPayslip({ lang, t }: { lang: Locale; t: Dictionary["pay"] }) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login?next=/${lang}/my-info/salary/new`);
  return <PayslipUpload lang={lang} userId={user.id} t={t} />;
}

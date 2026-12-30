import { Icon, IconTile } from "@/components/icon";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { BackHeader } from "@/components/back-header";
import { canCompare } from "./access";

// Price comparison. Salary accounts are ready; phone plans and credit cards
// are coming.
export default async function ComparePage({ params }: PageProps<"/[lang]/my-info/compare">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.compare;
  const banks = { icon: "bank" as const, title: t.banks, hint: t.banksHint, soon: t.soon };
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-4">
      <BackHeader lang={lang} href={`/${lang}/my-info`} backLabel={t.back} title={<><Icon name="compare" lead />{t.title}</>} />
      <div className="flex flex-col gap-4 px-5 pt-4">
        <Suspense fallback={<Row {...banks} />}>
          <Banks {...banks} href={`/${lang}/my-info/compare/money`} />
        </Suspense>
        <Row icon="smartphone" title={t.phone} hint={t.phoneHint} soon={t.soon} />
        <Row icon="card" title={t.cards} hint={t.cardsHint} soon={t.soon} />
      </div>
    </main>
  );
}

type RowProps = { icon: "bank" | "smartphone" | "card"; title: string; hint: string; soon: string; href?: string };

async function Banks({ href, ...row }: RowProps) {
  return <Row {...row} href={(await canCompare()) ? href : undefined} />;
}

function Row({ icon, title, hint, soon, href }: RowProps) {
  const box = "flex items-center gap-4 rounded-2xl bg-surface p-4 shadow-soft";
  const body = (
    <>
      <IconTile name={icon} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted">{hint}</span>
      </span>
    </>
  );
  if (href) {
    return (
      <Link href={href} className={box}>
        {body}
        <Icon name="next" className="text-muted" />
      </Link>
    );
  }
  return (
    <div className={`${box} opacity-80`}>
      {body}
      <span className="shrink-0 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand">{soon}</span>
    </div>
  );
}

import { Icon, IconTile } from "@/components/icon";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { BackHeader } from "@/components/back-header";
import { KAV_LAOVED, money, monthName, overview, PAYSLIP_COLUMNS, type PayslipRow } from "@/lib/payslips";
import { Overview } from "./insights";

// The person's pay slips, newest first.
export default async function SalaryPage({ params }: PageProps<"/[lang]/my-info/salary">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-4">
      <BackHeader lang={lang} href={`/${lang}/my-info`} backLabel={t.pay.back} title={<><Icon name="money" lead />{t.pay.title}</>} />
      <Suspense fallback={<div className="h-64" />}>
        <PayslipList lang={lang} t={t.pay} />
      </Suspense>
    </main>
  );
}

async function PayslipList({ lang, t }: { lang: Locale; t: Dictionary["pay"] }) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login?next=/${lang}/my-info/salary`);
  const supabase = await createClient();
  const { data } = await supabase
    .from("payslips")
    .select(PAYSLIP_COLUMNS)
    .order("period", { ascending: false, nullsFirst: true })
    .order("created_at", { ascending: false });
  const slips = (data ?? []) as PayslipRow[];

  return (
    <div className="flex flex-col gap-4 px-5 pt-4">
      <p className="text-muted">{t.intro}</p>
      <p className="rounded-2xl bg-brand-soft p-3 text-sm"><Icon name="lock" lead />{t.privacy}</p>
      <Overview data={overview(slips)} lang={lang} t={t} />
      {slips.length === 0 ? (
        <p className="py-4 text-center text-muted">{t.empty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {slips.map((s) => {
            const warnings = s.analysis?.checks.filter((c) => c.level === "warning").length ?? 0;
            const badge = !s.analysis
              ? { text: t.pending, cls: "bg-surface text-muted" }
              : warnings
                ? { text: t.warnings.replace("{n}", String(warnings)), cls: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200" }
                : { text: t.allGood, cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" };
            return (
              <li key={s.id}>
                <Link
                  href={`/${lang}/my-info/salary/${s.id}`}
                  className="flex items-center gap-4 rounded-2xl bg-surface p-4 shadow-soft"
                >
                  <IconTile name="money" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{s.period ? monthName(s.period, lang) : t.noMonth}</span>
                    {s.net_pay != null && (
                      <span className="text-sm text-muted">
                        {t.net}: <bdi>{money(Number(s.net_pay), s.analysis?.currency || "₪")}</bdi>
                      </span>
                    )}
                  </span>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${badge.cls}`}>{badge.text}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Link
        href={`/${lang}/my-info/salary/new`}
        className="flex min-h-12 items-center justify-center rounded-2xl bg-brand font-semibold text-white shadow-soft"
      >
        <Icon name="camera" lead />{t.add}
      </Link>
      <p className="text-xs text-muted">
        <Icon name="info" lead />{t.disclaimer}{" "}
        <a href={KAV_LAOVED} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">
          {t.kavLaoved}
        </a>
      </p>
    </div>
  );
}

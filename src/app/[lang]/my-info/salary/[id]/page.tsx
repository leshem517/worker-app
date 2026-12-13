import { Icon } from "@/components/icon";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { BackHeader } from "@/components/back-header";
import { change, KAV_LAOVED, money, monthName, PAYSLIP_COLUMNS, perHour, readSlips, type PayslipRow } from "@/lib/payslips";
import { Stat } from "../insights";
import { DocPhotos } from "../../documents/doc-photos";
import { DeletePayslip, ExplainNow } from "../payslip-tools";

// Reading a pay slip can take a while.
export const maxDuration = 120;

// One pay slip, explained in the person's language.
export default async function PayslipPage({ params }: PageProps<"/[lang]/my-info/salary/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-10">
      <Suspense fallback={<div className="h-96" />}>
        <Loader params={params} />
      </Suspense>
    </main>
  );
}

async function Loader({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const t = await getDictionary(lang);
  return <PayslipView lang={lang} id={id} t={t} />;
}

const TYPE_STYLE = {
  pay: "text-emerald-700 dark:text-emerald-300",
  deduction: "text-red-700 dark:text-red-300",
  employer: "text-brand",
  info: "text-muted",
} as const;

const CHECK_ICON = { ok: "checkCircle", warning: "warning", info: "info" } as const;

async function PayslipView({ lang, id, t: all }: { lang: Locale; id: string; t: Dictionary }) {
  const t = all.pay;
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login`);
  const supabase = await createClient();
  const { data } = await supabase.from("payslips").select(PAYSLIP_COLUMNS).eq("id", id).maybeSingle();
  if (!data) notFound();
  const slip = data as PayslipRow;
  const a = slip.analysis;
  const title = slip.period ? monthName(slip.period, lang) : t.noMonth;
  const cur = a?.currency || "₪";
  // The slip for the month before, to compare with.
  const { data: others } = await supabase.from("payslips").select(PAYSLIP_COLUMNS).neq("id", slip.id);
  const prev = slip.period
    ? readSlips((others ?? []) as PayslipRow[])
        .filter((s) => s.period < slip.period!)
        .at(-1)
    : undefined;
  const deductions = a?.lines.filter((l) => l.type === "deduction").reduce((sum, l) => sum + l.amount, 0) ?? 0;

  return (
    <>
      <BackHeader lang={lang} href={`/${lang}/my-info/salary`} backLabel={t.back} title={<><Icon name="money" lead />{title}</>} />
      <div className="flex flex-col gap-5 px-5 py-4">
        <DocPhotos paths={slip.files} closeLabel={all.docs.close} openFileLabel={all.docs.openFile} pageLabel={all.docs.pageOf} />
        {!a ? (
          <ExplainNow id={slip.id} lang={lang} auto t={t} />
        ) : (
          <>
            {slip.analysis_lang !== lang && <ExplainNow id={slip.id} lang={lang} auto={false} t={t} />}
            {!a.is_payslip ? (
              <p className="rounded-2xl bg-amber-100 p-4 text-amber-900 dark:bg-amber-950 dark:text-amber-200">{t.notPayslip}</p>
            ) : (
              <>
                {a.employer && <p className="text-muted"><bdi>{a.employer}</bdi></p>}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <Stat label={t.gross} value={money(a.gross, cur)} note={prev ? change(a.gross, prev.analysis.gross) : ""} />
                  <Stat label={t.deductions} value={money(deductions, cur)} tone="text-red-700 dark:text-red-300" />
                  <Stat label={t.net} value={money(a.net, cur)} tone="text-brand" strong note={prev ? change(a.net, prev.analysis.net) : ""} />
                </div>
                {(a.hours > 0 || perHour(a) > 0) && (
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <Stat
                      label={t.hours}
                      value={a.hours > 0 ? a.hours.toLocaleString("en-US") : "—"}
                      note={prev ? change(a.hours, prev.analysis.hours) : ""}
                    />
                    <Stat
                      label={t.hourly}
                      value={perHour(a) > 0 ? money(Math.round(perHour(a) * 100) / 100, cur) : "—"}
                      note={prev ? change(perHour(a), perHour(prev.analysis)) : ""}
                    />
                  </div>
                )}
                {prev && (
                  <p className="text-center text-xs text-muted">{t.vsPrev.replace("{month}", monthName(prev.period, lang))}</p>
                )}

                <section className="flex flex-col gap-2 rounded-2xl bg-brand-soft p-4">
                  <h2 className="font-bold"><Icon name="chat" lead />{t.summary}</h2>
                  <p dir="auto">{a.summary}</p>
                </section>

                {a.changes?.length > 0 && (
                  <section className="flex flex-col gap-2">
                    <h2 className="text-lg font-bold"><Icon name="refresh" lead />{t.changes}</h2>
                    <ul className="flex flex-col gap-2">
                      {a.changes.map((c, i) => (
                        <li key={i} className="rounded-xl bg-surface p-3 text-sm" dir="auto">
                          {c}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {a.contributions?.length > 0 && (
                  <section className="flex flex-col gap-2">
                    <h2 className="text-lg font-bold"><Icon name="bank" lead />{t.funds}</h2>
                    <table className="w-full text-sm">
                      <thead className="text-xs text-muted">
                        <tr>
                          <th className="py-1 text-start font-medium">{t.thisMonth}</th>
                          <th className="py-1 text-end font-medium">{t.employee}</th>
                          <th className="py-1 text-end font-medium">{t.employer}</th>
                          <th className="py-1 text-end font-medium">{t.toDate}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {a.contributions.map((c, i) => (
                          <tr key={i} className="border-t border-line">
                            <td className="py-2 font-medium">{t[`f_${c.fund}`]}</td>
                            <td className="py-2 text-end"><bdi>{c.employee ? money(c.employee, cur) : "—"}</bdi></td>
                            <td className="py-2 text-end"><bdi>{c.employer ? money(c.employer, cur) : "—"}</bdi></td>
                            <td className="py-2 text-end font-semibold"><bdi>{c.to_date ? money(c.to_date, cur) : "—"}</bdi></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                )}

                {a.checks.length > 0 && (
                  <section className="flex flex-col gap-2">
                    <h2 className="text-lg font-bold"><Icon name="search" lead />{t.checks}</h2>
                    <ul className="flex flex-col gap-2">
                      {a.checks.map((c, i) => (
                        <li
                          key={i}
                          className={`flex gap-2 rounded-xl p-3 text-sm ${
                            c.level === "warning"
                              ? "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100"
                              : "bg-surface"
                          }`}
                        >
                          <Icon name={CHECK_ICON[c.level]} className="mt-0.5" />
                          <span dir="auto">{c.text}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <section className="flex flex-col gap-2">
                  <h2 className="text-lg font-bold"><Icon name="list" lead />{t.lines}</h2>
                  <ul className="flex flex-col gap-2">
                    {a.lines.map((l, i) => (
                      <li key={i} className="flex flex-col gap-1 rounded-xl bg-surface p-3">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="font-semibold" dir="auto">{l.name}</span>
                          <bdi className={`shrink-0 font-semibold ${TYPE_STYLE[l.type]}`}>
                            {l.type === "info"
                              ? l.amount.toLocaleString("en-US")
                              : `${l.type === "deduction" ? "−" : ""}${money(l.amount, cur)}`}
                          </bdi>
                        </div>
                        <span className="text-xs text-muted">
                          <bdi dir="rtl">{l.original}</bdi> · {t[`t_${l.type}`]}
                        </span>
                        <span className="text-sm" dir="auto">{l.explain}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                {a.questions.length > 0 && (
                  <section className="flex flex-col gap-2 rounded-2xl border border-line p-4">
                    <h2 className="font-bold"><Icon name="question" lead />{t.questions}</h2>
                    <ul className="flex list-disc flex-col gap-1 ps-5">
                      {a.questions.map((q, i) => (
                        <li key={i} dir="auto">{q}</li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
          </>
        )}

        <p className="text-xs text-muted">
          <Icon name="info" lead />{t.disclaimer}{" "}
          <a href={KAV_LAOVED} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">
            {t.kavLaoved}
          </a>
        </p>
        <DeletePayslip id={slip.id} files={slip.files} lang={lang} t={t} />
      </div>
    </>
  );
}


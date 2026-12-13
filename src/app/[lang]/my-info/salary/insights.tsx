import { Icon } from "@/components/icon";
import type { Dictionary } from "@/i18n/dictionaries";
import { change, money, monthName, overview } from "@/lib/payslips";

export function Stat({
  label,
  value,
  note,
  tone,
  strong,
}: {
  label: string;
  value: string;
  note?: string;
  tone?: string;
  strong?: boolean;
}) {
  return (
    <div className={`flex flex-col gap-0.5 rounded-2xl p-3 ${strong ? "bg-brand-soft" : "bg-surface"}`}>
      <span className="text-xs text-muted">{label}</span>
      <bdi className={`font-bold ${tone ?? ""}`}>{value}</bdi>
      {note && <bdi className={`text-xs font-semibold ${note.startsWith("−") ? "text-red-700 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}`}>{note}</bdi>}
    </div>
  );
}

const round = (n: number) => Math.round(n).toLocaleString("en-US");

// Averages over all the person's pay slips, the latest month against the one
// before, and the money set aside for them in each fund.
export function Overview({ data, lang, t }: { data: ReturnType<typeof overview>; lang: string; t: Dictionary["pay"] }) {
  if (data.count === 0) return null;
  const { last, before } = data;
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line p-4">
      <div>
        <h2 className="text-lg font-bold"><Icon name="chart" lead />{t.overview}</h2>
        <p className="text-xs text-muted">{t.overviewHint.replace("{n}", String(data.count))}</p>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat label={t.avgHours} value={data.avgHours ? round(data.avgHours) : "—"} />
        <Stat label={t.avgHourly} value={data.avgHourly ? money(Math.round(data.avgHourly * 100) / 100) : "—"} />
        <Stat label={t.avgNet} value={money(Math.round(data.avgNet))} strong />
      </div>
      {last && before && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">
            {monthName(last.period, lang)} · {t.vsPrev.replace("{month}", monthName(before.period, lang))}
          </h3>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat
              label={t.hours}
              value={last.analysis.hours ? round(last.analysis.hours) : "—"}
              note={change(last.analysis.hours, before.analysis.hours)}
            />
            <Stat label={t.gross} value={money(last.analysis.gross)} note={change(last.analysis.gross, before.analysis.gross)} />
            <Stat label={t.net} value={money(last.analysis.net)} note={change(last.analysis.net, before.analysis.net)} strong />
          </div>
        </div>
      )}
      <Funds data={data} t={t} />
    </section>
  );
}

function Funds({ data, t }: { data: ReturnType<typeof overview>; t: Dictionary["pay"] }) {
  if (data.funds.length === 0) return null;
  const hasToDate = data.funds.some((f) => f.toDate > 0);
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold"><Icon name="bank" lead />{t.funds}</h3>
      <p className="text-xs text-muted">{t.fundsHint}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-1 text-start font-medium"></th>
              <th className="py-1 text-end font-medium">{t.employee}</th>
              <th className="py-1 text-end font-medium">{t.employer}</th>
              {hasToDate && <th className="py-1 text-end font-medium">{t.toDate}</th>}
            </tr>
          </thead>
          <tbody>
            {data.funds.map((f) => (
              <tr key={f.fund} className="border-t border-line">
                <td className="py-2 font-medium">{t[`f_${f.fund}`]}</td>
                <td className="py-2 text-end"><bdi>{money(Math.round(f.employee))}</bdi></td>
                <td className="py-2 text-end"><bdi>{f.employer ? money(Math.round(f.employer)) : "—"}</bdi></td>
                {hasToDate && <td className="py-2 text-end font-semibold"><bdi>{f.toDate ? money(Math.round(f.toDate)) : "—"}</bdi></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

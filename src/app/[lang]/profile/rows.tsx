import { Icon, IconTile, type IconName } from "@/components/icon";

export const ROW = "flex min-h-16 w-full items-center gap-3 px-4 py-3";

/** A titled group of settings on one soft card. */
export function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-2 text-sm font-semibold text-muted">{title}</h2>
      <div className="flex flex-col divide-y divide-line overflow-hidden rounded-3xl bg-surface shadow-soft">{children}</div>
    </section>
  );
}

/** What a settings row looks like inside, whatever it does when tapped. */
export function RowBody({ icon, title, hint }: { icon: IconName; title: string; hint?: React.ReactNode }) {
  return (
    <>
      <IconTile name={icon} className="size-10 text-lg" />
      <span className="flex min-w-0 flex-1 flex-col text-start">
        <span className="font-medium">{title}</span>
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </span>
    </>
  );
}

/** A row that opens what's inside it. */
export function Fold({ icon, title, children }: { icon: IconName; title: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className={`${ROW} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        <RowBody icon={icon} title={title} />
        <Icon name="down" className="text-muted/60 transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-4 pt-1 pb-5">{children}</div>
    </details>
  );
}

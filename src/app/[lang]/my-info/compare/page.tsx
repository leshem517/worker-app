import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { BackHeader } from "@/components/back-header";

// Price comparison (phone plans, credit cards, banks): coming soon.
export default async function ComparePage({ params }: PageProps<"/[lang]/my-info/compare">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).compare;
  const items = [
    { icon: "📱", title: t.phone, hint: t.phoneHint },
    { icon: "💳", title: t.cards, hint: t.cardsHint },
    { icon: "🏦", title: t.banks, hint: t.banksHint },
  ];
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-4">
      <BackHeader lang={lang} href={`/${lang}/my-info`} backLabel={t.back} title={`💸 ${t.title}`} />
      <div className="flex flex-col gap-4 px-5 pt-4">
        <p className="rounded-2xl bg-brand-soft p-4">{t.intro}</p>
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li key={item.title} className="flex items-center gap-4 rounded-2xl bg-surface p-4 opacity-80 shadow-soft">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-2xl">
                {item.icon}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{item.title}</span>
                <span className="text-sm text-muted">{item.hint}</span>
              </span>
              <span className="shrink-0 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand">{t.soon}</span>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}

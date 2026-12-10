import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { BottomNav } from "@/components/bottom-nav";

// "My info": the personal-information part of the app (rounds 2 and 3).
// For now it shows what's coming, so people know the app will grow here.
export default async function MyInfoPage({ params }: PageProps<"/[lang]/my-info">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  const m = t.myInfo;
  const items = [
    { icon: "🛂", title: m.documents, hint: m.documentsHint },
    { icon: "🏠", title: m.addresses, hint: m.addressesHint },
    { icon: "💰", title: m.salary, hint: m.salaryHint },
    { icon: "🚌", title: m.ravKav, hint: m.ravKavHint },
    { icon: "🔔", title: m.alerts, hint: m.alertsHint },
  ];

  return (
    <>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-5 pt-6 pb-28">
        <div className="rounded-3xl bg-brand p-5 text-white shadow-soft">
          <h1 className="text-2xl font-bold">📁 {m.title}</h1>
          <p className="mt-1 text-white/90">{m.intro}</p>
        </div>
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li key={item.title} className="flex items-center gap-4 rounded-2xl bg-surface p-4 shadow-soft">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-2xl">
                {item.icon}
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{item.title}</span>
                <span className="text-sm text-muted">{item.hint}</span>
              </div>
              <span className="shrink-0 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand">
                {m.soon}
              </span>
            </li>
          ))}
        </ul>
      </main>
      <BottomNav lang={lang} labels={t.nav} />
    </>
  );
}

import { Icon, IconTile } from "@/components/icon";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { BackHeader } from "@/components/back-header";

const LINKS = [
  { key: "lSite", icon: "languages" as const, href: "https://ravkavonline.co.il/en/" },
  { key: "lFaq", icon: "help" as const, href: "https://ravkavonline.co.il/en/faq" },
  { key: "lAndroid", icon: "smartphone" as const, href: "https://play.google.com/store/search?q=Rav-Kav%20Online&c=apps" },
  { key: "lIphone", icon: "smartphone" as const, href: "https://apps.apple.com/app/id1468252492" },
  { key: "lMoovit", icon: "map" as const, href: "https://moovitapp.com/" },
] as const;

// A short guide to the public-transport card, with official links.
export default async function RavKavPage({ params }: PageProps<"/[lang]/my-info/rav-kav">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).rav;
  const steps = [
    { icon: "card" as const, title: t.s1t, body: t.s1b },
    { icon: "smartphone" as const, title: t.s2t, body: t.s2b },
    { icon: "bus" as const, title: t.s3t, body: t.s3b },
    { icon: "idea" as const, title: t.s4t, body: t.s4b },
  ];
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-4">
      <BackHeader lang={lang} href={`/${lang}/my-info`} backLabel={t.back} title={<><Icon name="bus" lead />{t.title}</>} />
      <div className="flex flex-col gap-4 px-5 pt-4">
        <p className="rounded-2xl bg-brand-soft p-4">{t.intro}</p>
        {steps.map((s) => (
          <section key={s.title} className="flex gap-3 rounded-2xl bg-surface p-4 shadow-soft">
            <IconTile name={s.icon} />
            <div className="flex flex-col gap-1">
              <h2 className="font-bold">{s.title}</h2>
              <p className="text-sm leading-relaxed">{s.body}</p>
            </div>
          </section>
        ))}
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-bold"><Icon name="link" lead />{t.links}</h2>
          {LINKS.map((l) => (
            <a
              key={l.key}
              href={l.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-12 items-center gap-3 rounded-xl border border-line px-3 font-semibold text-brand"
            >
              <IconTile name={l.icon} className="size-9 text-base" />
              <span className="flex-1">{t[l.key]}</span>
              <span className="text-muted"><Icon name="external" /></span>
            </a>
          ))}
        </section>
        <p className="text-xs text-muted"><Icon name="info" lead />{t.note}</p>
      </div>
    </main>
  );
}

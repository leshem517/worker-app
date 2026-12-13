import { Icon, IconTile } from "@/components/icon";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { BackHeader } from "@/components/back-header";

// Searches run in the map apps, around the phone's own location. There is no
// complete, reusable national list of shelters, and a partial one would mislead.
// The search words stay in Hebrew: that is how places are listed in Israel.
const maps = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
const waze = (q: string) => `https://waze.com/ul?q=${encodeURIComponent(q)}`;

const OFFICIAL = [
  { key: "call", icon: "phone" as const, href: "tel:104" },
  { key: "android", icon: "smartphone" as const, href: "https://play.google.com/store/apps/details?id=com.alert.meserhadash" },
  { key: "iphone", icon: "smartphone" as const, href: "https://apps.apple.com/il/app/id1542010719" },
] as const;

export default async function NearbyPage({ params }: PageProps<"/[lang]/my-info/nearby">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).nearby;
  const places = [
    {
      icon: "shield" as const,
      title: t.shelter,
      hint: t.shelterHint,
      links: [
        { label: t.maps, href: maps("מקלט ציבורי") },
        { label: t.waze, href: waze("מקלט ציבורי") },
      ],
    },
    {
      icon: "pill" as const,
      title: t.pharmacy,
      hint: t.pharmacyHint,
      links: [
        { label: t.openNow, href: maps("בית מרקחת פתוח עכשיו") },
        { label: t.maps, href: maps("בית מרקחת") },
        { label: t.waze, href: waze("בית מרקחת") },
      ],
    },
  ];
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-4">
      <BackHeader lang={lang} href={`/${lang}/my-info`} backLabel={t.back} title={<><Icon name="pin" lead />{t.title}</>} />
      <div className="flex flex-col gap-4 px-5 pt-4">
        <p className="rounded-2xl bg-red-50 p-4 font-semibold text-red-800 dark:bg-red-950 dark:text-red-200"><Icon name="siren" lead />{t.alarm}</p>
        {places.map((p, i) => (
          <section key={p.title} className="flex flex-col gap-3 rounded-2xl bg-surface p-4 shadow-soft">
            <div className="flex gap-3">
              <IconTile name={p.icon} />
              <div className="flex min-w-0 flex-col">
                <h2 className="text-lg font-bold">{p.title}</h2>
                <p className="text-sm text-muted">{p.hint}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {p.links.map((l, j) => (
                <a
                  key={l.label}
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex min-h-12 flex-1 items-center justify-center rounded-xl px-3 text-center font-semibold ${
                    j === 0 ? "bg-brand text-white" : "border border-line bg-background text-brand"
                  }`}
                >
                  {l.label}
                </a>
              ))}
            </div>
            {i === 0 && (
              <>
                <p className="text-sm leading-relaxed"><Icon name="warning" lead />{t.warning}</p>
                <Link href={`/${lang}/my-info/addresses/new`} className="font-semibold text-brand underline">
                  <Icon name="home" lead />{t.save}
                </Link>
              </>
            )}
          </section>
        ))}
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-bold">{t.official}</h2>
          {OFFICIAL.map((l) => (
            <a
              key={l.key}
              href={l.href}
              {...(l.key === "call" ? {} : { target: "_blank", rel: "noopener noreferrer" })}
              className="flex min-h-12 items-center gap-3 rounded-xl border border-line px-3 font-semibold text-brand"
            >
              <IconTile name={l.icon} className="size-9 text-base" />
              <span className="flex-1">{t[l.key]}</span>
            </a>
          ))}
        </section>
      </div>
    </main>
  );
}

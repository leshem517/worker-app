import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { daysLeft, SOON_DAYS, TONE_CLASSES } from "@/lib/documents";
import { DocAlerts } from "@/components/doc-alerts";
import { ExchangeRates } from "@/components/exchange-rates";

// "My info": the personal-information part of the app.
export default async function MyInfoPage({ params }: PageProps<"/[lang]/my-info">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  const m = t.myInfo;

  return (
    <>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-5 pt-6 pb-4">
        <div className="rounded-3xl bg-brand p-5 text-white shadow-soft">
          <h1 className="text-2xl font-bold">📁 {m.title}</h1>
          <p className="mt-1 text-white/90">{m.intro}</p>
        </div>
        <Suspense fallback={null}>
          <MyAlerts lang={lang} t={t} />
        </Suspense>
        <ul className="flex flex-col gap-3">
          <li>
            <Suspense fallback={<Card icon="🛂" title={m.documents} hint={m.documentsHint} href={`/${lang}/my-info/documents`} />}>
              <DocumentsCard lang={lang} t={t} />
            </Suspense>
          </li>
          <li>
            <Card icon="🏠" title={m.addresses} hint={m.addressesHint} href={`/${lang}/my-info/addresses`} />
          </li>
          <li>
            <Card icon="📍" title={m.nearby} hint={m.nearbyHint} href={`/${lang}/my-info/nearby`} />
          </li>
          <li>
            <Card icon="💰" title={m.salary} hint={m.salaryHint} href={`/${lang}/my-info/salary`} />
          </li>
          <li>
            <Card icon="🚌" title={m.ravKav} hint={m.ravKavHint} href={`/${lang}/my-info/rav-kav`} />
          </li>
          <li>
            <Card
              icon="💸"
              title={m.compare}
              hint={m.compareHint}
              href={`/${lang}/my-info/compare`}
              badge={{ text: m.soon, tone: "brand" }}
            />
          </li>
        </ul>
        <Suspense fallback={null}>
          <ExchangeRates lang={lang} t={m} />
        </Suspense>
      </main>
    </>
  );
}

// Warnings about documents (only for a signed-in person).
async function MyAlerts({ lang, t }: { lang: Locale; t: Dictionary }) {
  const { user } = await getCurrentUserAndProfile();
  return user ? <DocAlerts lang={lang} t={t.docs} /> : null;
}

// The documents card: how many there are, and a warning if one is expiring.
async function DocumentsCard({ lang, t }: { lang: Locale; t: Dictionary }) {
  const m = t.myInfo;
  const href = `/${lang}/my-info/documents`;
  const { user } = await getCurrentUserAndProfile();
  if (!user) return <Card icon="🛂" title={m.documents} hint={m.documentsHint} href={href} />;

  const supabase = await createClient();
  const { data } = await supabase.from("documents").select("expires_on");
  const docs = data ?? [];
  const days = docs
    .filter((d) => d.expires_on)
    .map((d) => daysLeft(d.expires_on as string))
    .sort((a, b) => a - b);
  const worst = days[0];
  const badge =
    worst !== undefined && worst <= 0
      ? { text: t.docs.expired, tone: "expired" as const }
      : worst !== undefined && worst <= SOON_DAYS
        ? { text: t.docs.expiresIn.replace("{n}", String(worst)), tone: "soon" as const }
        : docs.length
          ? { text: t.docs.count.replace("{n}", String(docs.length)), tone: "brand" as const }
          : undefined;
  return (
    <Card
      icon="🛂"
      title={m.documents}
      hint={`${m.documentsHint} · 🔔 ${m.alerts}`}
      href={href}
      badge={badge}
    />
  );
}

function Card({
  icon,
  title,
  hint,
  href,
  badge,
}: {
  icon: string;
  title: string;
  hint: string;
  href?: string;
  badge?: { text: string; tone: "brand" | "soon" | "expired" };
}) {
  const body = (
    <>
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-2xl">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted">{hint}</span>
      </span>
      {badge && (
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
            badge.tone === "brand" ? "bg-brand-soft text-brand" : TONE_CLASSES[badge.tone]
          }`}
        >
          {badge.text}
        </span>
      )}
      {href && <span className="inline-block text-xl text-muted rtl:rotate-180">›</span>}
    </>
  );
  const cls = "flex items-center gap-4 rounded-2xl bg-surface p-4 shadow-soft";
  return href ? (
    <Link href={href} className={`${cls} ring-2 ring-brand/30`}>
      {body}
    </Link>
  ) : (
    <div className={`${cls} opacity-70`}>{body}</div>
  );
}

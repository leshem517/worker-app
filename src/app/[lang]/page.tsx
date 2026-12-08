import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, localeNames, locales } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";

// Temporary home screen for round 1, task 1. The real language picker
// and sign-in screens come in task 2.
export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-12 text-center">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-brand">{t.app.name}</p>
        <h1 className="text-3xl font-bold">{t.home.welcome}</h1>
        <p className="text-lg text-muted">{t.app.tagline}</p>
      </div>

      <p className="rounded-xl bg-surface px-4 py-3 text-muted">
        {t.home.comingSoon}
      </p>

      <nav aria-label={t.home.changeLanguage} className="flex flex-col gap-3">
        <p className="text-sm text-muted">{t.home.changeLanguage}</p>
        <ul className="flex flex-wrap justify-center gap-2">
          {locales.map((code) => (
            <li key={code}>
              <Link
                href={`/${code}`}
                lang={code}
                aria-current={code === lang ? "page" : undefined}
                className="block rounded-full border border-line px-4 py-2 aria-[current=page]:border-brand aria-[current=page]:bg-brand aria-[current=page]:text-white"
              >
                {localeNames[code]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}

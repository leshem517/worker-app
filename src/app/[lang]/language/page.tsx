import Link from "next/link";
import { notFound } from "next/navigation";
import { getDirection, isLocale, localeNames, locales } from "@/i18n/config";
import { LogoMark } from "@/components/logo";
import { getDictionary } from "@/i18n/dictionaries";

// First screen: pick a language. Each button shows the language in its own
// script, so people can find theirs even if they can't read the others.
export default async function LanguagePage({
  params,
}: PageProps<"/[lang]/language">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();

  // Show the title in every language, so everyone understands the screen.
  const titles = await Promise.all(
    locales.map(async (code) => ({
      code,
      title: (await getDictionary(code)).language.title,
    })),
  );
  const t = await getDictionary(lang);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-4 py-10">
      <div className="flex flex-col gap-1 text-center">
        <span className="mx-auto mb-2"><LogoMark size={72} /></span>
        <p className="text-sm font-semibold text-brand">{t.app.name}</p>
        {titles.map(({ code, title }) => (
          <p
            key={code}
            lang={code}
            dir={getDirection(code)}
            className={code === lang ? "text-2xl font-bold" : "text-muted"}
          >
            {title}
          </p>
        ))}
      </div>

      <ul className="flex flex-col gap-3">
        {locales.map((code) => (
          <li key={code}>
            <Link
              href={`/${code}`}
              lang={code}
              dir={getDirection(code)}
              aria-current={code === lang ? "true" : undefined}
              className="block rounded-2xl border-2 border-line px-5 py-4 text-center text-xl font-semibold transition-colors hover:border-brand aria-[current=true]:border-brand"
            >
              {localeNames[code]}
            </Link>
          </li>
        ))}
      </ul>

      <p className="text-center text-sm text-muted">{t.language.subtitle}</p>
    </main>
  );
}

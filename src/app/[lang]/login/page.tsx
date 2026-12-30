import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { LogoMark } from "@/components/logo";
import { CHATS_OPEN } from "@/lib/features";
import { LoginForm } from "./login-form";

export default async function LoginPage({ params }: PageProps<"/[lang]/login">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-4 py-10">
      <div className="flex flex-col gap-1 text-center">
        <span className="mx-auto mb-2"><LogoMark size={72} /></span>
        <p className="text-sm font-semibold text-brand">{t.app.name}</p>
        <h1 className="text-3xl font-bold">{t.login.title}</h1>
        <p className="text-muted">{CHATS_OPEN ? t.app.tagline : t.myInfo.intro}</p>
      </div>

      <Suspense>
        <LoginForm lang={lang} t={t.login} />
      </Suspense>

      <Link href={`/${lang}/language`} className="text-center text-sm text-muted underline">
        {t.login.changeLanguage}
      </Link>
    </main>
  );
}

"use client";

import { Icon } from "@/components/icon";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Dictionary } from "@/i18n/dictionaries";

type Props = {
  lang: string;
  t: Dictionary["consent"];
  legal: { version: string; terms: string; privacy: string };
};

export function ConsentForm({ lang, t, legal }: Props) {
  const path = usePathname();
  const router = useRouter();
  const [adult, setAdult] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [done, setDone] = useState(false);

  // The texts themselves, and choosing a language, stay reachable.
  const open = [legal.terms, legal.privacy, "language"].some((p) => path === `/${lang}/${p}`);
  if (done || open) return null;

  async function accept() {
    setBusy(true);
    setError(false);
    const { error } = await createClient()
      .from("consents")
      .insert({ version: legal.version, language: lang, is_adult: true });
    setBusy(false);
    // 23505 = already accepted, for example in another window.
    if (error && error.code !== "23505") {
      console.error("consent failed:", error.message);
      setError(true);
      return;
    }
    setDone(true);
    router.refresh();
  }

  const check = "mt-1 size-5 shrink-0 accent-violet-700";
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-title"
      className="fixed inset-0 z-[100] overflow-y-auto bg-background"
    >
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center gap-5 px-5 py-8">
        <h1 id="consent-title" className="text-2xl font-bold">
          <Icon name="hello" lead />{t.title}
        </h1>
        <p>{t.intro}</p>
        <div className="flex flex-col gap-2">
          <a href={`/${lang}/${legal.terms}`} className="flex min-h-12 items-center gap-3 rounded-xl border border-line px-3 font-semibold text-brand">
            <Icon name="file" lead />{t.terms}
          </a>
          <a href={`/${lang}/${legal.privacy}`} className="flex min-h-12 items-center gap-3 rounded-xl border border-line px-3 font-semibold text-brand">
            <Icon name="lock" lead />{t.privacy}
          </a>
        </div>
        <label className="flex items-start gap-3">
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className={check} />
          <span>{t.adult}</span>
        </label>
        <label className="flex items-start gap-3">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className={check} />
          <span>{t.agree}</span>
        </label>
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800 dark:bg-red-950 dark:text-red-200">
            {t.error}
          </p>
        )}
        <button
          type="button"
          onClick={accept}
          disabled={!adult || !agree || busy}
          className="min-h-12 rounded-xl bg-brand px-4 text-lg font-semibold text-white disabled:opacity-40"
        >
          {t.continue}
        </button>
        <a href={`/${lang}/language`} className="text-center text-muted underline">
          {t.language}
        </a>
      </div>
    </div>
  );
}

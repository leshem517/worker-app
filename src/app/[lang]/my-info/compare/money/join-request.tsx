"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/client";
import { toInternationalPhone } from "@/lib/phone";

const TIMES = ["morning", "noon", "evening"] as const;

/** "I want to join": leaves a name and phone number for one company. */
export function JoinRequest({
  lang,
  t,
  provider,
  providerName,
  person,
  alreadyAsked,
}: {
  lang: Locale;
  t: Dictionary["offers"];
  provider: string;
  providerName: string;
  person: { id: string; name: string; phone: string };
  alreadyAsked: boolean;
}) {
  const [step, setStep] = useState<"button" | "form" | "done">(alreadyAsked ? "done" : "button");
  const [name, setName] = useState(person.name);
  const [phone, setPhone] = useState(person.phone);
  const [time, setTime] = useState<(typeof TIMES)[number]>("morning");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fill = (text: string) => text.replace("{x}", providerName);
  const consent = fill(t.consent);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const fullName = name.trim();
    const tel = toInternationalPhone(phone);
    if (fullName.length < 2) return setError(t.badName);
    if (!tel) return setError(t.badPhone);
    if (!agreed) return setError(t.needConsent);
    setBusy(true);
    setError(null);
    const { error } = await createClient()
      .from("leads")
      .insert({ provider, full_name: fullName, phone: tel, language: lang, best_time: time, consent_text: consent });
    setBusy(false);
    // 23505: this person already has an open request for this company.
    if (error && error.code !== "23505") {
      console.error("lead failed:", error.message);
      setError(t.error);
      return;
    }
    setStep("done");
  }

  async function cancel() {
    if (!window.confirm(t.cancelConfirm)) return;
    setBusy(true);
    setError(null);
    const { error } = await createClient().from("leads").delete().eq("user_id", person.id).eq("provider", provider).is("sent_at", null);
    setBusy(false);
    if (error) {
      console.error("lead cancel failed:", error.message);
      setError(t.error);
      return;
    }
    setAgreed(false);
    setStep("button");
  }

  const problem = error && (
    <p role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>
  );

  if (step === "done") {
    return (
      <div role="status" className="flex flex-col gap-1 rounded-2xl bg-brand-soft p-4">
        <p className="font-bold"><Icon name="checkCircle" lead />{t.done}</p>
        <p className="text-sm">{fill(t.doneHint)}</p>
        <button type="button" disabled={busy} onClick={cancel} className="min-h-11 self-start text-sm font-semibold text-brand underline disabled:opacity-50">
          {t.cancel}
        </button>
        {problem}
      </div>
    );
  }
  if (step === "button") {
    return (
      <button type="button" onClick={() => setStep("form")} className="min-h-12 rounded-2xl bg-brand font-semibold text-white">
        {t.join}
      </button>
    );
  }
  const input = "min-h-12 w-full rounded-2xl border border-line bg-background px-4 outline-none focus:border-brand";
  return (
    <form onSubmit={send} noValidate className="flex flex-col gap-3 rounded-2xl border border-line p-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-bold">{fill(t.formTitle)}</h4>
        <button type="button" onClick={() => setStep("button")} aria-label={t.close} className="flex size-11 shrink-0 items-center justify-center rounded-full">
          <Icon name="close" />
        </button>
      </div>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t.name}
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" dir="auto" className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t.phone}
        <input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" maxLength={20} autoComplete="tel" dir="ltr" className={input} />
      </label>
      <fieldset>
        <legend className="text-sm font-medium">{t.bestTime}</legend>
        <div className="mt-1 flex gap-2">
          {TIMES.map((x) => (
            <button
              key={x}
              type="button"
              aria-pressed={time === x}
              onClick={() => setTime(x)}
              className={`min-h-11 flex-1 rounded-2xl border-2 px-2 text-sm ${time === x ? "border-brand bg-brand-soft font-semibold" : "border-line"}`}
            >
              {t[x]}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="flex items-start gap-3 py-1 text-sm">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-6 shrink-0 accent-(--brand)" />
        {consent}
      </label>
      {problem}
      <button type="submit" disabled={busy} className="min-h-12 rounded-2xl bg-brand font-semibold text-white disabled:opacity-50">
        {busy ? t.sendingForm : t.send}
      </button>
    </form>
  );
}

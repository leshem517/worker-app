"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { toInternationalPhone } from "@/lib/phone";
import { safeNextPath } from "@/lib/format";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";

type Props = { lang: Locale; t: Dictionary["login"] };

export function LoginForm({ lang, t }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [phone, setPhone] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    searchParams.get("error") ? t.error : null,
  );
  // Where to go after signing in (e.g. back to a friend's personal link).
  const next = safeNextPath(searchParams.get("next"));

  async function signInWithGoogle() {
    setBusy(true);
    setError(null);
    const callback = new URL(`/${lang}/auth/callback`, window.location.origin);
    if (next) callback.searchParams.set("next", next);
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: callback.toString(),
        // Always show Google's account picker, so people sharing a phone or
        // computer can choose which account to use.
        queryParams: { prompt: "select_account" },
      },
    });
    // On success the browser leaves for Google, so only errors land here.
    if (error) {
      setError(t.error);
      setBusy(false);
    }
  }

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    const international = toInternationalPhone(phone);
    if (!international) {
      setError(t.invalidPhone);
      return;
    }
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithOtp({
      phone: international,
    });
    setBusy(false);
    if (error) {
      console.error("signInWithOtp failed:", error.message);
      setError(t.error);
      return;
    }
    setSentTo(international);
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (!sentTo) return;
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.verifyOtp({
      phone: sentTo,
      token: code.trim(),
      type: "sms",
    });
    if (error) {
      setError(t.invalidCode);
      setBusy(false);
      return;
    }
    router.replace(next ?? `/${lang}`);
    // The app keeps this screen as it was; make it usable again on return.
    setBusy(false);
    router.refresh();
  }

  const inputClass =
    "w-full rounded-xl border-2 border-line bg-background px-4 py-3 text-lg outline-none focus:border-brand";
  const primaryButton =
    "w-full rounded-xl bg-brand px-4 py-3 text-lg font-semibold text-white disabled:opacity-50";

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}

      {sentTo ? (
        <form onSubmit={verifyCode} className="flex flex-col gap-3">
          <p className="text-muted">
            {t.codeSentTo} <bdi dir="ltr" className="font-semibold text-foreground">{sentTo}</bdi>
          </p>
          <label className="flex flex-col gap-2">
            <span className="font-medium">{t.codeLabel}</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              dir="ltr"
              maxLength={10}
              required
              autoFocus
              className={`${inputClass} text-center tracking-[0.4em]`}
            />
          </label>
          <button type="submit" disabled={busy || code.trim().length < 4} className={primaryButton}>
            {t.verify}
          </button>
          <button
            type="button"
            onClick={() => {
              setSentTo(null);
              setCode("");
              setError(null);
            }}
            className="text-brand underline"
          >
            {t.changeNumber}
          </button>
        </form>
      ) : (
        <>
          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={busy}
            className="flex w-full items-center justify-center gap-3 rounded-xl border-2 border-line px-4 py-3 text-lg font-semibold disabled:opacity-50"
          >
            <GoogleLogo />
            {t.google}
          </button>

          <div className="flex items-center gap-3 text-sm text-muted">
            <span className="h-px flex-1 bg-line" />
            {t.or}
            <span className="h-px flex-1 bg-line" />
          </div>

          <form onSubmit={sendCode} className="flex flex-col gap-3">
            <label className="flex flex-col gap-2">
              <span className="font-medium">{t.phoneLabel}</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                dir="ltr"
                placeholder={t.phonePlaceholder}
                required
                className={inputClass}
              />
            </label>
            <button type="submit" disabled={busy} className={primaryButton}>
              {t.sendCode}
            </button>
          </form>
        </>
      )}
    </div>
  );
}

function GoogleLogo() {
  return (
    <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icon";
import { createClient } from "@/lib/supabase/client";

const number = (text: string) => (text.trim() === "" ? NaN : Number(text.trim().replace(/,/g, "")));

export function RateRow({
  provider,
  country,
  name,
  currency,
  market,
  saved,
}: {
  provider: string;
  country: string;
  name: string;
  currency: string;
  market: number | null;
  saved: { rate: number; fee: number; updated: string } | null;
}) {
  const router = useRouter();
  const [rate, setRate] = useState(saved ? String(saved.rate) : "");
  const [fee, setFee] = useState(saved ? String(saved.fee) : "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = number(rate);
    const f = number(fee);
    if (!(r > 0) || !(f >= 0 && f < 1000)) return setMessage({ ok: false, text: "צריך למלא מספר בשני השדות." });
    // The same limits as in provider-rates.ts, so a typo never reaches people.
    if (market && !(r > market * 0.85 && r < market * 1.05)) {
      return setMessage({ ok: false, text: `השער רחוק מדי משער השוק (${market.toFixed(2)}). בדקו את המספר.` });
    }
    setBusy(true);
    const { error } = await createClient().rpc("set_provider_rate", { p_provider: provider, p_country: country, p_rate: r, p_fee: f });
    setBusy(false);
    if (error) console.error("rate save failed:", error.message);
    setMessage(error ? { ok: false, text: "זה לא נשמר. נסו שוב." } : { ok: true, text: "נשמר" });
    if (!error) router.refresh();
  }

  const input = "min-h-12 w-full rounded-xl border border-line bg-background px-3 outline-none focus:border-brand";
  return (
    <form onSubmit={save} className="flex flex-col gap-3 rounded-2xl bg-surface p-4 shadow-soft">
      <h2 className="font-bold">
        {name}
        {saved && (
          <span className="text-sm font-normal text-muted">
            {" "}· עודכן {new Date(saved.updated).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Jerusalem" })}
          </span>
        )}
      </h2>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <label className="flex flex-col gap-1">
          1 ₪ שווה כמה {currency}
          <input value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" dir="ltr" className={input} />
        </label>
        <label className="flex flex-col gap-1">
          עמלה בשקלים
          <input value={fee} onChange={(e) => setFee(e.target.value)} inputMode="decimal" dir="ltr" className={input} />
        </label>
      </div>
      <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-brand font-semibold text-white disabled:opacity-50">שמירה</button>
      {message && (
        <p role="status" className={`text-sm ${message.ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>
          {message.ok && <Icon name="check" lead />}
          {message.text}
        </p>
      )}
    </form>
  );
}

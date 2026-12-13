"use client";

import { Icon, IconTile } from "@/components/icon";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ADDR_ICONS, ADDR_KINDS, type AddrKind, type AddressRow } from "@/lib/addresses";
import type { Dictionary } from "@/i18n/dictionaries";
import { addressFromPoint } from "./actions";

const field =
  "min-h-12 w-full rounded-xl border border-line bg-background px-3 py-2 outline-none focus:border-brand";

// Add a new address, or change (or delete) an existing one.
export function AddressForm({ lang, t, initial }: { lang: string; t: Dictionary["addr"]; initial?: AddressRow }) {
  const router = useRouter();
  const [kind, setKind] = useState<AddrKind>(initial?.kind ?? "home");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(
    initial?.lat != null && initial?.lng != null ? { lat: initial.lat, lng: initial.lng } : null,
  );
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setKind("home");
    setTitle("");
    setAddress("");
    setPoint(null);
    setPhone("");
    setNotes("");
    setError(null);
  }

  function locate() {
    if (!navigator.geolocation) {
      setError(t.locationFailed);
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setPoint({ lat, lng });
        // Fill in the written address (and the place's name) for the person.
        const found = await addressFromPoint(lat, lng, lang).catch(() => null);
        if (found) {
          setAddress(found.address);
          if (found.name) setTitle((cur) => cur || found.name);
        } else {
          setError(t.addressNotFound);
        }
        setLocating(false);
      },
      () => {
        setError(t.locationFailed);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!address.trim() && !point) {
      setError(t.needAddress);
      return;
    }
    setBusy(true);
    setError(null);
    const row = {
      kind,
      title: title.trim().slice(0, 80) || null,
      address: address.trim().slice(0, 300) || null,
      lat: point?.lat ?? null,
      lng: point?.lng ?? null,
      phone: phone.trim().slice(0, 30) || null,
      notes: notes.trim().slice(0, 500) || null,
    };
    const supabase = createClient();
    const { error } = initial
      ? await supabase
          .from("addresses")
          .update({ ...row, updated_at: new Date().toISOString() })
          .eq("id", initial.id)
      : await supabase.from("addresses").insert(row);
    if (error) {
      console.error("save address failed:", error.message);
      setError(t.error);
      setBusy(false);
      return;
    }
    router.replace(`/${lang}/my-info/addresses`);
    router.refresh();
    // The screen is kept for next time: make it fresh again.
    if (!initial) reset();
    setBusy(false);
  }

  async function remove() {
    if (!initial || !window.confirm(t.deleteConfirm)) return;
    setBusy(true);
    const { error } = await createClient().from("addresses").delete().eq("id", initial.id);
    if (error) {
      console.error("delete address failed:", error.message);
      setError(t.error);
      setBusy(false);
      return;
    }
    router.replace(`/${lang}/my-info/addresses`);
    router.refresh();
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-5 px-5 py-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">{t.kind}</legend>
        <div className="grid grid-cols-2 gap-2">
          {ADDR_KINDS.map((k) => (
            <label
              key={k}
              className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border-2 px-3 ${
                kind === k ? "border-brand bg-brand-soft" : "border-line"
              }`}
            >
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              <IconTile name={ADDR_ICONS[k]} className="size-9 text-base" />
              <span className="text-sm font-medium">{t[`k_${k}`]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t.name}</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} dir="auto" className={field} />
      </label>

      <div className="flex flex-col gap-2">
        <label className="flex flex-col gap-1">
          <span className="font-semibold">{t.address}</span>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            maxLength={300}
            dir="auto"
            placeholder={t.addressHint}
            autoComplete="street-address"
            className={field}
          />
        </label>
        {point ? (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-brand-soft px-3 py-2 text-sm">
            <span>{t.locationSaved}</span>
            <button type="button" onClick={() => setPoint(null)} className="font-semibold text-brand">
              <Icon name="close" lead />{t.removeLocation}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={locate}
            disabled={locating}
            className="min-h-12 rounded-xl border-2 border-dashed border-brand font-semibold text-brand disabled:opacity-50"
          >
            {locating ? t.locating : <><Icon name="pin" lead />{t.useLocation}</>}
          </button>
        )}
      </div>

      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t.phone}</span>
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          maxLength={30}
          dir="ltr"
          className={field}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t.notes}</span>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={3} dir="auto" className={field} />
      </label>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy || locating}
        className="min-h-14 rounded-2xl bg-brand text-lg font-semibold text-white shadow-soft disabled:opacity-50"
      >
        {busy ? t.saving : t.save}
      </button>
      {initial && (
        <button
          type="button"
          onClick={remove}
          disabled={busy}
          className="min-h-12 rounded-2xl border-2 border-red-300 font-semibold text-red-700 disabled:opacity-50 dark:text-red-300"
        >
          <Icon name="trash" lead />{t.delete}
        </button>
      )}
    </form>
  );
}

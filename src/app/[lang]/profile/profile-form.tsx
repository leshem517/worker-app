"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Icon } from "@/components/icon";
import { CityPicker } from "@/components/city-picker";
import { Avatar } from "@/components/avatar";
import type { Dictionary } from "@/i18n/dictionaries";
import { uploadAvatar } from "./upload-avatar";
import { shrinkImage } from "@/lib/image";
import type { Locale } from "@/i18n/config";

type Option = { value: string; label: string };

type Props = {
  lang: Locale;
  t: Dictionary["profile"];
  tc: Dictionary["cities"];
  userId: string;
  next: string | null; // where to go after saving
  // Changing details of an existing profile: no photo here, and stay on the page.
  editing: boolean;
  initial: {
    displayName: string;
    avatarUrl: string | null;
    originCountry: string;
    homeCity: string;
    workCity: string;
  };
  countries: Option[];
  cityNames: { home: string; work: string }; // names of the saved cities
};

export function ProfileForm({ lang, t, tc, userId, next, editing, initial, countries, cityNames }: Props) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(initial.displayName);
  const [originCountry, setOriginCountry] = useState(initial.originCountry);
  const [homeCity, setHomeCity] = useState(initial.homeCity);
  const [workCity, setWorkCity] = useState(initial.workCity);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(initial.avatarUrl);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const small = await shrinkImage(file);
      setPhoto(small);
      setPreview(URL.createObjectURL(small));
    } catch {
      setError(t.photoError);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const displayName = name.trim();
    if (!displayName) {
      setError(t.nameRequired);
      return;
    }
    setBusy(true);
    setSaved(false);
    setError(null);
    const supabase = createClient();

    let avatarUrl = initial.avatarUrl;
    if (photo) {
      try {
        avatarUrl = await uploadAvatar(userId, photo);
      } catch (err) {
        console.error("avatar upload failed:", err);
        setError(t.photoError);
        setBusy(false);
        return;
      }
    }

    const { error: saveError } = await supabase.from("profiles").upsert({
      id: userId,
      display_name: displayName,
      // When editing, the photo is changed at the top of the page.
      ...(editing ? {} : { avatar_url: avatarUrl }),
      language: lang,
      origin_country: originCountry || null,
      home_city: homeCity || null,
      work_city: workCity || null,
    });
    if (saveError) {
      console.error("profile save failed:", saveError.message);
      setError(t.error);
      setBusy(false);
      return;
    }
    if (editing) setSaved(true);
    else router.replace(next ?? `/${lang}`);
    // The app keeps this screen as it was; make it usable again on return.
    setBusy(false);
    router.refresh();
  }

  const field = "flex flex-col gap-1.5";
  const input =
    "w-full rounded-2xl border border-line bg-background px-4 py-3 outline-none focus:border-brand";

  return (
    <form onSubmit={save} className="flex flex-col gap-5">
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}

      {!editing && <div className="flex flex-col items-center gap-3">
        <Avatar url={preview} name={name} size={112} />
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className="font-semibold text-brand underline"
        >
          {preview ? t.changePhoto : t.addPhoto}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          onChange={pickPhoto}
          className="hidden"
        />
      </div>}

      <label className={field}>
        <span className="text-sm font-medium text-muted">{t.name}</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={50}
          autoComplete="name"
          required
          className={input}
        />
      </label>

      <Select label={t.origin} value={originCountry} onChange={setOriginCountry} options={countries} placeholder={t.choose} className={input} />
      <div className={field}>
        <span className="text-sm font-medium text-muted">{t.homeCity}</span>
        <CityPicker lang={lang} t={tc} label={t.homeCity} value={homeCity} valueLabel={cityNames.home} onChange={setHomeCity} empty={t.choose} className={input} />
      </div>
      <div className={field}>
        <span className="text-sm font-medium text-muted">{t.workCity}</span>
        <CityPicker lang={lang} t={tc} label={t.workCity} value={workCity} valueLabel={cityNames.work} onChange={setWorkCity} empty={t.choose} className={input} />
      </div>

      <button
        type="submit"
        disabled={busy}
        className="mt-2 w-full rounded-2xl bg-brand px-4 py-3 font-semibold text-white disabled:opacity-50"
      >
        {saved && !busy && <Icon name="check" lead />}
        {busy ? t.saving : t.save}
      </button>
    </form>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
  placeholder,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Option[];
  placeholder: string;
  className: string;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-muted">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={className}>
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/avatar";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";

type Option = { value: string; label: string };

type Props = {
  lang: Locale;
  t: Dictionary["profile"];
  userId: string;
  next: string | null; // where to go after saving
  initial: {
    displayName: string;
    avatarUrl: string | null;
    originCountry: string;
    homeCity: string;
    workCity: string;
  };
  countries: Option[];
  cities: Option[];
};

// Shrinks a phone photo to a small square-ish JPEG before upload,
// so it loads fast on slow connections and fits the 2 MB limit.
async function shrinkImage(file: File, maxSize = 512): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/jpeg", 0.85),
  );
}

export function ProfileForm({ lang, t, userId, next, initial, countries, cities }: Props) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(initial.displayName);
  const [originCountry, setOriginCountry] = useState(initial.originCountry);
  const [homeCity, setHomeCity] = useState(initial.homeCity);
  const [workCity, setWorkCity] = useState(initial.workCity);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(initial.avatarUrl);
  const [busy, setBusy] = useState(false);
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
    setError(null);
    const supabase = createClient();

    let avatarUrl = initial.avatarUrl;
    if (photo) {
      const path = `${userId}/${Date.now()}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(path, photo, { contentType: "image/jpeg" });
      if (uploadError) {
        console.error("avatar upload failed:", uploadError.message);
        setError(t.photoError);
        setBusy(false);
        return;
      }
      avatarUrl = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
    }

    const { error: saveError } = await supabase.from("profiles").upsert({
      id: userId,
      display_name: displayName,
      avatar_url: avatarUrl,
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
    router.replace(next ?? `/${lang}`);
    router.refresh();
  }

  const field = "flex flex-col gap-2";
  const input =
    "w-full rounded-xl border-2 border-line bg-background px-4 py-3 text-lg outline-none focus:border-brand";

  return (
    <form onSubmit={save} className="flex flex-col gap-5">
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}

      <div className="flex flex-col items-center gap-3">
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
      </div>

      <label className={field}>
        <span className="font-medium">{t.name}</span>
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
      <Select label={t.homeCity} value={homeCity} onChange={setHomeCity} options={cities} placeholder={t.choose} className={input} />
      <Select label={t.workCity} value={workCity} onChange={setWorkCity} options={cities} placeholder={t.choose} className={input} />

      <button
        type="submit"
        disabled={busy}
        className="mt-2 w-full rounded-xl bg-brand px-4 py-3 text-lg font-semibold text-white disabled:opacity-50"
      >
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
    <label className="flex flex-col gap-2">
      <span className="font-medium">{label}</span>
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

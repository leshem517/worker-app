"use client";

import { Icon, type IconName } from "@/components/icon";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";

type Option = { value: string; label: string };

type Props = {
  lang: Locale;
  t: Dictionary["groups"];
  countries: Option[];
  cities: Option[];
  defaults: { city: string; origin: string };
};

const field =
  "min-h-12 w-full rounded-xl border border-line bg-background px-4 py-2 outline-none focus:border-brand";

export function NewGroupForm({ lang, t, countries, cities, defaults }: Props) {
  const router = useRouter();
  const [type, setType] = useState<"group" | "community">("group");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [city, setCity] = useState(defaults.city);
  const [origin, setOrigin] = useState(defaults.origin);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t.nameRequired);
      return;
    }
    setBusy(true);
    setError(null);
    const community = type === "community";
    const { data, error } = await createClient().rpc("create_conversation", {
      p_type: type,
      p_name: trimmed,
      p_description: description.trim() || null,
      p_city: community ? city || null : null,
      p_origin_tag: community ? origin || null : null,
    });
    if (error || !data) {
      console.error("create failed:", error?.message);
      setError(t.createError);
      setBusy(false);
      return;
    }
    router.replace(`/${lang}/chat/${data}/info`);
    // The app keeps this screen as it was when you come back to it, so clear
    // it for the next group.
    setName("");
    setDescription("");
    setType("group");
    setBusy(false);
  }

  const choice = (value: "group" | "community", title: string, hint: string, icon: IconName) => (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 ${
        type === value ? "border-brand bg-surface" : "border-line"
      }`}
    >
      <input
        type="radio"
        name="type"
        value={value}
        checked={type === value}
        onChange={() => setType(value)}
        className="mt-1 size-5 accent-brand"
      />
      <span className="flex flex-col">
        <span className="text-lg font-semibold">
          <Icon name={icon} lead />{title}
        </span>
        <span className="text-sm text-muted">{hint}</span>
      </span>
    </label>
  );

  return (
    <form onSubmit={create} className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-3">
        {choice("group", t.groupType, t.groupTypeHint, "lock")}
        {choice("community", t.communityType, t.communityTypeHint, "community")}
      </fieldset>

      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t.name}</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          dir="auto"
          required
          className={field}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t.description}</span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={500}
          rows={3}
          dir="auto"
          className={field}
        />
      </label>

      {type === "community" && (
        <>
          <label className="flex flex-col gap-1">
            <span className="font-semibold">{t.city}</span>
            <select value={city} onChange={(e) => setCity(e.target.value)} className={field}>
              <option value="">{t.any}</option>
              {cities.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold">{t.origin}</span>
            <select value={origin} onChange={(e) => setOrigin(e.target.value)} className={field}>
              <option value="">{t.any}</option>
              {countries.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="min-h-14 rounded-2xl bg-brand text-lg font-semibold text-white disabled:opacity-50"
      >
        {busy ? t.creating : t.create}
      </button>
    </form>
  );
}

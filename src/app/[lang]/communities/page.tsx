import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDirection, isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { cityName, cityOptions, countryName, countryOptions } from "@/lib/places";
import { Avatar } from "@/components/avatar";
import { JoinButton } from "@/components/join-button";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Find open communities by name, city and country of origin.
export default async function CommunitiesPage({ params, searchParams }: PageProps<"/[lang]/communities">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <header className="flex items-center gap-3 border-b border-line bg-background px-3 py-2">
        <Link
          href={`/${lang}`}
          aria-label={t.groups.back}
          className="rounded-full p-2 text-2xl leading-none hover:bg-surface"
        >
          {getDirection(lang) === "rtl" ? "→" : "←"}
        </Link>
        <h1 className="text-lg font-semibold">{t.groups.searchCommunities}</h1>
      </header>
      <Suspense fallback={<div className="h-96" />}>
        <Search lang={lang} t={t} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

type Community = {
  id: string;
  name: string | null;
  description: string | null;
  avatar_url: string | null;
  city: string | null;
  origin_tag: string | null;
  member_count: number;
  is_member: boolean;
};

const field =
  "min-h-12 w-full rounded-xl border-2 border-line bg-background px-3 py-2 outline-none focus:border-brand";

async function Search({ lang, t, searchParams }: { lang: Locale; t: Dictionary; searchParams: SearchParams }) {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login?next=/${lang}/communities`);
  if (!profile) redirect(`/${lang}/profile?next=/${lang}/communities`);

  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 80) : "");
  const searched = "q" in sp || "city" in sp || "origin" in sp;
  const q = one(sp.q);
  // First visit: start with the person's own work city and country.
  const city = searched ? one(sp.city) : profile.work_city ?? "";
  const origin = searched ? one(sp.origin) : profile.origin_country ?? "";

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_communities", {
    p_query: q || null,
    p_city: city || null,
    p_origin: origin || null,
  });
  if (error) console.error("search failed:", error.message);
  const results = (data ?? []) as Community[];
  const g = t.groups;

  return (
    <>
      <form method="get" className="flex flex-col gap-2 border-b border-line px-4 py-4">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder={g.searchPlaceholder}
          aria-label={g.searchPlaceholder}
          dir="auto"
          className={field}
        />
        <div className="flex gap-2">
          <select name="city" defaultValue={city} aria-label={g.city} className={field}>
            <option value="">📍 {g.city}: {g.any}</option>
            {cityOptions(lang).map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <select name="origin" defaultValue={origin} aria-label={g.origin} className={field}>
            <option value="">🌐 {g.origin}: {g.any}</option>
            {countryOptions(lang).map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="min-h-12 rounded-2xl bg-brand font-semibold text-white">
          🔍 {g.searchCommunities}
        </button>
      </form>

      {results.length === 0 ? (
        <p className="px-4 py-12 text-center text-muted">{g.noResults}</p>
      ) : (
        <ul className="divide-y divide-line">
          {results.map((c) => {
            const name = c.name ?? "?";
            const tags = [
              c.city ? `📍 ${cityName(c.city, lang)}` : null,
              c.origin_tag ? `🌐 ${countryName(c.origin_tag, lang)}` : null,
              g.membersCount.replace("{n}", String(c.member_count)),
            ].filter(Boolean);
            return (
              <li key={c.id} className="flex items-start gap-3 px-4 py-3">
                <Avatar url={c.avatar_url} name={name} size={48} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <bdi className="truncate font-semibold">{name}</bdi>
                  <p className="text-xs text-muted">{tags.join(" · ")}</p>
                  {c.description && (
                    <p dir="auto" className="line-clamp-2 text-sm">{c.description}</p>
                  )}
                </div>
                {c.is_member ? (
                  <Link
                    href={`/${lang}/chat/${c.id}`}
                    className="flex min-h-10 shrink-0 items-center rounded-2xl border-2 border-brand px-4 font-semibold text-brand"
                  >
                    {g.open}
                  </Link>
                ) : (
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <JoinButton
                      lang={lang}
                      how={{ community: c.id }}
                      labels={{ join: g.join, joining: g.joining, error: g.joinError }}
                      className="min-h-10 rounded-2xl bg-brand px-4 font-semibold text-white disabled:opacity-50"
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

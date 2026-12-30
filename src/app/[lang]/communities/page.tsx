import { Icon } from "@/components/icon";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { CityPicker } from "@/components/city-picker";
import { cityName, countryName, countryOptions } from "@/lib/places";
import { Avatar } from "@/components/avatar";
import { JoinButton } from "@/components/join-button";
import { COMMUNITIES_OPEN } from "@/lib/features";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Find open communities by name, city and country of origin.
export default async function CommunitiesPage({ params, searchParams }: PageProps<"/[lang]/communities">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);

  if (!COMMUNITIES_OPEN) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-8 py-12 text-center">
        <span className="flex size-24 items-center justify-center rounded-full bg-fan text-5xl text-brand shadow-soft">
          <Icon name="community" />
        </span>
        <h1 className="text-3xl font-bold">{t.nav.communities}</h1>
        <p className="rounded-full bg-brand-soft px-5 py-2 text-lg font-bold text-brand">{t.compare.soon}</p>
        <p className="text-muted">{t.groups.soonHint}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-4">
      <header className="px-5 pt-6 pb-2">
        <h1 className="text-3xl font-bold"><Icon name="community" lead />{t.nav.communities}</h1>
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
  "min-h-12 w-full rounded-xl border border-line bg-background px-3 py-2 outline-none focus:border-brand";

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
      <form method="get" className="mx-5 flex flex-col gap-2 rounded-2xl bg-surface p-3 shadow-soft">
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
          <CityPicker
            key={city}
            lang={lang}
            t={t.cities}
            label={g.city}
            name="city"
            value={city}
            valueLabel={city ? cityName(city, lang) : ""}
            empty={`${g.city}: ${g.any}`}
            className={field}
          />
          <select name="origin" defaultValue={origin} aria-label={g.origin} className={field}>
            <option value="">{g.origin}: {g.any}</option>
            {countryOptions(lang).map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="min-h-12 rounded-2xl bg-brand font-semibold text-white">
          <Icon name="search" lead />{g.searchCommunities}
        </button>
      </form>

      {results.length === 0 ? (
        <p className="px-4 py-12 text-center text-muted">{g.noResults}</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-2.5 px-5">
          {results.map((c) => {
            const name = c.name ?? "?";
            const tags = [
              c.city ? <span key="city"><Icon name="pin" lead />{cityName(c.city, lang)}</span> : null,
              c.origin_tag ? <span key="origin"><Icon name="languages" lead />{countryName(c.origin_tag, lang)}</span> : null,
              <span key="count"><Icon name="users" lead />{g.membersCount.replace("{n}", String(c.member_count))}</span>,
            ].filter(Boolean);
            return (
              <li key={c.id} className="flex items-start gap-3 rounded-3xl bg-surface p-3.5 shadow-soft">
                <Avatar url={c.avatar_url} name={name} size={48} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <bdi className="truncate font-semibold">{name}</bdi>
                  <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">{tags}</p>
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

import { Icon, IconTile } from "@/components/icon";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { BackHeader } from "@/components/back-header";
import { ADDR_COLUMNS, ADDR_ICONS, addrName, mapsLink, wazeLink, type AddressRow } from "@/lib/addresses";
import { ShareAddress } from "./share-address";

// The person's saved places, each with one-tap navigation.
export default async function AddressesPage({ params }: PageProps<"/[lang]/my-info/addresses">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-10">
      <BackHeader lang={lang} href={`/${lang}/my-info`} backLabel={t.addr.back} title={<><Icon name="home" lead />{t.addr.title}</>} />
      <Suspense fallback={<div className="h-64" />}>
        <AddressList lang={lang} t={t.addr} />
      </Suspense>
    </main>
  );
}

const pill = "flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold";

async function AddressList({ lang, t }: { lang: Locale; t: Dictionary["addr"] }) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect(`/${lang}/login?next=/${lang}/my-info/addresses`);
  const supabase = await createClient();
  const { data } = await supabase.from("addresses").select(ADDR_COLUMNS).order("created_at", { ascending: true });
  const places = (data ?? []) as AddressRow[];

  return (
    <div className="flex flex-col gap-4 px-5 pt-4">
      <p className="rounded-2xl bg-brand-soft p-3 text-sm"><Icon name="lock" lead />{t.privacy}</p>
      {places.length === 0 ? (
        <p className="py-6 text-center text-muted">{t.empty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {places.map((a) => (
            <li key={a.id} className="flex flex-col gap-3 rounded-2xl bg-surface p-4 shadow-soft">
              <div className="flex items-start gap-3">
                <IconTile name={ADDR_ICONS[a.kind]} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <bdi className="font-semibold">{addrName(a, t)}</bdi>
                  <bdi className="text-sm text-muted">{a.address || <><Icon name="pin" lead />{t.myLocation}</>}</bdi>
                  {a.notes && <bdi className="mt-1 text-sm whitespace-pre-wrap">{a.notes}</bdi>}
                </div>
                <Link
                  href={`/${lang}/my-info/addresses/${a.id}/edit`}
                  aria-label={t.edit}
                  className="flex size-10 shrink-0 items-center justify-center rounded-full text-lg hover:bg-background"
                >
                  <Icon name="edit" />
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <a href={wazeLink(a)} target="_blank" rel="noopener noreferrer" className={`${pill} bg-brand text-white`}>
                  <Icon name="drive" lead />{t.waze}
                </a>
                <a href={mapsLink(a)} target="_blank" rel="noopener noreferrer" className={`${pill} bg-brand text-white`}>
                  <Icon name="map" lead />{t.maps}
                </a>
                {a.phone && (
                  <a href={`tel:${a.phone.replace(/[^\d+]/g, "")}`} className={`${pill} border-2 border-brand text-brand`}>
                    <Icon name="phone" lead />{t.call}
                  </a>
                )}
                <ShareAddress
                  text={[addrName(a, t), a.address, a.phone, mapsLink(a)].filter(Boolean).join("\n")}
                  labels={{ share: t.share, copied: t.copied }}
                  className={`${pill} border-2 border-brand text-brand ${a.phone ? "" : "col-span-2"}`}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <Link
        href={`/${lang}/my-info/addresses/new`}
        className="flex min-h-12 items-center justify-center rounded-2xl bg-brand font-semibold text-white shadow-soft"
      >
        <Icon name="plus" lead />{t.add}
      </Link>
    </div>
  );
}

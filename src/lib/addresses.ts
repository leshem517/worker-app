import type { IconName } from "@/components/icon";
import type { Dictionary } from "@/i18n/dictionaries";

export const ADDR_KINDS = ["home", "work", "doctor", "embassy", "other"] as const;
export type AddrKind = (typeof ADDR_KINDS)[number];

export const ADDR_ICONS: Record<AddrKind, IconName> = {
  home: "home",
  work: "building",
  doctor: "doctor",
  embassy: "embassy",
  other: "pin",
};

export type AddressRow = {
  id: string;
  kind: AddrKind;
  title: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  notes: string | null;
};

export const ADDR_COLUMNS = "id, kind, title, address, lat, lng, phone, notes";

export function addrName(a: Pick<AddressRow, "kind" | "title">, t: Dictionary["addr"]) {
  return a.title || t[`k_${a.kind}`];
}

// Where to navigate to: the saved map point if there is one, else the address.
export function wazeLink(a: AddressRow) {
  return a.lat != null && a.lng != null
    ? `https://waze.com/ul?ll=${a.lat},${a.lng}&navigate=yes`
    : `https://waze.com/ul?q=${encodeURIComponent(a.address ?? "")}&navigate=yes`;
}

export function mapsLink(a: AddressRow) {
  const destination = a.lat != null && a.lng != null ? `${a.lat},${a.lng}` : (a.address ?? "");
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

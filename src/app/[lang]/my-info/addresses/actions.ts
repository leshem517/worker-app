"use server";

import { createClient } from "@/lib/supabase/server";

export type FoundAddress = { address: string; name: string };

/**
 * Turns a map point into a written address (street and number, city), in the
 * person's language when the map has it, otherwise in Hebrew.
 * Uses OpenStreetMap's free address lookup.
 */
export async function addressFromPoint(lat: number, lng: number, lang: string): Promise<FoundAddress | null> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return null;
  if (![lat, lng].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;

  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.search = new URLSearchParams({
    format: "jsonv2",
    lat: lat.toFixed(6),
    lon: lng.toFixed(6),
    zoom: "18",
    addressdetails: "1",
    "accept-language": `${/^[a-z]{2}$/.test(lang) ? lang : "en"},he`,
  }).toString();
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "WorkerApp/1.0 (address lookup)" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("address lookup failed:", res.status);
      return null;
    }
    const data = (await res.json()) as { name?: string; address?: Record<string, string> };
    const a = data.address ?? {};
    const street = a.road ?? a.pedestrian ?? a.footway ?? a.neighbourhood ?? a.suburb ?? "";
    const line1 = [street, a.house_number].filter(Boolean).join(" ");
    const city = a.city ?? a.town ?? a.village ?? a.municipality ?? a.county ?? "";
    const address = [line1, city].filter(Boolean).join(", ");
    if (!address) return null;
    const name = data.name && data.name !== street && data.name !== city ? data.name : "";
    return { address: address.slice(0, 300), name: name.slice(0, 80) };
  } catch (error) {
    console.error("address lookup failed:", error);
    return null;
  }
}

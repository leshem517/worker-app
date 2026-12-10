"use server";

import { createClient } from "@/lib/supabase/server";

export type FoundAddress = { address: string; name: string };

/**
 * Turns a map point into a written address (street and number, city), in the
 * person's language when the map has it, otherwise in Hebrew.
 * Uses Google Maps when a key is set (GOOGLE_MAPS_API_KEY), otherwise
 * OpenStreetMap's free address lookup.
 */
export async function addressFromPoint(lat: number, lng: number, lang: string): Promise<FoundAddress | null> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return null;
  if (![lat, lng].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;

  const google = process.env.GOOGLE_MAPS_API_KEY;
  if (google) return fromGoogle(lat, lng, lang, google);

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

type GoogleResult = { address_components: { long_name: string; types: string[] }[] };

async function fromGoogle(lat: number, lng: number, lang: string, key: string): Promise<FoundAddress | null> {
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.search = new URLSearchParams({
    latlng: `${lat.toFixed(6)},${lng.toFixed(6)}`,
    language: /^[a-z]{2}$/.test(lang) ? lang : "en",
    key,
  }).toString();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    const data = (await res.json()) as { status: string; error_message?: string; results?: GoogleResult[] };
    if (data.status !== "OK" || !data.results?.length) {
      console.error("google address lookup:", data.status, data.error_message);
      return null;
    }
    // The most exact result that has a street (or at least a town).
    const pick = (r: GoogleResult, type: string) =>
      r.address_components.find((c) => c.types.includes(type))?.long_name ?? "";
    const best = data.results.find((r) => pick(r, "route")) ?? data.results[0];
    const line1 = [pick(best, "route"), pick(best, "street_number")].filter(Boolean).join(" ");
    const city =
      pick(best, "locality") || pick(best, "sublocality") || pick(best, "administrative_area_level_2");
    const address = [line1, city].filter(Boolean).join(", ");
    return address ? { address: address.slice(0, 300), name: "" } : null;
  } catch (error) {
    console.error("google address lookup failed:", error);
    return null;
  }
}

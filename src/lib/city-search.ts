// Finding a place by typing. The same place is written in many ways in
// English and Hebrew (Petah Tikva / Petach Tiqwa, קרית / קריית), so both the
// list and what was typed are reduced to one simple spelling first.
export function cityKey(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-zא-ת]/g, "")
    .replace(/t[zs]/g, "z")
    .replace(/[ck]h/g, "h")
    .replace(/ph/g, "f")
    .replace(/q|c/g, "k")
    .replace(/w/g, "v")
    .replace(/ei|ey|ay|ai/g, "e")
    .replace(/y/g, "i")
    .replace(/(.)\1+/g, "$1");
}

export type City = { id: string; label: string; common: boolean; keys: string[] };

/** Places that fit what was typed; names that start with it come first. */
export function searchCities(cities: City[], query: string): City[] {
  const key = cityKey(query);
  if (!key) return [];
  const starts: City[] = [];
  const contains: City[] = [];
  for (const city of cities) {
    if (city.keys.some((k) => k.startsWith(key))) starts.push(city);
    else if (city.keys.some((k) => k.includes(key))) contains.push(city);
  }
  return [...starts, ...contains];
}

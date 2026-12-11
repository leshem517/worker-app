"use client";

import { useMediaLink } from "./media";

type Labels = { openFile: string; waze: string; maps: string; call: string; myLocation: string; whatsapp: string };

function parse<T>(body: string | null): T | null {
  try {
    return body ? (JSON.parse(body) as T) : null;
  } catch {
    return null;
  }
}

const pill = (mine: boolean) =>
  `flex min-h-9 flex-1 items-center justify-center rounded-full px-3 text-sm font-semibold ${
    mine ? "bg-white/20 text-white" : "bg-background text-brand"
  }`;

/** A shared location: the address, and buttons to navigate there. */
export function LocationCard({ body, mine, l }: { body: string | null; mine: boolean; l: Labels }) {
  const p = parse<{ lat: number; lng: number; address?: string }>(body);
  if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return null;
  return (
    <div className="flex min-w-56 flex-col gap-2 py-1">
      <p className="flex items-start gap-2">
        <span className="text-2xl leading-none">📍</span>
        <bdi className="text-sm">{p.address || l.myLocation}</bdi>
      </p>
      <div className="flex gap-1.5">
        <a href={`https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`} target="_blank" rel="noopener noreferrer" className={pill(mine)}>
          {l.waze}
        </a>
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`}
          target="_blank"
          rel="noopener noreferrer"
          className={pill(mine)}
        >
          {l.maps}
        </a>
      </div>
    </div>
  );
}

/** A shared contact: name, number, and buttons to call or WhatsApp. */
export function ContactCard({ body, mine, l }: { body: string | null; mine: boolean; l: Labels }) {
  const p = parse<{ name: string; tel: string }>(body);
  if (!p?.tel) return null;
  const digits = p.tel.replace(/[^\d+]/g, "");
  const wa = digits.startsWith("+") ? digits.slice(1) : digits.startsWith("0") ? `972${digits.slice(1)}` : digits;
  return (
    <div className="flex min-w-56 flex-col gap-2 py-1">
      <p className="flex items-center gap-2">
        <span className={`flex size-10 items-center justify-center rounded-full text-xl ${mine ? "bg-white/20" : "bg-background"}`}>👤</span>
        <span className="flex min-w-0 flex-col">
          <bdi className="truncate font-semibold">{p.name}</bdi>
          <bdi dir="ltr" className="truncate text-sm opacity-80">{p.tel}</bdi>
        </span>
      </p>
      <div className="flex gap-1.5">
        <a href={`tel:${digits}`} className={pill(mine)}>
          {l.call}
        </a>
        <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={pill(mine)}>
          {l.whatsapp}
        </a>
      </div>
    </div>
  );
}

/** A shared document: its name and an open button. */
export function FileCard({ path, name, mine, l }: { path: string; name: string | null; mine: boolean; l: Labels }) {
  const url = useMediaLink(path);
  return (
    <div className="flex min-w-56 items-center gap-2 py-1">
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-xl ${mine ? "bg-white/20" : "bg-background"}`}>📄</span>
      <bdi className="min-w-0 flex-1 truncate text-sm font-semibold">{name || "file"}</bdi>
      <a
        href={url ?? undefined}
        target="_blank"
        rel="noopener noreferrer"
        aria-disabled={!url}
        className={`${pill(mine)} flex-none ${url ? "" : "pointer-events-none opacity-50"}`}
      >
        {l.openFile}
      </a>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { DOC_BUCKET } from "@/lib/documents";

// Short-lived links to the person's own private document photos.
export function useDocLinks(paths: string[]) {
  const [links, setLinks] = useState<Record<string, string>>({});
  const key = paths.join("|");
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    createClient()
      .storage.from(DOC_BUCKET)
      .createSignedUrls(key.split("|"), 60 * 10)
      .then(({ data }) => {
        if (cancelled || !data) return;
        setLinks(Object.fromEntries(data.filter((d) => d.signedUrl).map((d) => [d.path!, d.signedUrl as string])));
      });
    return () => {
      cancelled = true;
    };
  }, [key]);
  return links;
}

// The photos of one document; tap one to see it full screen.
export function DocPhotos({
  paths,
  closeLabel,
  openFileLabel,
}: {
  paths: string[];
  closeLabel: string;
  openFileLabel: string;
}) {
  const links = useDocLinks(paths);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        {paths.map((p) =>
          p.toLowerCase().endsWith(".pdf") ? (
            <a
              key={p}
              href={links[p]}
              target="_blank"
              rel="noopener noreferrer"
              className="flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-2xl bg-surface font-semibold text-brand shadow-soft"
            >
              <span className="text-5xl">📄</span>
              {openFileLabel}
            </a>
          ) : (
          <button
            key={p}
            type="button"
            onClick={() => links[p] && setOpen(links[p])}
            className="aspect-[3/4] overflow-hidden rounded-2xl bg-surface shadow-soft"
          >
            {links[p] ? (
              // eslint-disable-next-line @next/next/no-img-element -- private, short-lived link
              <img src={links[p]} alt="" className="size-full object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center text-muted">…</span>
            )}
          </button>
          ),
        )}
      </div>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col bg-black/95"
          onClick={(e) => e.target === e.currentTarget && setOpen(null)}
        >
          <div className="flex justify-end p-3">
            <button
              type="button"
              onClick={() => setOpen(null)}
              className="rounded-full bg-white/15 px-4 py-2 font-semibold text-white"
            >
              ✕ {closeLabel}
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- private, short-lived link */}
          <img src={open} alt="" className="min-h-0 flex-1 object-contain" onClick={() => setOpen(null)} />
        </div>
      )}
    </>
  );
}

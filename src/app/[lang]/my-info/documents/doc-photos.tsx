"use client";

import { Icon } from "@/components/icon";
import { useEffect, useRef, useState } from "react";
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

// Draws every page of a PDF as a picture, so it shows open on the phone.
function PdfPages({ url, pageLabel }: { url: string; pageLabel: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const holder = box.current;
    if (!holder) return;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const pdf = await pdfjs.getDocument({ url }).promise;
        const width = holder.clientWidth || 360;
        for (let n = 1; n <= Math.min(pdf.numPages, 20) && !cancelled; n++) {
          const page = await pdf.getPage(n);
          const scale = (width / page.getViewport({ scale: 1 }).width) * Math.min(window.devicePixelRatio || 1, 2);
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.className = "w-full rounded-2xl bg-white shadow-soft";
          canvas.setAttribute("aria-label", pageLabel.replace("{n}", String(n)));
          await page.render({ canvas, viewport }).promise;
          if (!cancelled) holder.appendChild(canvas);
        }
      } catch (err) {
        console.error("pdf view failed:", err);
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      holder.replaceChildren();
    };
  }, [url, pageLabel]);
  return (
    <>
      <div ref={box} className="flex flex-col gap-3" />
      {failed && <span className="text-center text-5xl"><Icon name="file" /></span>}
    </>
  );
}

// The document's photos and files, shown open. Tap a photo to zoom.
export function DocPhotos({
  paths,
  closeLabel,
  openFileLabel,
  pageLabel,
}: {
  paths: string[];
  closeLabel: string;
  openFileLabel: string;
  pageLabel: string;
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
      <div className="flex flex-col gap-4">
        {paths.map((p) =>
          !links[p] ? (
            <div key={p} className="flex aspect-[3/4] items-center justify-center rounded-2xl bg-surface text-muted">
              …
            </div>
          ) : p.toLowerCase().endsWith(".pdf") ? (
            <div key={p} className="flex flex-col gap-2">
              <PdfPages url={links[p]} pageLabel={pageLabel} />
              <a
                href={links[p]}
                target="_blank"
                rel="noopener noreferrer"
                className="self-center rounded-full border-2 border-brand px-4 py-1.5 text-sm font-semibold text-brand"
              >
                <Icon name="file" lead />{openFileLabel}
              </a>
            </div>
          ) : (
            <button key={p} type="button" onClick={() => setOpen(links[p])} className="overflow-hidden rounded-2xl shadow-soft">
              {/* eslint-disable-next-line @next/next/no-img-element -- private, short-lived link */}
              <img src={links[p]} alt="" className="w-full" />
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
              <Icon name="close" lead />{closeLabel}
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- private, short-lived link */}
          <img src={open} alt="" className="min-h-0 flex-1 touch-pinch-zoom object-contain" />
        </div>
      )}
    </>
  );
}

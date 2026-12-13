"use client";

import { Icon } from "@/components/icon";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MEDIA_BUCKET } from "./types";

// Files are private: each one gets a temporary link (valid for an hour),
// which only chat members can create.
const LINK_SECONDS = 60 * 60;
const links = new Map<string, { url: string; expires: number }>();

export function useMediaLink(path: string | null) {
  const [url, setUrl] = useState<string | null>(() => {
    const cached = path ? links.get(path) : undefined;
    return cached && cached.expires > Date.now() ? cached.url : null;
  });

  useEffect(() => {
    if (!path || url) return;
    let cancelled = false;
    createClient()
      .storage.from(MEDIA_BUCKET)
      .createSignedUrl(path, LINK_SECONDS)
      .then(({ data }) => {
        if (cancelled || !data) return;
        links.set(path, { url: data.signedUrl, expires: Date.now() + (LINK_SECONDS - 60) * 1000 });
        setUrl(data.signedUrl);
      });
    return () => {
      cancelled = true;
    };
  }, [path, url]);

  return url;
}

type ImageLabels = { alt: string; close: string; translating: string; title: string; noText: string };

/**
 * A photo in the chat. Tapping it opens it over the chat (with a close
 * button), together with a translation of any text written in it.
 */
export function ChatImage({
  path,
  labels,
  translate,
}: {
  path: string;
  labels: ImageLabels;
  translate: () => Promise<string | null>;
}) {
  const url = useMediaLink(path);
  const [open, setOpen] = useState(false);
  if (!url) return <div className="h-48 w-56 animate-pulse rounded-xl bg-surface" />;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="block">
        {/* eslint-disable-next-line @next/next/no-img-element -- private, temporary links */}
        <img src={url} alt={labels.alt} className="max-h-80 w-auto max-w-full rounded-xl" />
      </button>
      {open && (
        <ImageViewer url={url} labels={labels} translate={translate} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

function ImageViewer({
  url,
  labels,
  translate,
  onClose,
}: {
  url: string;
  labels: ImageLabels;
  translate: () => Promise<string | null>;
  onClose: () => void;
}) {
  // undefined = still working, null = failed, "" = no text to translate.
  const [translation, setTranslation] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    translate()
      .then((text) => !cancelled && setTranslation(text))
      .catch(() => !cancelled && setTranslation(null));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      cancelled = true;
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={labels.alt}
      className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white"
      onClick={onClose}
    >
      <div className="flex justify-end p-2">
        <button
          type="button"
          onClick={onClose}
          aria-label={labels.close}
          className="flex h-12 items-center gap-2 rounded-full bg-white/15 px-4 text-lg font-semibold"
        >
          <Icon name="close" lead />{labels.close}
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center px-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- private, temporary links */}
        <img
          src={url}
          alt={labels.alt}
          onClick={(e) => e.stopPropagation()}
          className="max-h-full max-w-full object-contain"
        />
      </div>
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[40%] overflow-y-auto bg-black/80 p-4"
      >
        {translation === undefined && <p className="animate-pulse text-sm text-white/80">{labels.translating}</p>}
        {translation === "" && <p className="text-sm text-white/70">{labels.noText}</p>}
        {translation && (
          <>
            <p className="mb-1 text-xs font-semibold text-white/70"><Icon name="languages" lead />{labels.title}</p>
            <p dir="auto" className="whitespace-pre-wrap break-words">{translation}</p>
          </>
        )}
      </div>
    </div>
  );
}

export function VoicePlayer({ path }: { path: string }) {
  const url = useMediaLink(path);
  if (!url) return <div className="h-10 w-56 animate-pulse rounded-full bg-surface" />;
  return <audio controls preload="metadata" src={url} className="h-10 w-60 max-w-full" />;
}

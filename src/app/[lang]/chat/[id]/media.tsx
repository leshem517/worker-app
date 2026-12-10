"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MEDIA_BUCKET } from "./types";

// Files are private: each one gets a temporary link (valid for an hour),
// which only chat members can create.
const LINK_SECONDS = 60 * 60;
const links = new Map<string, { url: string; expires: number }>();

function useMediaLink(path: string | null) {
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

export function ChatImage({ path, alt }: { path: string; alt: string }) {
  const url = useMediaLink(path);
  if (!url) return <div className="h-48 w-56 animate-pulse rounded-xl bg-surface" />;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element -- private, temporary links */}
      <img src={url} alt={alt} className="max-h-80 w-auto max-w-full rounded-xl" />
    </a>
  );
}

export function VoicePlayer({ path }: { path: string }) {
  const url = useMediaLink(path);
  if (!url) return <div className="h-10 w-56 animate-pulse rounded-full bg-surface" />;
  return <audio controls preload="metadata" src={url} className="h-10 w-60 max-w-full" />;
}

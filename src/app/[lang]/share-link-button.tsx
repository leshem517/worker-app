"use client";

import { Icon } from "@/components/icon";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Props = {
  lang: string;
  labels: { shareLink: string; linkCopied: string; shareText: string; error: string };
};

// Shares the personal link that lets a friend start a chat with you.
// On phones this opens the share sheet (WhatsApp, SMS…); on computers it copies the link.
export function ShareLinkButton({ lang, labels }: Props) {
  const [note, setNote] = useState<string | null>(null);

  async function share() {
    setNote(null);
    const { data: code, error } = await createClient().rpc("my_contact_code");
    if (error || !code) {
      setNote(labels.error);
      return;
    }
    // No language in the link: each friend opens it in their own language.
    const url = `${window.location.origin}/add/${code}`;
    // Only phones/tablets get the share sheet; on computers (e.g. Windows) the
    // share window has no "copy" option, so we just copy the link.
    const isTouch = window.matchMedia("(pointer: coarse)").matches;
    if (isTouch && navigator.share) {
      try {
        await navigator.share({ text: `${labels.shareText} ${url}` });
        return;
      } catch {
        // Share sheet closed — fall back to copying.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNote(labels.linkCopied);
    } catch {
      // Copy blocked by the browser: show the link so it can be copied by hand.
      setNote(url);
    }
  }

  return (
    <div className="flex flex-col gap-2" lang={lang}>
      <button
        type="button"
        onClick={share}
        className="flex min-h-12 items-center justify-center rounded-2xl bg-brand px-5 font-semibold text-white"
      >
        <Icon name="share" lead />{labels.shareLink}
      </button>
      {note && (
        <p role="status" className="text-sm text-muted">
          {note}
        </p>
      )}
    </div>
  );
}

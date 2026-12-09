"use client";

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
    if (navigator.share) {
      try {
        await navigator.share({ text: `${labels.shareText} ${url}` });
        return;
      } catch {
        // Share sheet closed — fall back to copying.
      }
    }
    await navigator.clipboard.writeText(url);
    setNote(labels.linkCopied);
  }

  return (
    <div className="flex flex-col items-center gap-2" lang={lang}>
      <button
        type="button"
        onClick={share}
        className="rounded-xl bg-brand px-5 py-3 font-semibold text-white"
      >
        {labels.shareLink}
      </button>
      {note && (
        <p role="status" className="text-sm text-muted">
          {note}
        </p>
      )}
    </div>
  );
}

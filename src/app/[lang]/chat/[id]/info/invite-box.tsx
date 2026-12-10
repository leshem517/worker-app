"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/client";

type Labels = {
  invite: string;
  inviteHint: string;
  copyLink: string;
  linkCopied: string;
  share: string;
  shareText: string;
  name: string;
};

// The invite link for a group or community, with a QR code to scan.
export function InviteBox({ conversationId, labels }: { conversationId: string; labels: Labels }) {
  const [url, setUrl] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // The share sheet only on phones; on computers the link is copied instead.
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: code, error } = await createClient().rpc("invite_code", {
        p_conversation: conversationId,
      });
      if (cancelled || error || !code) {
        if (error) console.error("invite code failed:", error.message);
        return;
      }
      // No language in the link: each person opens it in their own language.
      const link = `${window.location.origin}/join/${code}`;
      setUrl(link);
      setCanShare(!!navigator.share && window.matchMedia("(pointer: coarse)").matches);
      setQr(await QRCode.toDataURL(link, { width: 480, margin: 1 }));
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  async function copy() {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setNote(labels.linkCopied);
  }

  async function share() {
    if (!url) return;
    try {
      await navigator.share({ text: `${labels.shareText} ${labels.name} ${url}` });
    } catch {
      // Share sheet closed.
    }
  }

  return (
    <section className="flex flex-col items-center gap-3 border-t border-line px-4 py-6 text-center">
      <h2 className="text-lg font-semibold">{labels.invite}</h2>
      <p className="text-sm text-muted">{labels.inviteHint}</p>
      {qr ? (
        // eslint-disable-next-line @next/next/no-img-element -- generated on the device
        <img src={qr} alt="QR" width={240} height={240} className="rounded-xl bg-white p-2" />
      ) : (
        <div className="size-60 animate-pulse rounded-xl bg-surface" />
      )}
      {url && (
        <p dir="ltr" className="w-full break-all rounded-xl bg-surface px-3 py-2 text-sm">
          {url}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={copy}
          disabled={!url}
          className="min-h-12 rounded-2xl bg-brand px-5 font-semibold text-white disabled:opacity-50"
        >
          {labels.copyLink}
        </button>
        {canShare && (
          <button
            type="button"
            onClick={share}
            disabled={!url}
            className="min-h-12 rounded-2xl border-2 border-brand px-5 font-semibold text-brand disabled:opacity-50"
          >
            {labels.share}
          </button>
        )}
      </div>
      {note && (
        <p role="status" className="text-sm text-muted">
          {note}
        </p>
      )}
    </section>
  );
}

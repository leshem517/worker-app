"use client";

import { Icon } from "@/components/icon";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { DOC_BUCKET } from "@/lib/documents";
import { MEDIA_BUCKET } from "../../chat/[id]/types";
import { CHATS_OPEN } from "@/lib/features";
import type { Dictionary } from "@/i18n/dictionaries";

type Chat = { id: string; type: string; name: string | null; other_name: string | null };

// Send the document (photos/files and a short reminder) to someone:
// through the phone's share menu (WhatsApp, email ...) or into a chat here.
export function ShareDocument({
  files,
  text,
  fileName,
  t,
}: {
  files: string[];
  text: string;
  fileName: string;
  t: Dictionary["docs"];
}) {
  const [open, setOpen] = useState(false);
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function download() {
    const supabase = createClient();
    const out: { blob: Blob; pdf: boolean }[] = [];
    for (const path of files) {
      const { data } = await supabase.storage.from(DOC_BUCKET).download(path);
      if (data) out.push({ blob: data, pdf: path.toLowerCase().endsWith(".pdf") });
    }
    return out;
  }

  async function shareOut() {
    setBusy(true);
    setStatus(null);
    try {
      const blobs = await download();
      const asFiles = blobs.map(
        (b, i) =>
          new File([b.blob], `${fileName}-${i + 1}.${b.pdf ? "pdf" : "jpg"}`, {
            type: b.pdf ? "application/pdf" : "image/jpeg",
          }),
      );
      if (asFiles.length && navigator.canShare?.({ files: asFiles })) {
        await navigator.share({ files: asFiles, text });
      } else if (navigator.share) {
        await navigator.share({ text });
      } else {
        // Computer without a share menu: save the files and copy the text.
        for (const f of asFiles) {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(f);
          a.download = f.name;
          a.click();
        }
        await navigator.clipboard?.writeText(text);
      }
      setOpen(false);
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        console.error("share failed:", err);
        setStatus(t.error);
      }
    } finally {
      setBusy(false);
    }
  }

  async function loadChats() {
    const { data } = await createClient().rpc("my_conversations");
    setChats(((data ?? []) as Chat[]).filter((c) => c.type !== "community"));
  }

  async function sendToChat(chat: Chat) {
    setBusy(true);
    setStatus(t.sending);
    const supabase = createClient();
    try {
      const blobs = await download();
      let skippedPdf = false;
      for (const b of blobs) {
        if (b.pdf) {
          skippedPdf = true;
          continue;
        }
        const path = `${chat.id}/${crypto.randomUUID()}.jpg`;
        const up = await supabase.storage.from(MEDIA_BUCKET).upload(path, b.blob, { contentType: "image/jpeg" });
        if (up.error) throw up.error;
        const { error } = await supabase
          .from("messages")
          .insert({ conversation_id: chat.id, kind: "image", media_url: path });
        if (error) throw error;
      }
      const { error } = await supabase.from("messages").insert({ conversation_id: chat.id, kind: "text", body: text });
      if (error) throw error;
      setStatus(skippedPdf ? `${t.sent} · ${t.pdfNotInChat}` : t.sent);
    } catch (err) {
      console.error("send to chat failed:", err);
      setStatus(t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setChats(null);
          setStatus(null);
        }}
        className="min-h-12 rounded-2xl bg-brand font-semibold text-white shadow-soft"
      >
        <Icon name="share" lead />{t.share}
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40"
          onClick={(e) => e.target === e.currentTarget && !busy && setOpen(false)}
        >
          <div className="flex max-h-[80dvh] w-full max-w-md flex-col gap-2 overflow-y-auto rounded-t-3xl bg-background p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold"><Icon name="share" lead />{t.share}</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t.close}
                className="flex size-10 items-center justify-center rounded-full text-lg hover:bg-surface"
              >
                <Icon name="close" />
              </button>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={shareOut}
              className="flex min-h-14 items-center gap-3 rounded-2xl bg-surface px-4 text-start font-semibold disabled:opacity-50"
            >
              <span className="text-2xl"><Icon name="smartphone" /></span> {t.shareOut}
            </button>
            {CHATS_OPEN && <button
              type="button"
              disabled={busy}
              onClick={loadChats}
              className="flex min-h-14 items-center gap-3 rounded-2xl bg-surface px-4 text-start font-semibold disabled:opacity-50"
            >
              <span className="text-2xl"><Icon name="chat" /></span> {t.shareInApp}
            </button>}
            {chats && (
              <div className="flex flex-col gap-1 pt-1">
                <span className="text-sm text-muted">{chats.length ? t.chooseChat : t.noChats}</span>
                {chats.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={busy}
                    onClick={() => sendToChat(c)}
                    className="min-h-12 rounded-xl border border-line px-3 text-start font-medium disabled:opacity-50"
                  >
                    <bdi>{c.type === "direct" ? (c.other_name ?? "?") : (c.name ?? "?")}</bdi>
                  </button>
                ))}
              </div>
            )}
            {status && (
              <p role="status" className="rounded-xl bg-brand-soft p-3 text-sm">
                {status}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}

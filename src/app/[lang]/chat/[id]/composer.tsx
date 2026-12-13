"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { shrinkImage } from "@/lib/image";
import type { Dictionary } from "@/i18n/dictionaries";
import { addressFromPoint } from "../../my-info/addresses/actions";
import { MEDIA_BUCKET, MESSAGE_COLUMNS, type ChatMessage } from "./types";
import { transcribeVoice } from "./actions";

const MAX_RECORDING_SECONDS = 120;
const PHOTO_MAX_SIZE = 1600;
const FILE_MAX_BYTES = 10 * 1024 * 1024;
const DOCUMENT_TYPES =
  ".pdf,.doc,.docx,.xls,.xlsx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain";
const FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  txt: "text/plain",
};

// The audio formats browsers can record, best first (Chrome/Android: webm,
// iPhone: mp4).
const AUDIO_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
const EXTENSIONS: Record<string, string> = {
  "audio/webm": "webm",
  "audio/mp4": "m4a",
  "audio/ogg": "ogg",
};

// The phone's contact picker (Android Chrome). Not every browser has it.
type ContactsApi = { select(props: string[], opts: { multiple: boolean }): Promise<{ name?: string[]; tel?: string[] }[]> };

type Props = {
  lang: string;
  t: Dictionary["chats"];
  conversationId: string;
  onSent: (message: ChatMessage) => void;
  onTranscribed: (id: string, body: string) => void;
};

const icon = "size-6";
function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" className={icon} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" className={icon} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </svg>
  );
}
function SendIcon() {
  // Drawn pointing right; flipped for right-to-left languages.
  return (
    <svg viewBox="0 0 24 24" className={`${icon} rtl:-scale-x-100`} fill="currentColor" aria-hidden>
      <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" />
    </svg>
  );
}

/** The bottom bar: type a message, attach something, or record a voice message. */
export function Composer({ lang, t, conversationId, onSent, onTranscribed }: Props) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState<number | null>(null);
  const [menu, setMenu] = useState<"closed" | "open" | "contact">("closed");
  const [contactName, setContactName] = useState("");
  const [contactTel, setContactTel] = useState("");
  const galleryInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const sendWhenStopped = useRef(false);

  // Stop the microphone if the person leaves the chat while recording.
  useEffect(() => () => stopRecording(false), []);

  async function insertMessage(row: { kind: ChatMessage["kind"]; body?: string; media_url?: string }) {
    const { data, error } = await createClient()
      .from("messages")
      .insert({ conversation_id: conversationId, ...row })
      .select(MESSAGE_COLUMNS)
      .single();
    if (error || !data) {
      console.error("send failed:", error?.message);
      setError(t.sendError);
      return null;
    }
    const message = data as ChatMessage;
    onSent(message);
    return message;
  }

  async function upload(blob: Blob, extension: string, contentType: string) {
    const path = `${conversationId}/${crypto.randomUUID()}.${extension}`;
    const { error } = await createClient()
      .storage.from(MEDIA_BUCKET)
      .upload(path, blob, { contentType, upsert: false });
    if (error) {
      console.error("upload failed:", error.message);
      setError(t.uploadError);
      return null;
    }
    return path;
  }

  async function sendText(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true);
    setError(null);
    const sent = await insertMessage({ kind: "text", body });
    setBusy(false);
    if (sent) setDraft("");
  }

  async function sendPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    setMenu("closed");
    if (!file || busy) return;
    setBusy(true);
    setError(null);
    try {
      const small = await shrinkImage(file, PHOTO_MAX_SIZE);
      const path = await upload(small, "jpg", "image/jpeg");
      if (path) await insertMessage({ kind: "image", media_url: path });
    } catch (err) {
      console.error("photo failed:", err);
      setError(t.uploadError);
    }
    setBusy(false);
  }

  async function sendFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    setMenu("closed");
    if (!file || busy) return;
    setError(null);
    if (file.size > FILE_MAX_BYTES) {
      setError(t.fileTooBig);
      return;
    }
    const extension = (file.name.split(".").pop() ?? "").toLowerCase();
    const type = FILE_TYPES[extension];
    if (!type) {
      setError(t.uploadError);
      return;
    }
    setBusy(true);
    const path = await upload(file, extension, type);
    if (path) await insertMessage({ kind: "file", media_url: path, body: file.name.slice(0, 200) });
    setBusy(false);
  }

  function sendLocation() {
    setMenu("closed");
    setError(null);
    if (!navigator.geolocation) {
      setError(t.locationError);
      return;
    }
    setBusy(true);
    setStatus(t.locating);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const lat = Number(coords.latitude.toFixed(6));
        const lng = Number(coords.longitude.toFixed(6));
        const found = await addressFromPoint(lat, lng, lang).catch(() => null);
        const address = found ? [found.name, found.address].filter(Boolean).join(", ") : "";
        await insertMessage({ kind: "location", body: JSON.stringify({ lat, lng, address: address.slice(0, 300) }) });
        setStatus(null);
        setBusy(false);
      },
      () => {
        setStatus(null);
        setBusy(false);
        setError(t.locationError);
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function pickContact() {
    setError(null);
    const api = (navigator as Navigator & { contacts?: ContactsApi }).contacts;
    if (!api?.select) {
      // iPhone and computers: type the contact in by hand.
      setMenu("contact");
      return;
    }
    try {
      const [picked] = await api.select(["name", "tel"], { multiple: false });
      setMenu("closed");
      if (!picked) return;
      await sendContactCard(picked.name?.[0] ?? "", picked.tel?.[0] ?? "");
    } catch {
      setMenu("contact");
    }
  }

  async function sendContactCard(name: string, tel: string) {
    const cleanTel = tel.replace(/[^\d+\-\s()]/g, "").trim().slice(0, 30);
    const cleanName = name.trim().slice(0, 100) || cleanTel;
    if (!cleanTel) return;
    setBusy(true);
    const sent = await insertMessage({ kind: "contact", body: JSON.stringify({ name: cleanName, tel: cleanTel }) });
    setBusy(false);
    if (sent) {
      setContactName("");
      setContactTel("");
      setMenu("closed");
    }
  }

  async function startRecording() {
    if (busy || recorder.current) return;
    setError(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError(t.micDenied);
      return;
    }
    const mimeType = AUDIO_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    const started = Date.now();
    const timer = setInterval(() => {
      const seconds = Math.floor((Date.now() - started) / 1000);
      setRecordingSeconds(seconds);
      if (seconds >= MAX_RECORDING_SECONDS) stopRecording(true);
    }, 250);

    rec.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    rec.onstop = async () => {
      clearInterval(timer);
      stream.getTracks().forEach((track) => track.stop());
      recorder.current = null;
      setRecordingSeconds(null);
      if (!sendWhenStopped.current || chunks.length === 0) return;
      const type = (rec.mimeType || "audio/webm").split(";")[0];
      await sendVoice(new Blob(chunks, { type }), type);
    };

    recorder.current = rec;
    sendWhenStopped.current = false;
    setRecordingSeconds(0);
    rec.start();
  }

  function stopRecording(send: boolean) {
    const rec = recorder.current;
    if (!rec || rec.state === "inactive") return;
    sendWhenStopped.current = send;
    rec.stop();
  }

  async function sendVoice(audio: Blob, type: string) {
    setBusy(true);
    const path = await upload(audio, EXTENSIONS[type] ?? "webm", type);
    if (path) {
      const message = await insertMessage({ kind: "voice", media_url: path });
      // Turn the recording into text on the server; it then shows up for
      // everyone (and gets translated) through the live updates.
      if (message) {
        transcribeVoice(conversationId, message.id)
          .then((body) => {
            if (body !== null) onTranscribed(message.id, body);
          })
          .catch((err) => console.error("transcribe failed:", err));
      }
    }
    setBusy(false);
  }

  const recording = recordingSeconds !== null;
  const time = recording
    ? `${Math.floor(recordingSeconds / 60)}:${String(recordingSeconds % 60).padStart(2, "0")}`
    : "";
  const bar =
    "mx-5 mt-2.5 mb-(--chat-bottom) flex min-w-0 shrink-0 items-end gap-1 rounded-[1.6rem] border border-line bg-background p-1 shadow-soft";
  const options = [
    { emoji: "🖼️", label: t.gallery, tone: "bg-violet-100 dark:bg-violet-950", run: () => galleryInput.current?.click() },
    { emoji: "📷", label: t.camera, tone: "bg-pink-100 dark:bg-pink-950", run: () => cameraInput.current?.click() },
    { emoji: "📄", label: t.document, tone: "bg-blue-100 dark:bg-blue-950", run: () => fileInput.current?.click() },
    { emoji: "📍", label: t.location, tone: "bg-green-100 dark:bg-green-950", run: sendLocation },
    { emoji: "👤", label: t.contact, tone: "bg-amber-100 dark:bg-amber-950", run: pickContact },
  ];

  return (
    <>
      <input ref={galleryInput} type="file" accept="image/*" onChange={sendPhoto} className="hidden" />
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" onChange={sendPhoto} className="hidden" />
      <input ref={fileInput} type="file" accept={DOCUMENT_TYPES} onChange={sendFile} className="hidden" />

      {menu !== "closed" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.attach}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/30"
          onClick={(e) => e.target === e.currentTarget && setMenu("closed")}
        >
          <div className="mx-3 mb-[max(1rem,env(safe-area-inset-bottom))] w-full max-w-md rounded-3xl bg-background p-4 shadow-xl">
            {menu === "open" ? (
              <ul className="grid grid-cols-5 gap-1">
                {options.map((o) => (
                  <li key={o.label}>
                    <button
                      type="button"
                      onClick={o.run}
                      className="flex w-full flex-col items-center gap-1.5 rounded-2xl py-2 text-xs hover:bg-surface"
                    >
                      <span className={`flex size-12 items-center justify-center rounded-full text-2xl ${o.tone}`}>
                        {o.emoji}
                      </span>
                      {o.label}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  sendContactCard(contactName, contactTel);
                }}
              >
                <p className="font-semibold">👤 {t.contact}</p>
                <input
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder={t.contactName}
                  aria-label={t.contactName}
                  maxLength={100}
                  className="min-h-12 rounded-xl border-2 border-line bg-background px-3 outline-none focus:border-brand"
                />
                <input
                  value={contactTel}
                  onChange={(e) => setContactTel(e.target.value)}
                  placeholder={t.contactPhone}
                  aria-label={t.contactPhone}
                  type="tel"
                  dir="ltr"
                  maxLength={30}
                  required
                  className="min-h-12 rounded-xl border-2 border-line bg-background px-3 outline-none focus:border-brand"
                />
                <div className="flex gap-2">
                  <button type="button" onClick={() => setMenu("closed")} className="min-h-12 flex-1 rounded-xl border-2 border-line font-semibold">
                    {t.cancel}
                  </button>
                  <button type="submit" disabled={busy} className="min-h-12 flex-1 rounded-xl bg-brand font-semibold text-white disabled:opacity-50">
                    {t.sendContact}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {status && (
        <p role="status" className="mx-5 mt-2 text-center text-sm text-muted">
          {status}
        </p>
      )}

      {recording ? (
        <div className={`${bar} items-center`}>
          <button
            type="button"
            onClick={() => stopRecording(false)}
            className="h-10 shrink-0 rounded-full px-3 text-sm font-semibold text-muted hover:bg-surface"
          >
            {t.cancel}
          </button>
          <p className="flex min-w-0 flex-1 items-center justify-center gap-2 text-sm" role="status">
            <span className="size-2.5 animate-pulse rounded-full bg-red-500" aria-hidden />
            <span className="truncate">{t.recording}</span> <span dir="ltr">{time}</span>
          </p>
          <button
            type="button"
            onClick={() => stopRecording(true)}
            aria-label={t.stopAndSend}
            title={t.stopAndSend}
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-white"
          >
            <SendIcon />
          </button>
        </div>
      ) : (
        <form onSubmit={sendText} className={bar}>
          <button
            type="button"
            onClick={() => setMenu("open")}
            disabled={busy}
            aria-label={t.attach}
            title={t.attach}
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-brand hover:bg-surface disabled:opacity-40"
          >
            <PlusIcon />
          </button>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends on computers; Shift+Enter makes a new line.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder={t.placeholder}
            aria-label={t.placeholder}
            rows={1}
            maxLength={4000}
            dir="auto"
            className="max-h-32 min-h-10 w-0 min-w-0 flex-1 resize-none rounded-[1.25rem] bg-surface px-3.5 py-2 outline-none focus:ring-2 focus:ring-brand/40"
          />
          {draft.trim() ? (
            <button
              type="submit"
              // Keeps the keyboard open after sending.
              onMouseDown={(e) => e.preventDefault()}
              disabled={busy}
              aria-label={t.send}
              title={t.send}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-white disabled:opacity-50"
            >
              <SendIcon />
            </button>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              disabled={busy}
              aria-label={t.record}
              title={t.record}
              className="flex size-10 shrink-0 items-center justify-center rounded-full text-brand hover:bg-surface disabled:opacity-40"
            >
              <MicIcon />
            </button>
          )}
        </form>
      )}
      {error && (
        <p role="alert" className="mx-5 mb-3 shrink-0 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}
    </>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { shrinkImage } from "@/lib/image";
import type { Dictionary } from "@/i18n/dictionaries";
import { MEDIA_BUCKET, MESSAGE_COLUMNS, type ChatMessage } from "./types";
import { transcribeVoice } from "./actions";

const MAX_RECORDING_SECONDS = 120;
const PHOTO_MAX_SIZE = 1600;

// The audio formats browsers can record, best first (Chrome/Android: webm,
// iPhone: mp4).
const AUDIO_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
const EXTENSIONS: Record<string, string> = {
  "audio/webm": "webm",
  "audio/mp4": "m4a",
  "audio/ogg": "ogg",
};

type Props = {
  t: Dictionary["chats"];
  conversationId: string;
  onSent: (message: ChatMessage) => void;
  onTranscribed: (id: string, body: string) => void;
};

/** The bottom bar: type a message, send a photo, or record a voice message. */
export function Composer({ t, conversationId, onSent, onTranscribed }: Props) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState<number | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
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

  return (
    <>
      {recording ? (
        <div className="flex items-center gap-2 mx-3 mt-2 mb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.5rem))] rounded-[1.75rem] border border-line bg-background p-1.5 shadow-soft">
          <button
            type="button"
            onClick={() => stopRecording(false)}
            className="h-12 rounded-2xl border-2 border-line px-4 font-semibold"
          >
            {t.cancel}
          </button>
          <p className="flex flex-1 items-center justify-center gap-2" role="status">
            <span className="size-3 animate-pulse rounded-full bg-red-600" aria-hidden />
            {t.recording} <span dir="ltr">{time}</span>
          </p>
          <button
            type="button"
            onClick={() => stopRecording(true)}
            className="h-12 rounded-2xl bg-brand px-4 font-semibold text-white"
          >
            {t.stopAndSend}
          </button>
        </div>
      ) : (
        <form onSubmit={sendText} className="flex items-end gap-2 mx-3 mt-2 mb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.5rem))] rounded-[1.75rem] border border-line bg-background p-1.5 shadow-soft">
          <input
            ref={photoInput}
            type="file"
            accept="image/*"
            onChange={sendPhoto}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => photoInput.current?.click()}
            disabled={busy}
            aria-label={t.sendPhoto}
            title={t.sendPhoto}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xl disabled:opacity-50"
          >
            📷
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
            className="max-h-32 min-h-11 flex-1 resize-none rounded-3xl border-2 border-transparent bg-surface px-4 py-2 outline-none focus:border-brand"
          />
          {draft.trim() ? (
            <button
              type="submit"
              disabled={busy}
              className="h-11 shrink-0 rounded-full bg-brand px-5 font-semibold text-white shadow-soft disabled:opacity-50"
            >
              {t.send}
            </button>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              disabled={busy}
              aria-label={t.record}
              title={t.record}
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand text-xl text-white shadow-soft disabled:opacity-50"
            >
              🎤
            </button>
          )}
        </form>
      )}
      {error && (
        <p role="alert" className="bg-red-50 px-4 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}
    </>
  );
}

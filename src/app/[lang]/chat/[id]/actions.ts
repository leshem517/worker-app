"use server";

import { isLocale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { translateImageText, translateMessages } from "@/lib/translate";
import { transcribeAudio } from "@/lib/transcribe";

const UUID = /^[0-9a-f-]{36}$/i;
const MAX_IDS = 50;
const BATCH = 20;

export type TranslationMap = Record<string, { source: string | null; text: string | null }>;

/**
 * Makes sure the given messages have a translation into `lang`, translating
 * the missing ones once and saving them (so nobody pays for them twice).
 * Returns, for each message, its source language and the translated text
 * (text is null when no translation is needed).
 */
export async function ensureTranslations(
  conversationId: string,
  messageIds: string[],
  lang: string,
): Promise<TranslationMap> {
  if (!isLocale(lang) || !UUID.test(conversationId)) return {};
  const ids = [...new Set(messageIds)].filter((id) => UUID.test(id)).slice(0, MAX_IDS);
  if (ids.length === 0) return {};

  // Read with the user's own permissions: they only get messages they may see.
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return {};

  const { data: messages } = await supabase
    .from("messages")
    .select("id, kind, body, source_lang")
    .eq("conversation_id", conversationId)
    .in("id", ids);
  if (!messages?.length) return {};

  const { data: cached } = await supabase
    .from("translations")
    .select("message_id, text")
    .eq("lang", lang)
    .in("message_id", messages.map((m) => m.id));

  const result: TranslationMap = {};
  const cachedText = new Map((cached ?? []).map((t) => [t.message_id as string, t.text as string]));
  const pending: { id: string; text: string }[] = [];

  for (const m of messages) {
    const source = (m.source_lang as string | null) ?? null;
    if (cachedText.has(m.id)) {
      result[m.id] = { source, text: cachedText.get(m.id)! };
    } else if ((m.kind !== "text" && m.kind !== "voice") || !m.body || source === lang || source === "und") {
      // Photos have no text; a voice message is translated once it has a transcript.
      result[m.id] = { source, text: null };
    } else {
      pending.push({ id: m.id, text: m.body as string });
    }
  }
  if (pending.length === 0) return result;

  const admin = createAdminClient();
  for (let i = 0; i < pending.length; i += BATCH) {
    const translated = await translateMessages(pending.slice(i, i + BATCH), lang);
    const needed = translated.filter((t) => t.source !== lang && t.source !== "und");

    if (needed.length > 0) {
      const { error } = await admin.from("translations").upsert(
        needed.map((t) => ({ message_id: t.id, lang, text: t.text })),
        { onConflict: "message_id,lang", ignoreDuplicates: true },
      );
      if (error) console.error("save translations failed:", error.message);
    }
    // Remember each message's language, so later readers in that same
    // language skip the translation step.
    await Promise.all(
      translated.map((t) =>
        admin.from("messages").update({ source_lang: t.source }).eq("id", t.id).is("source_lang", null),
      ),
    );

    for (const t of translated) {
      const same = t.source === lang || t.source === "und";
      result[t.id] = { source: t.source, text: same ? null : t.text };
    }
  }
  return result;
}

// Anyone in the chat may ask for a missing transcript, but only after this
// long, so the sender (who asks right away) normally does it, and it's done once.
const OTHERS_WAIT_MS = 30_000;
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

/**
 * Writes down what was said in a voice message (in the language spoken) and
 * saves it as the message text, so it can be read and translated like any
 * other message. Returns the transcript ("" if nothing was said), or null.
 */
export async function transcribeVoice(
  conversationId: string,
  messageId: string,
): Promise<string | null> {
  if (!UUID.test(conversationId) || !UUID.test(messageId)) return null;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  // Read with the user's own permissions: only members get the message.
  const { data: m } = await supabase
    .from("messages")
    .select("id, kind, body, media_url, sender_id, created_at")
    .eq("conversation_id", conversationId)
    .eq("id", messageId)
    .maybeSingle();
  if (!m || m.kind !== "voice" || !m.media_url) return null;
  if (m.body !== null) return m.body as string;
  const mine = m.sender_id === auth.user.id;
  const age = Date.now() - new Date(m.created_at as string).getTime();
  if (!mine && age < OTHERS_WAIT_MS) return null;

  const admin = createAdminClient();
  const { data: audio, error } = await admin.storage
    .from("chat-media")
    .download(m.media_url as string);
  if (error || !audio || audio.size > MAX_AUDIO_BYTES) {
    console.error("transcribe: could not read the recording", error?.message);
    return null;
  }
  const fileName = (m.media_url as string).split("/").pop() ?? "voice.webm";
  const text = await transcribeAudio(audio, fileName);
  if (text === null) return null;

  const body = text.slice(0, 4000);
  const { error: saveError } = await admin
    .from("messages")
    .update({ body })
    .eq("id", messageId)
    .is("body", null)
    .is("deleted_at", null);
  if (saveError) console.error("transcribe: save failed", saveError.message);
  return body;
}

const IMAGE_TYPES = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;

/**
 * Translates the text in a photo into `lang` (done once and saved).
 * Returns the translation, "" if there's no text to translate, or null on failure.
 */
export async function translateImage(
  conversationId: string,
  messageId: string,
  lang: string,
): Promise<string | null> {
  if (!isLocale(lang) || !UUID.test(conversationId) || !UUID.test(messageId)) return null;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  // Read with the user's own permissions: only members get the message.
  const { data: m } = await supabase
    .from("messages")
    .select("id, kind, media_url")
    .eq("conversation_id", conversationId)
    .eq("id", messageId)
    .maybeSingle();
  if (!m || m.kind !== "image" || !m.media_url) return null;

  const { data: cached } = await supabase
    .from("translations")
    .select("text")
    .eq("message_id", messageId)
    .eq("lang", lang)
    .maybeSingle();
  if (cached) return cached.text as string;

  const path = m.media_url as string;
  const extension = path.split(".").pop()?.toLowerCase() ?? "";
  const mediaType = IMAGE_TYPES[extension as keyof typeof IMAGE_TYPES];
  if (!mediaType) return null;

  const admin = createAdminClient();
  const { data: file, error } = await admin.storage.from("chat-media").download(path);
  if (error || !file) {
    console.error("image translate: could not read the photo", error?.message);
    return null;
  }
  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const text = await translateImageText({ base64, mediaType }, lang);
  if (text === null) return null;

  // Saved even when empty, so the photo isn't sent for reading again.
  const { error: saveError } = await admin
    .from("translations")
    .upsert({ message_id: messageId, lang, text }, { onConflict: "message_id,lang", ignoreDuplicates: true });
  if (saveError) console.error("image translate: save failed", saveError.message);
  return text;
}

export type ChatMessage = {
  id: string;
  sender_id: string | null;
  kind: "text" | "voice" | "image" | "file" | "location" | "contact";
  body: string | null;
  source_lang: string | null;
  media_url: string | null;
  created_at: string;
  deleted_at: string | null;
  deleted_by: string | null;
  deleted_role: "sender" | "admin" | "staff" | null;
};

export const MESSAGE_COLUMNS = "id, sender_id, kind, body, source_lang, media_url, created_at, deleted_at, deleted_by, deleted_role";

export const MEDIA_BUCKET = "chat-media";

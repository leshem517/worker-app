"use server";

import { createClient } from "@/lib/supabase/server";
import { DOC_BUCKET } from "@/lib/documents";
import { readDocument, type DocumentReading } from "@/lib/read-document";

const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Reads a just-uploaded document photo or PDF (type, expiry date, number), so
 * the form can be filled in for the person. Only their own files can be read.
 */
const LANGUAGES: Record<string, string> = { en: "English", he: "Hebrew", hi: "Hindi", th: "Thai", si: "Sinhala" };

export async function readUploadedDocument(path: string, lang: string): Promise<DocumentReading | null> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId || typeof path !== "string" || !path.startsWith(`${userId}/`) || path.includes("..")) return null;

  // Downloaded with the person's own permissions: only their own folder.
  const { data: file, error } = await supabase.storage.from(DOC_BUCKET).download(path);
  if (error || !file || file.size > MAX_BYTES) {
    console.error("read document: could not download", error?.message);
    return null;
  }
  const pdf = path.toLowerCase().endsWith(".pdf");
  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  return readDocument({ base64, mediaType: pdf ? "application/pdf" : "image/jpeg" }, LANGUAGES[lang] ?? "English");
}

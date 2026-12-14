import { createClient } from "@/lib/supabase/client";

/** Saves a profile photo in my own folder and returns its address. */
export async function uploadAvatar(userId: string, photo: Blob): Promise<string> {
  const bucket = createClient().storage.from("avatars");
  const path = `${userId}/${Date.now()}.jpg`;
  const { error } = await bucket.upload(path, photo, { contentType: "image/jpeg" });
  if (error) throw new Error(error.message);
  return bucket.getPublicUrl(path).data.publicUrl;
}

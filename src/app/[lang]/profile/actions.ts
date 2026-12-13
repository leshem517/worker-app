"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const PAGE = 100;

// Erases everything inside a folder, including its sub-folders.
async function eraseFolder(admin: SupabaseClient, bucket: string, folder: string): Promise<void> {
  const files: string[] = [];
  const folders: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await admin.storage.from(bucket).list(folder, { limit: PAGE, offset });
    if (error) throw new Error(`list ${bucket}: ${error.message}`);
    // A sub-folder comes back as an entry without an id.
    for (const entry of data) (entry.id ? files : folders).push(`${folder}/${entry.name}`);
    if (data.length < PAGE) break;
  }
  for (let i = 0; i < files.length; i += PAGE) {
    const { error } = await admin.storage.from(bucket).remove(files.slice(i, i + PAGE));
    if (error) throw new Error(`remove ${bucket}: ${error.message}`);
  }
  for (const sub of folders) await eraseFolder(admin, bucket, sub);
}

/**
 * Deletes the signed-in person's account for good: profile, documents,
 * addresses, pay slips and their files. Messages they sent to others stay in
 * those chats without a name.
 */
export async function deleteAccount(): Promise<"ok" | "banned" | "error"> {
  const supabase = await createClient();
  // Ask the sign-in server itself (not just the saved sign-in) who this is.
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError || !data.user) return "error";
  const id = data.user.id;

  const admin = createAdminClient();
  try {
    // First, because it refuses for blocked people: staff handle those by hand,
    // so that deleting an account isn't a way around a block.
    const { data: emptyChats, error } = await admin.rpc("prepare_account_deletion", { p_user: id });
    if (error) {
      if (error.message.includes("banned")) return "banned";
      throw new Error(`prepare: ${error.message}`);
    }
    for (const chat of (emptyChats ?? []) as string[]) await eraseFolder(admin, "chat-media", chat);
    await eraseFolder(admin, "documents", id);
    await eraseFolder(admin, "avatars", id);

    const { error: deleteError } = await admin.auth.admin.deleteUser(id);
    if (deleteError) throw new Error(`delete: ${deleteError.message}`);
    return "ok";
  } catch (error) {
    console.error("deleteAccount failed:", error);
    return "error";
  }
}

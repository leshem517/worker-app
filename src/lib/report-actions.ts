"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { translateMessages } from "@/lib/translate";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Sends a report to the staff. The reason is translated into Hebrew for the
 * staff member. Returns true when the report was saved.
 */
export async function submitReport(
  targetType: "message" | "user",
  targetId: string,
  reason: string,
): Promise<boolean> {
  if (!["message", "user"].includes(targetType) || !UUID.test(targetId)) return false;
  const text = reason.trim().slice(0, 1000);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;

  // Saved with the person's own permissions: the rules check they can see what
  // they report, and limit how many reports they send.
  const { data, error } = await supabase
    .from("reports")
    .insert({ target_type: targetType, target_id: targetId, reason: text || null })
    .select("id")
    .single();
  if (error || !data) {
    console.error("report failed:", error?.message);
    return false;
  }

  if (text) {
    const [translated] = await translateMessages([{ id: data.id as string, text }], "he");
    const reasonHe = translated ? (translated.source === "he" ? text : translated.text) : null;
    if (reasonHe) {
      const { error: saveError } = await createAdminClient()
        .from("reports")
        .update({ reason_he: reasonHe })
        .eq("id", data.id);
      if (saveError) console.error("save report translation failed:", saveError.message);
    }
  }
  return true;
}

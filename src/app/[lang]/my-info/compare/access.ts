import "server-only";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { COMPARE_OPEN } from "@/lib/offers";

/** May this person see the comparison? Everyone once it's open, staff before. */
export async function canCompare(): Promise<boolean> {
  if (COMPARE_OPEN) return true;
  const { user } = await getCurrentUserAndProfile();
  if (!user) return false;
  const { data } = await (await createClient()).rpc("is_staff");
  return data === true;
}

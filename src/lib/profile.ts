import "server-only";
import { io } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type Profile = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  language: string;
  origin_country: string | null;
  home_city: string | null;
  work_city: string | null;
};

// The signed-in user and their profile (null if they haven't made one yet).
// Returns null for the user when nobody is signed in.
// Must be called inside a <Suspense> boundary.
export async function getCurrentUserAndProfile() {
  await io(); // reads the sign-in, so it runs per request
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { user: null, profile: null };

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_url, language, origin_country, home_city, work_city")
    .eq("id", user.id)
    .maybeSingle<Profile>();

  return { user, profile };
}

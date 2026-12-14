import "server-only";
import { cache } from "react";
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
  status_text: string | null;
};

// The signed-in user and their profile (null if they haven't made one yet).
// Returns null for the user when nobody is signed in.
// Must be called inside a <Suspense> boundary.
// Asked once per page load, however many parts of the page need it.
export const getCurrentUserAndProfile = cache(async () => {
  await io(); // reads the sign-in, so it runs per request
  const supabase = await createClient();
  // Checks the sign-in's signature here, without a trip to the sign-in server.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return { user: null, profile: null };
  const user = {
    id: claims.sub,
    email: (claims.email as string | undefined) || null,
    phone: (claims.phone as string | undefined) || null,
    user_metadata: (claims.user_metadata ?? {}) as Record<string, unknown>,
  };

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_url, language, origin_country, home_city, work_city, status_text")
    .eq("id", user.id)
    .maybeSingle<Profile>();

  return { user, profile };
});

import "server-only";
import { createClient } from "@supabase/supabase-js";

// Full-access database client, used only on the server for work that users
// must not be able to do themselves (writing translations).
// Never import this from a component that runs in the browser.
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("SUPABASE_SECRET_KEY is not set in .env.local");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

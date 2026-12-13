import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { LEGAL } from "@/lib/legal";
import { getCurrentUserAndProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { ConsentForm } from "./consent-form";

// Covers the app until a signed-in person accepts the current terms.
export async function ConsentGate({ lang, t }: { lang: Locale; t: Dictionary["consent"] }) {
  if (!LEGAL) return null;
  const { user } = await getCurrentUserAndProfile();
  if (!user) return null;
  const { data, error } = await (await createClient())
    .from("consents")
    .select("version")
    .eq("version", LEGAL.version)
    .maybeSingle();
  if (error) console.error("consent check failed:", error.message);
  if (data) return null;
  return <ConsentForm lang={lang} t={t} legal={LEGAL} />;
}

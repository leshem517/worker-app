"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton({ lang, label }: { lang: string; label: string }) {
  const router = useRouter();

  async function signOut() {
    await createClient().auth.signOut();
    router.replace(`/${lang}/login`);
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={signOut}
      className="rounded-xl border-2 border-line px-5 py-2 font-semibold"
    >
      {label}
    </button>
  );
}

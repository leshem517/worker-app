"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton({
  lang,
  className,
  children,
}: {
  lang: string;
  className: string;
  children: React.ReactNode;
}) {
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
      className={className}
    >
      {children}
    </button>
  );
}

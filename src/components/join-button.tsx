"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Props = {
  lang: string;
  // Join with an invite code, or join an open community found in search.
  how: { invite: string } | { community: string };
  labels: { join: string; joining: string; error: string };
  className?: string;
};

export function JoinButton({ lang, how, labels, className }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function join() {
    setBusy(true);
    setError(false);
    const supabase = createClient();
    let conversationId: string | null = null;
    if ("invite" in how) {
      const { data, error } = await supabase.rpc("join_by_invite", { p_code: how.invite });
      if (!error) conversationId = data as string;
      else console.error("join failed:", error.message);
    } else {
      const { error } = await supabase.rpc("join_public", { p_conversation: how.community });
      if (!error) conversationId = how.community;
      else console.error("join failed:", error.message);
    }
    if (!conversationId) {
      setError(true);
      setBusy(false);
      return;
    }
    router.push(`/${lang}/chat/${conversationId}`);
    // Ready again if the person comes back to this screen.
    setBusy(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={join}
        disabled={busy}
        className={
          className ?? "min-h-12 rounded-2xl bg-brand px-6 font-semibold text-white disabled:opacity-50"
        }
      >
        {busy ? labels.joining : labels.join}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {labels.error}
        </p>
      )}
    </>
  );
}

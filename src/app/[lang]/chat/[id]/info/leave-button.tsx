"use client";

import { Icon } from "@/components/icon";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Props = {
  lang: string;
  conversationId: string;
  userId: string;
  labels: { leave: string; confirm: string };
};

export function LeaveButton({ lang, conversationId, userId, labels }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function leave() {
    if (!window.confirm(labels.confirm)) return;
    setBusy(true);
    const { error } = await createClient()
      .from("members")
      .delete()
      .eq("conversation_id", conversationId)
      .eq("user_id", userId);
    if (error) {
      console.error("leave failed:", error.message);
      setBusy(false);
      return;
    }
    router.replace(`/${lang}`);
    // The app keeps this screen as it was; make it usable again on return.
    setBusy(false);
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={leave}
      disabled={busy}
      className="min-h-12 w-full rounded-2xl border-2 border-red-600 font-semibold text-red-700 disabled:opacity-50 dark:text-red-400"
    >
      <Icon name="leave" lead />{labels.leave}
    </button>
  );
}

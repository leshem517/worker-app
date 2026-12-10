"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { keepLive } from "@/lib/supabase/live";

// Refreshes the chat list whenever a new message arrives in any of my chats,
// and when the window comes back to the front (in case something was missed).
// The server only sends events for messages I'm allowed to see.
export function ChatListLive() {
  const router = useRouter();

  useEffect(() => {
    let first = true;
    return keepLive(
      createClient(),
      "chat-list",
      (channel) =>
        channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () =>
          router.refresh(),
        ),
      () => {
        // The list was just loaded on the first connection; refresh on later ones.
        if (!first) router.refresh();
        first = false;
      },
    );
  }, [router]);

  return null;
}

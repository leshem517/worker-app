"use client";

import { useDraft } from "@/lib/drafts";

/** In the chat list: "Draft: …" when a message was started, otherwise the last message. */
export function DraftPreview({
  userId,
  conversationId,
  label,
  children,
}: {
  userId: string;
  conversationId: string;
  label: string;
  children: React.ReactNode;
}) {
  const draft = useDraft(userId, conversationId).trim();
  if (!draft) return children;
  return (
    <>
      <span className="font-semibold text-red-700 dark:text-red-300">{label}:</span> <bdi>{draft}</bdi>
    </>
  );
}

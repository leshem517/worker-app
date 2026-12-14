"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import type { Dictionary } from "@/i18n/dictionaries";
import { createClient } from "@/lib/supabase/client";
import type { ChatMessage } from "./types";

type Reader = { user_id: string; joined_at: string; last_read_at: string | null };
export type Receipt = { read: number; heard: number; total: number };

/** Who has read my messages, and who has listened to my recordings. */
export function useReceipts(conversationId: string, myId: string, messages: ChatMessage[]) {
  const [readers, setReaders] = useState<Reader[]>([]);
  const [plays, setPlays] = useState<Record<string, string[]>>({});
  const latest = useRef(messages);
  useEffect(() => {
    latest.current = messages;
  }, [messages]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(() => {
    if (timer.current) return;
    timer.current = setTimeout(async () => {
      timer.current = null;
      const mine = latest.current.filter((m) => m.sender_id === myId && !m.deleted_at);
      if (mine.length === 0) return;
      const voices = mine.filter((m) => m.kind === "voice").map((m) => m.id);
      const supabase = createClient();
      const state = await supabase.rpc("read_state", { p_conversation: conversationId });
      if (!state.error) setReaders((state.data ?? []) as Reader[]);
      if (voices.length === 0) return;
      const heard = await supabase.from("voice_plays").select("message_id, user_id").in("message_id", voices);
      if (heard.error) return;
      const by: Record<string, string[]> = {};
      for (const p of heard.data as { message_id: string; user_id: string }[]) (by[p.message_id] ??= []).push(p.user_id);
      setPlays(by);
    }, 300);
  }, [conversationId, myId]);

  // After opening the chat, and after a message is added.
  useEffect(refresh, [refresh, messages.length]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    },
    [],
  );

  function receiptOf(m: ChatMessage): Receipt {
    const sent = Date.parse(m.created_at);
    // People who joined later aren't expected to have read this message.
    const audience = readers.filter((r) => Date.parse(r.joined_at) <= sent);
    return {
      total: audience.length,
      read: audience.filter((r) => r.last_read_at && Date.parse(r.last_read_at) >= sent).length,
      heard: audience.filter((r) => plays[m.id]?.includes(r.user_id)).length,
    };
  }

  return { receiptOf, refresh };
}

/** One check = sent, two = read by everyone, headphones = recording listened to. */
export function ReceiptMark({ receipt, t }: { receipt: Receipt; t: Dictionary["chats"] }) {
  const { total, read, heard } = receipt;
  const [name, label, strong] =
    total > 0 && heard === total
      ? (["heard", t.receiptHeard, true] as const)
      : total > 0 && read === total
        ? (["checks", t.receiptRead, true] as const)
        : (["check", t.receiptSent, false] as const);
  return (
    <span role="img" aria-label={label} title={label} className={`text-sm leading-none ${strong ? "text-brand" : ""}`}>
      <Icon name={name} />
    </span>
  );
}

/** The same in words, for the message's menu. */
export function ReceiptText({ m, receipt, t }: { m: ChatMessage; receipt: Receipt; t: Dictionary["chats"] }) {
  const { total, read, heard } = receipt;
  const fill = (s: string, n: number) => s.replace("{n}", String(n)).replace("{total}", String(total));
  return (
    <div className="flex flex-col gap-1 px-4 py-2 text-sm text-muted">
      <p>
        <Icon name={read ? "checks" : "check"} lead className={read ? "text-brand" : ""} />
        {total > 1 ? fill(t.readBy, read) : read ? t.receiptRead : t.receiptSent}
      </p>
      {m.kind === "voice" && (total > 1 || heard > 0) && (
        <p>
          <Icon name="heard" lead className={heard ? "text-brand" : ""} />
          {total > 1 ? fill(t.heardBy, heard) : t.receiptHeard}
        </p>
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatMessageTime } from "@/lib/format";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";

export type ChatMessage = {
  id: string;
  sender_id: string | null;
  kind: "text" | "voice" | "image";
  body: string | null;
  media_url: string | null;
  created_at: string;
};

type Props = {
  lang: Locale;
  t: Dictionary["chats"];
  conversationId: string;
  myId: string;
  isGroup: boolean;
  people: Record<string, { name: string; avatar: string | null }>;
  initialMessages: ChatMessage[];
};

const COLUMNS = "id, sender_id, kind, body, media_url, created_at";

export function ChatRoom({ lang, t, conversationId, myId, isGroup, people, initialMessages }: Props) {
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  function add(message: ChatMessage) {
    setMessages((current) =>
      current.some((m) => m.id === message.id) ? current : [...current, message],
    );
  }

  // Mark the chat as read (removes the "unread" dot in the chat list).
  async function markRead() {
    await createClient()
      .from("members")
      .update({ last_read_at: new Date().toISOString() })
      .eq("conversation_id", conversationId)
      .eq("user_id", myId);
  }

  // Live updates: new messages appear without refreshing the page.
  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    markRead();
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);
      channel = supabase
        .channel(`chat:${conversationId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "messages",
            filter: `conversation_id=eq.${conversationId}`,
          },
          (payload) => {
            add(payload.new as ChatMessage);
            markRead();
          },
        )
        .subscribe();
    })();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per chat
  }, [conversationId]);

  // Keep the newest message in view.
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    const { data, error } = await createClient()
      .from("messages")
      .insert({ conversation_id: conversationId, kind: "text", body, source_lang: lang })
      .select(COLUMNS)
      .single();
    setSending(false);
    if (error || !data) {
      console.error("send failed:", error?.message);
      setError(t.sendError);
      return;
    }
    setDraft("");
    add(data as ChatMessage);
  }

  return (
    <>
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto bg-surface px-3 py-4">
        {messages.length === 0 && (
          <p className="m-auto text-muted">{t.noMessages}</p>
        )}
        {messages.map((m, i) => {
          const mine = m.sender_id === myId;
          const showName =
            isGroup && !mine && messages[i - 1]?.sender_id !== m.sender_id;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-3 py-2 shadow-sm ${
                  mine ? "bg-brand text-white" : "bg-background"
                }`}
              >
                {showName && (
                  <bdi className="block text-xs font-semibold text-brand">
                    {(m.sender_id && people[m.sender_id]?.name) || "?"}
                  </bdi>
                )}
                <p dir="auto" className="whitespace-pre-wrap break-words">
                  {m.kind === "text" ? m.body : m.kind === "image" ? `📷 ${t.photo}` : `🎤 ${t.voice}`}
                </p>
                <p className={`text-end text-[11px] ${mine ? "text-white/80" : "text-muted"}`}>
                  {formatMessageTime(m.created_at, lang)}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>

      <form onSubmit={send} className="flex items-end gap-2 border-t border-line bg-background p-2">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends on computers; Shift+Enter makes a new line.
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder={t.placeholder}
          aria-label={t.placeholder}
          rows={1}
          maxLength={4000}
          dir="auto"
          className="max-h-32 min-h-12 flex-1 resize-none rounded-2xl border-2 border-line bg-background px-4 py-2.5 outline-none focus:border-brand"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="h-12 shrink-0 rounded-2xl bg-brand px-4 font-semibold text-white disabled:opacity-50"
        >
          {t.send}
        </button>
      </form>
      {error && (
        <p role="alert" className="bg-red-50 px-4 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}
    </>
  );
}

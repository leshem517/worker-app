"use client";

import { Icon } from "@/components/icon";
import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { createClient } from "@/lib/supabase/client";
import { keepLive } from "@/lib/supabase/live";
import { Linkify } from "@/components/linkify";
import { ReportDialog } from "@/components/safety";
import { formatDayLabel, formatMessageTime, sameDay } from "@/lib/format";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { ensureTranslations, transcribeVoice, translateImage, type TranslationMap } from "./actions";
import { Composer } from "./composer";
import { ChatImage, VoicePlayer } from "./media";
import { ContactCard, FileCard, LocationCard } from "./attachments";
import { ReceiptMark, ReceiptText, useReceipts } from "./receipts";
import { MESSAGE_COLUMNS, type ChatMessage } from "./types";

export type { ChatMessage } from "./types";

type Props = {
  // The top of the screen: who this chat is with.
  back: React.ReactNode;
  title: string;
  picture: string | null;
  infoHref: string | null;
  subtitle: React.ReactNode;
  menu: React.ReactNode;
  lang: Locale;
  t: Dictionary["chats"];
  conversationId: string;
  myId: string;
  isGroup: boolean;
  people: Record<string, { name: string; avatar: string | null }>;
  initialMessages: ChatMessage[];
  initialTranslations: TranslationMap;
  isAdmin: boolean;
  s: Dictionary["safety"];
  blocked: boolean;
  initialAdminsOnly: boolean;
  initialPinned: ChatMessage | null;
  g: { pin: string; unpin: string; pinned: string; photo: string; voice: string; adminsOnlyNotice: string };
};

const BILINGUAL_KEY = "chat-bilingual";
// A recording whose text hasn't arrived after this long is asked for again.
const TRANSCRIPT_RETRY_MS = 30_000;
// In bigger groups, read marks update when the chat is opened, not live.
const LIVE_READ_MARKS_MAX = 30;

export function ChatRoom({
  back,
  title,
  picture,
  infoHref,
  subtitle,
  menu,
  lang,
  t,
  conversationId,
  myId,
  isGroup,
  people,
  initialMessages,
  initialTranslations,
  isAdmin,
  s,
  blocked,
  initialAdminsOnly,
  initialPinned,
  g,
}: Props) {
  // Group settings, kept up to date live when an admin changes them.
  const [adminsOnly, setAdminsOnly] = useState(initialAdminsOnly);
  const [pinned, setPinned] = useState<ChatMessage | null>(initialPinned);
  const pinnedIdRef = useRef<string | null>(initialPinned?.id ?? null);
  // The message being reported, if any.
  const [reporting, setReporting] = useState<string | null>(null);
  // The message whose "more" menu is open, if any.
  const [menuFor, setMenuFor] = useState<ChatMessage | null>(null);
  const [messages, setMessages] = useState(initialMessages);
  const [translations, setTranslations] = useState<TranslationMap>(initialTranslations);
  // Messages whose original the reader chose to see instead of the translation.
  const [showingOriginal, setShowingOriginal] = useState<Set<string>>(new Set());
  // "Both languages": show the translation and the original together.
  const [bilingual, setBilingual] = useState(false);
  const requested = useRef(new Set<string>(Object.keys(initialTranslations)));
  const transcriptAsked = useRef(new Set<string>());
  const list = useRef<HTMLDivElement>(null);
  // Is the reader at the newest message (and not reading older ones)?
  const atEnd = useRef(true);

  const { receiptOf, refresh: refreshReceipts } = useReceipts(conversationId, myId, messages);
  const liveChannel = useRef<RealtimeChannel | null>(null);
  const played = useRef(new Set<string>());

  // Always the latest list, for code that runs outside of rendering.
  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  function add(message: ChatMessage) {
    setMessages((current) => {
      if (current.some((m) => m.id === message.id)) return current;
      const next = [...current, message];
      // Messages fetched after a reconnect may arrive out of order.
      if (current.length && current[current.length - 1].created_at > message.created_at) {
        next.sort((a, b) => a.created_at.localeCompare(b.created_at));
      }
      return next;
    });
  }

  function update(id: string, changes: Partial<ChatMessage>) {
    setMessages((current) => current.map((m) => (m.id === id ? { ...m, ...changes } : m)));
  }

  // Show the pinned message (fetching it if it isn't loaded).
  async function showPinned(id: string | null) {
    if (id === pinnedIdRef.current) return;
    pinnedIdRef.current = id;
    if (!id) {
      setPinned(null);
      return;
    }
    const loaded = messagesRef.current.find((m) => m.id === id);
    if (loaded) {
      setPinned(loaded);
      return;
    }
    const { data } = await createClient().from("messages").select(MESSAGE_COLUMNS).eq("id", id).maybeSingle();
    if (pinnedIdRef.current === id) setPinned((data as ChatMessage | null) ?? null);
  }

  // Admins pin a message for everyone (or take the pin off).
  async function setPin(id: string | null) {
    const { error } = await createClient()
      .from("conversations")
      .update({ pinned_message_id: id })
      .eq("id", conversationId);
    if (error) console.error("pin failed:", error.message);
    else showPinned(id);
  }

  async function deleteMessage(m: ChatMessage, forEveryone: boolean) {
    if (forEveryone && !window.confirm(t.deleteConfirm)) return;
    setMenuFor(null);
    const { error } = await createClient().rpc("delete_message", {
      p_message: m.id,
      p_for_everyone: forEveryone,
    });
    if (error) {
      console.error("delete failed:", error.message);
      return;
    }
    if (forEveryone) {
      update(m.id, {
        body: null,
        media_url: null,
        deleted_at: new Date().toISOString(),
        deleted_by: myId,
        deleted_role: m.sender_id === myId ? "sender" : "admin",
      });
      if (pinned?.id === m.id) showPinned(null);
    } else {
      setMessages((current) => current.filter((x) => x.id !== m.id));
    }
  }

  function deletedText(m: ChatMessage) {
    const who = (m.deleted_by && people[m.deleted_by]?.name) || "?";
    if (m.deleted_role === "staff") return t.deletedByStaff;
    if (m.deleted_by === myId) return t.deletedByMe;
    if (m.deleted_role === "admin") return t.deletedByAdmin.replace("{name}", who);
    return t.deletedBySender.replace("{name}", who);
  }

  function jumpTo(id: string) {
    const box = list.current;
    const target = document.getElementById(`msg-${id}`);
    if (!box || !target) return;
    const offset = target.getBoundingClientRect().top - box.getBoundingClientRect().top;
    box.scrollTo({ top: box.scrollTop + offset - box.clientHeight / 3, behavior: "smooth" });
  }

  // Mark the chat as read (removes the "unread" dot in the chat list).
  // Only when the chat is really in front of the reader.
  async function markRead() {
    if (document.visibilityState !== "visible") return;
    const { error } = await createClient().rpc("mark_read", { p_conversation: conversationId });
    if (!error) tellOthers();
  }

  // A nudge with nothing in it: the others then ask the server what changed.
  function tellOthers() {
    const channel = liveChannel.current;
    if (channel?.state !== "joined" || Object.keys(people).length > LIVE_READ_MARKS_MAX) return;
    channel.send({ type: "broadcast", event: "read", payload: {} });
  }

  // I pressed play on someone's recording.
  async function markPlayed(id: string) {
    if (played.current.has(id)) return;
    played.current.add(id);
    const { error } = await createClient().rpc("mark_played", { p_message: id });
    if (error) played.current.delete(id);
    else tellOthers();
  }

  // Live updates: new messages appear without refreshing the page, and a
  // recording's text appears when it's ready. After the connection comes back
  // (e.g. the phone was asleep), fetch whatever was missed.
  useEffect(() => {
    const supabase = createClient();
    const filter = `conversation_id=eq.${conversationId}`;

    async function catchUp() {
      const current = messagesRef.current;
      const since = current.length ? current[current.length - 1].created_at : new Date(0).toISOString();
      const { data: missed } = await supabase
        .from("messages")
        .select(MESSAGE_COLUMNS)
        .eq("conversation_id", conversationId)
        .gt("created_at", since)
        .order("created_at")
        .limit(100);
      (missed ?? []).forEach((m) => add(m as ChatMessage));
      markRead();
      refreshReceipts();

      // Recordings whose text may have arrived while we weren't listening.
      const waiting = current.filter((m) => m.kind === "voice" && m.body === null && !m.deleted_at).map((m) => m.id);
      if (waiting.length) {
        const { data: done } = await supabase
          .from("messages")
          .select("id, body, source_lang")
          .in("id", waiting);
        (done ?? []).forEach((m) => {
          if (m.body !== null) update(m.id as string, { body: m.body as string, source_lang: m.source_lang as string | null });
        });
      }
    }

    // Settings may have changed while we weren't listening.
    async function catchUpSettings() {
      const { data: c } = await supabase
        .from("conversations")
        .select("admins_only_post, pinned_message_id")
        .eq("id", conversationId)
        .maybeSingle();
      if (!c) return;
      setAdminsOnly(c.admins_only_post as boolean);
      showPinned(c.pinned_message_id as string | null);
    }

    markRead();
    return keepLive(
      supabase,
      `chat:${conversationId}`,
      (channel) => {
        liveChannel.current = channel;
        return channel
          .on("broadcast", { event: "read" }, refreshReceipts)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter }, (payload) => {
            add(payload.new as ChatMessage);
            markRead();
          })
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter }, (payload) => {
            const changed = payload.new as ChatMessage;
            update(changed.id, {
              body: changed.body,
              source_lang: changed.source_lang,
              media_url: changed.media_url,
              deleted_at: changed.deleted_at,
              deleted_by: changed.deleted_by,
              deleted_role: changed.deleted_role,
            });
          })
          .on(
            "postgres_changes",
            { event: "UPDATE", schema: "public", table: "conversations", filter: `id=eq.${conversationId}` },
            (payload) => {
              const c = payload.new as { admins_only_post: boolean; pinned_message_id: string | null };
              setAdminsOnly(c.admins_only_post);
              showPinned(c.pinned_message_id);
            },
          );
      },
      () => {
        catchUp();
        catchUpSettings();
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per chat
  }, [conversationId]);

  // Remember the "both languages" choice on this device.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the saved choice once
    setBilingual(localStorage.getItem(BILINGUAL_KEY) === "1");
  }, []);

  function toggleBilingual() {
    const next = !bilingual;
    localStorage.setItem(BILINGUAL_KEY, next ? "1" : "0");
    setBilingual(next);
  }

  // Other people's messages with text (typed, or a recording's transcript)
  // that have no translation into my language yet.
  const needsTranslation = (m: ChatMessage) =>
    m.sender_id !== myId &&
    !m.deleted_at &&
    (m.kind === "text" || m.kind === "voice") &&
    !!m.body &&
    m.source_lang !== lang &&
    !(m.id in translations);

  // Ask the server to translate them (new ones arrive live). Each message is
  // asked for once; the server saves translations, so nobody pays twice.
  useEffect(() => {
    const ids = messages
      .filter((m) => needsTranslation(m) && !requested.current.has(m.id))
      .map((m) => m.id);
    if (ids.length === 0) return;
    ids.forEach((id) => requested.current.add(id));
    const giveUp = (list: string[]) =>
      Object.fromEntries(list.map((id) => [id, { source: null, text: null }]));
    ensureTranslations(conversationId, ids, lang)
      .then((found) => {
        // Messages the server couldn't translate show the original.
        const missing = ids.filter((id) => !(id in found));
        setTranslations((current) => ({ ...current, ...giveUp(missing), ...found }));
      })
      .catch((err) => {
        console.error("translation failed:", err);
        setTranslations((current) => ({ ...current, ...giveUp(ids) }));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run when messages change
  }, [messages]);

  // Old recordings that never got their text (e.g. the sender closed the
  // app): ask once more.
  useEffect(() => {
    const now = Date.now();
    for (const m of messages) {
      if (m.kind !== "voice" || m.body !== null || m.deleted_at || transcriptAsked.current.has(m.id)) continue;
      if (now - new Date(m.created_at).getTime() < TRANSCRIPT_RETRY_MS) continue;
      transcriptAsked.current.add(m.id);
      transcribeVoice(conversationId, m.id)
        .then((body) => {
          if (body !== null) update(m.id, { body });
        })
        .catch((err) => console.error("transcribe failed:", err));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run when messages change
  }, [messages]);

  function toggleOriginal(id: string) {
    setShowingOriginal((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const imageLabels = {
    alt: t.photoAlt,
    show: t.showPhoto,
    close: t.close,
    translating: t.imageTranslating,
    title: t.imageTranslation,
    noText: t.imageNoText,
  };

  const cardLabels = {
    openFile: t.openFile,
    waze: t.waze,
    maps: t.maps,
    call: t.call,
    myLocation: t.myLocation,
    whatsapp: t.whatsapp,
  };

  // Keep the newest message in view. Only the list itself scrolls: asking the
  // phone to "scroll into view" moves the whole screen when the keyboard is
  // open, and pushes the typing bar out of sight.
  function scrollToEnd() {
    const box = list.current;
    if (box) box.scrollTop = box.scrollHeight;
  }
  useEffect(() => {
    atEnd.current = true;
    scrollToEnd();
  }, [messages.length]);

  // The keyboard opened, or a photo finished loading: stay at the end.
  useEffect(() => {
    const box = list.current;
    if (!box) return;
    const observer = new ResizeObserver(() => {
      if (atEnd.current) scrollToEnd();
    });
    observer.observe(box);
    if (box.firstElementChild) observer.observe(box.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <header className="relative z-10 mx-5 mt-[max(0.75rem,env(safe-area-inset-top))] mb-2.5 flex shrink-0 items-center gap-2 rounded-[2rem] bg-background/65 px-2 py-2 shadow-soft backdrop-blur-xl">
        {back}
        <span className="shrink-0 bg-fan rounded-full p-[3px]">
          <Avatar url={picture} name={title} size={46} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          {infoHref ? (
            <Link href={infoHref} className="max-w-full truncate text-lg leading-tight font-bold">
              <bdi>{title}</bdi>
            </Link>
          ) : (
            <h1 className="max-w-full truncate text-lg leading-tight font-bold">
              <bdi>{title}</bdi>
            </h1>
          )}
          <div className="flex max-w-full items-center gap-2">
            <button
              type="button"
              onClick={toggleBilingual}
              aria-pressed={bilingual}
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs leading-none font-semibold ${
                bilingual ? "bg-(--brand) text-background" : "bg-brand-soft text-brand"
              }`}
            >
              <Icon name="languages" lead />{t.bilingual}
            </button>
            {subtitle}
          </div>
        </div>
        {menu}
      </header>
      {pinned && (
        <div className="mx-5 mb-2.5 flex shrink-0 items-center gap-2 rounded-2xl border border-line bg-background px-3 py-2 shadow-soft">
          <button
            type="button"
            onClick={() => jumpTo(pinned.id)}
            className="flex min-w-0 flex-1 flex-col items-start text-start"
          >
            <span className="text-xs font-semibold text-brand"><Icon name="tack" lead />{g.pinned}</span>
            <span dir="auto" className="w-full truncate text-sm">
              {pinned.kind === "image"
                ? <><Icon name="camera" lead />{g.photo}</>
                : pinned.kind === "location"
                  ? <><Icon name="pin" lead />{t.location}</>
                  : pinned.kind === "contact"
                    ? <><Icon name="user" lead />{t.contact}</>
                    : pinned.kind === "file"
                      ? <><Icon name="file" lead />{pinned.body ?? t.document}</>
                : pinned.kind === "voice" && !pinned.body
                  ? <><Icon name="mic" lead />{g.voice}</>
                  : (pinned.sender_id !== myId && translations[pinned.id]?.text) || pinned.body}
            </span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setPin(null)}
              aria-label={g.unpin}
              title={g.unpin}
              className="rounded-full p-2 text-muted hover:bg-surface"
            >
              <Icon name="close" />
            </button>
          )}
        </div>
      )}
      <div
        ref={list}
        onScroll={(e) => {
          const box = e.currentTarget;
          atEnd.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
        }}
        className="chat-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="flex min-h-full flex-col px-5 py-4">
        {messages.length === 0 && (
          <p className="m-auto text-muted">{t.noMessages}</p>
        )}
        {messages.map((m, i) => {
          const mine = m.sender_id === myId;
          const prev = messages[i - 1];
          const newDay = !prev || !sameDay(prev.created_at, m.created_at);
          // Messages in a row from the same person sit closer together.
          const sameSender = !newDay && prev?.sender_id === m.sender_id;
          const showName = isGroup && !mine && !sameSender;
          return (
            <div key={m.id} className={sameSender ? "mt-1" : "mt-3"}>
            {newDay && (
              <div className="sticky top-0 z-[1] my-2 flex justify-center">
                <span className="rounded-full bg-background/70 px-3 py-1 text-xs font-medium text-muted backdrop-blur-md">
                  {formatDayLabel(m.created_at, lang)}
                </span>
              </div>
            )}
            <div id={`msg-${m.id}`} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-[1.4rem] px-4 py-2.5 shadow-bubble ${
                  mine ? "bubble-mine rounded-ee-lg" : "rounded-es-lg bg-bubble-other"
                }`}
              >
                {showName && (
                  <bdi className="block text-xs font-semibold text-brand">
                    {m.sender_id ? people[m.sender_id]?.name || "?" : t.deletedUser}
                  </bdi>
                )}
                {m.deleted_at && (
                  <p className={`italic ${mine ? "text-foreground/60" : "text-muted"}`}><Icon name="ban" lead />{deletedText(m)}</p>
                )}
                {m.kind === "image" && m.media_url && (
                  <ChatImage
                    path={m.media_url}
                    mine={mine}
                    labels={imageLabels}
                    translate={() => translateImage(conversationId, m.id, lang)}
                  />
                )}
                {m.kind === "voice" && m.media_url && (
                  <VoicePlayer path={m.media_url} onPlay={mine ? undefined : () => markPlayed(m.id)} />
                )}
                {!m.deleted_at && m.kind === "file" && m.media_url && (
                  <FileCard path={m.media_url} name={m.body} mine={mine} l={cardLabels} />
                )}
                {!m.deleted_at && m.kind === "location" && <LocationCard body={m.body} mine={mine} l={cardLabels} />}
                {!m.deleted_at && m.kind === "contact" && <ContactCard body={m.body} mine={mine} l={cardLabels} />}
                {!m.deleted_at && <MessageText
                  m={m}
                  mine={mine}
                  t={t}
                  translation={translations[m.id]?.text ?? null}
                  pending={needsTranslation(m)}
                  bilingual={bilingual}
                  showOriginal={showingOriginal.has(m.id)}
                  onToggle={() => toggleOriginal(m.id)}
                />}
                <p
                  className={`flex items-center justify-end gap-2 text-[11px] ${mine ? "text-foreground/60" : "text-muted"}`}
                >
                  <button
                    type="button"
                    onClick={() => setMenuFor(m)}
                    aria-label={t.messageOptions}
                    title={t.messageOptions}
                    className="px-1 text-sm leading-none opacity-60 hover:opacity-100"
                  >
                    {pinned?.id === m.id ? <Icon name="tack" /> : <Icon name="more" />}
                  </button>
                  <span className="flex items-center gap-1">
                    {formatMessageTime(m.created_at, lang)}
                    {mine && !m.deleted_at && <ReceiptMark receipt={receiptOf(m)} t={t} />}
                  </span>
                </p>
              </div>
            </div>
            </div>
          );
        })}
        </div>
      </div>

      {menuFor && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.messageOptions}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center"
          onClick={(e) => e.target === e.currentTarget && setMenuFor(null)}
        >
          <div className="flex w-full max-w-sm flex-col gap-2 rounded-t-2xl bg-background p-4 shadow-xl sm:rounded-2xl">
            {menuFor.sender_id === myId && !menuFor.deleted_at && (
              <ReceiptText m={menuFor} receipt={receiptOf(menuFor)} t={t} />
            )}
            {isAdmin && !menuFor.deleted_at && (
              <button
                type="button"
                onClick={() => {
                  setPin(pinned?.id === menuFor.id ? null : menuFor.id);
                  setMenuFor(null);
                }}
                className="min-h-12 rounded-xl border border-line text-start px-4"
              >
                <Icon name="tack" lead />{pinned?.id === menuFor.id ? g.unpin : g.pin}
              </button>
            )}
            {menuFor.sender_id !== myId && !menuFor.deleted_at && (
              <button
                type="button"
                onClick={() => {
                  setReporting(menuFor.id);
                  setMenuFor(null);
                }}
                className="min-h-12 rounded-xl border border-line text-start px-4"
              >
                <Icon name="flag" lead />{s.reportMessage}
              </button>
            )}
            <button
              type="button"
              onClick={() => deleteMessage(menuFor, false)}
              className="min-h-12 rounded-xl border border-line text-start px-4"
            >
              <Icon name="trash" lead />{t.deleteForMe}
            </button>
            {!menuFor.deleted_at && (menuFor.sender_id === myId || (isAdmin && isGroup)) && (
              <button
                type="button"
                onClick={() => deleteMessage(menuFor, true)}
                className="min-h-12 rounded-xl border-2 border-red-300 text-start px-4 text-red-700 dark:text-red-300"
              >
                <Icon name="trash" lead />{t.deleteForEveryone}
              </button>
            )}
            <button
              type="button"
              onClick={() => setMenuFor(null)}
              className="min-h-12 rounded-xl text-muted"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}
      {reporting && (
        <ReportDialog
          target={{ type: "message", id: reporting }}
          title={s.reportMessage}
          t={s}
          onClose={() => setReporting(null)}
        />
      )}
      {blocked ? (
        <p className="mx-5 mt-2.5 mb-(--chat-bottom) shrink-0 rounded-3xl border border-line bg-background px-4 py-4 text-center text-muted shadow-soft">
          <Icon name="ban" lead />{s.blockedNotice}
        </p>
      ) : adminsOnly && !isAdmin ? (
        <p className="mx-5 mt-2.5 mb-(--chat-bottom) shrink-0 rounded-3xl border border-line bg-background px-4 py-4 text-center text-muted shadow-soft">
          <Icon name="lock" lead />{g.adminsOnlyNotice}
        </p>
      ) : (
        <Composer
          lang={lang}
          t={t}
          userId={myId}
          conversationId={conversationId}
          onSent={add}
          onTranscribed={(id, body) => update(id, { body })}
        />
      )}
    </>
  );
}

// A message's text: the translation (with a button to see the original), or
// both together in "both languages" mode. My own messages stay as written.
// For a recording, the text is what was said in it.
function MessageText({
  m,
  mine,
  t,
  translation,
  pending,
  bilingual,
  showOriginal,
  onToggle,
}: {
  m: ChatMessage;
  mine: boolean;
  t: Dictionary["chats"];
  translation: string | null;
  pending: boolean;
  bilingual: boolean;
  showOriginal: boolean;
  onToggle: () => void;
}) {
  const muted = mine ? "text-foreground/60" : "text-muted";
  if (m.kind !== "text" && m.kind !== "voice") return null;
  if (m.kind === "voice" && m.body === null) {
    return <p className={`mt-1 text-[11px] ${muted}`}>{t.transcribing}</p>;
  }
  if (m.kind === "voice" && m.body === "") {
    return <p className={`mt-1 text-[11px] ${muted}`}>{t.noSpeech}</p>;
  }
  const small = m.kind === "voice" ? "mt-1 text-sm" : "";
  if (mine || !translation) {
    return (
      <>
        <p dir="auto" className={`whitespace-pre-wrap break-words ${small}`}><Linkify text={m.body ?? ""} /></p>
        {pending && <p className={`text-[11px] ${muted}`}>{t.translating}</p>}
      </>
    );
  }
  if (bilingual) {
    return (
      <>
        <p dir="auto" className={`whitespace-pre-wrap break-words ${small}`}><Linkify text={translation} /></p>
        <p
          dir="auto"
          className="mt-1 whitespace-pre-wrap break-words border-t border-line pt-1 text-sm text-muted"
        >
          <Linkify text={m.body ?? ""} />
        </p>
      </>
    );
  }
  return (
    <>
      <p dir="auto" className={`whitespace-pre-wrap break-words ${small}`}>
        <Linkify text={(showOriginal ? m.body : translation) ?? ""} />
      </p>
      <button type="button" onClick={onToggle} className="text-[11px] text-brand underline">
        {showOriginal ? t.showTranslation : `${t.translatedFrom} · ${t.showOriginal}`}
      </button>
    </>
  );
}

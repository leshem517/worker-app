"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Icon, type IconName } from "@/components/icon";
import { createClient } from "@/lib/supabase/client";

// Who is online right now. While the app is open and in front, it tells the
// server "I'm here" and asks about the people shown on this screen.
const EVERY_MS = 45_000;
const watched = new Map<string, number>();
const listeners = new Set<() => void>();
let online: ReadonlySet<string> = new Set();
let asked = 0;
let soon: ReturnType<typeof setTimeout> | null = null;

async function ping() {
  if (document.visibilityState !== "visible") return;
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getSession();
  if (!auth.session) return;
  const turn = ++asked;
  const { data, error } = await supabase.rpc("presence_ping", { p_users: [...watched.keys()] });
  // A slow answer to an older question must not replace a newer one.
  if (error || turn !== asked) return;
  online = new Set((data ?? []) as string[]);
  listeners.forEach((l) => l());
}

// Many dots can appear at once: ask about all of them together.
function pingSoon() {
  soon ??= setTimeout(() => {
    soon = null;
    ping();
  }, 150);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Runs once for the whole app. */
export function Presence() {
  useEffect(() => {
    pingSoon();
    const timer = setInterval(ping, EVERY_MS);
    document.addEventListener("visibilitychange", pingSoon);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", pingSoon);
    };
  }, []);
  return null;
}

function useOnline(userId: string) {
  useEffect(() => {
    watched.set(userId, (watched.get(userId) ?? 0) + 1);
    pingSoon();
    return () => {
      const left = (watched.get(userId) ?? 1) - 1;
      if (left > 0) watched.set(userId, left);
      else watched.delete(userId);
    };
  }, [userId]);
  return useSyncExternalStore(subscribe, () => online.has(userId), () => false);
}

/** A green dot on the corner of a picture. The parent must be `relative`. */
export function OnlineDot({ userId, label }: { userId: string; label: string }) {
  if (!useOnline(userId)) return null;
  return (
    <span
      role="img"
      aria-label={label}
      className="absolute end-0 bottom-0 size-3 rounded-full border-2 border-background bg-emerald-500"
    />
  );
}

/** Online and status, under the name in a private chat. Tap to read it all. */
export function PersonLine({
  userId,
  label,
  status,
}: {
  userId: string;
  label: string;
  status: { text: string; icon: IconName | null } | null;
}) {
  const here = useOnline(userId);
  const [full, setFull] = useState(false);
  if (!here && !status) return null;
  return (
    <button
      type="button"
      onClick={() => setFull(!full)}
      className={`min-w-0 text-start text-xs text-muted ${full ? "break-words whitespace-normal" : "truncate"}`}
    >
      {/* Little room here: next to a status, "online" is just the green dot. */}
      {here && status && (
        <span role="img" aria-label={label} className="me-1.5 inline-block size-2 rounded-full bg-emerald-500" />
      )}
      {here && !status && <span className="font-semibold text-emerald-700 dark:text-emerald-400">{label}</span>}
      {status && (
        <>
          {status.icon && <Icon name={status.icon} lead />}
          <bdi>{status.text}</bdi>
        </>
      )}
    </button>
  );
}

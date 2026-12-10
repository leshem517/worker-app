import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";

const RETRY_MS = 3000;

/**
 * Keeps a live-updates channel connected. Phones and browsers put background
 * windows to sleep, and the connection can silently drop; this reconnects
 * when it drops and whenever the window comes back to the front, and calls
 * `onConnected` each time so the screen can fetch anything it missed.
 * Returns a function that stops everything.
 */
export function keepLive(
  supabase: SupabaseClient,
  name: string,
  listen: (channel: RealtimeChannel) => RealtimeChannel,
  onConnected: () => void,
): () => void {
  let channel: RealtimeChannel | null = null;
  let stopped = false;
  let retry: ReturnType<typeof setTimeout> | null = null;

  async function connect() {
    if (stopped) return;
    if (retry) {
      clearTimeout(retry);
      retry = null;
    }
    if (channel) {
      const old = channel;
      channel = null;
      await supabase.removeChannel(old);
    }
    const { data } = await supabase.auth.getSession();
    if (stopped || !data.session) return;
    // Use the signed-in user's current permission (renewed automatically).
    await supabase.realtime.setAuth();

    const ch = listen(supabase.channel(name));
    channel = ch;
    ch.subscribe((status) => {
      if (stopped || channel !== ch) return;
      if (status === "SUBSCRIBED") {
        onConnected();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        retry ??= setTimeout(() => {
          retry = null;
          connect();
        }, RETRY_MS);
      }
    });
  }

  function onVisible() {
    if (document.visibilityState !== "visible") return;
    if (channel?.state === "joined") onConnected();
    else connect();
  }

  connect();
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("online", onVisible);

  return () => {
    stopped = true;
    if (retry) clearTimeout(retry);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("online", onVisible);
    if (channel) supabase.removeChannel(channel);
  };
}

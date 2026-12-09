// Times are shown in Israel time on every device and on the server alike,
// so the page looks the same before and after it loads.
const TIME_ZONE = "Asia/Jerusalem";

function dayKey(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(d);
}

// "14:05" for today, otherwise a short date like "8 Dec".
export function formatChatTime(iso: string, lang: string, now: Date = new Date()) {
  const d = new Date(iso);
  if (dayKey(d) === dayKey(now)) {
    return new Intl.DateTimeFormat(lang, {
      timeZone: TIME_ZONE,
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  }
  return new Intl.DateTimeFormat(lang, {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "short",
  }).format(d);
}

export function formatMessageTime(iso: string, lang: string) {
  return new Intl.DateTimeFormat(lang, {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

// Only allow "come back to this page after signing in" for our own pages,
// never to another website.
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next) return null;
  return /^\/[a-z]{2}\/[A-Za-z0-9\-/]*$/.test(next) ? next : null;
}

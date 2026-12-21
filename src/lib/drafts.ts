"use client";

import { useSyncExternalStore } from "react";

// Messages that were started and not sent yet. Kept on this phone only, per
// person, and forgotten on sign-out.
const PREFIX = "drafts:";

const listeners = new Set<() => void>();
const cache = new Map<string, Record<string, string>>();

function load(userId: string): Record<string, string> {
  let drafts = cache.get(userId);
  if (!drafts) {
    try {
      drafts = JSON.parse(localStorage.getItem(PREFIX + userId) ?? "{}") as Record<string, string>;
    } catch {
      drafts = {};
    }
    cache.set(userId, drafts);
  }
  return drafts;
}

function onStorage(e: StorageEvent) {
  // Changed in another tab: read again.
  if (e.key === null || e.key.startsWith(PREFIX)) {
    cache.clear();
    listeners.forEach((l) => l());
  }
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener("storage", onStorage);
      // Nobody listens for changes now, so don't trust the copy later.
      cache.clear();
    }
  };
}

export function readDraft(userId: string, conversationId: string): string {
  return load(userId)[conversationId] ?? "";
}

export function writeDraft(userId: string, conversationId: string, text: string) {
  const drafts = { ...load(userId) };
  if (text) drafts[conversationId] = text;
  else delete drafts[conversationId];
  cache.set(userId, drafts);
  try {
    if (Object.keys(drafts).length) localStorage.setItem(PREFIX + userId, JSON.stringify(drafts));
    else localStorage.removeItem(PREFIX + userId);
  } catch {
    // Storage is full or blocked: the draft still works until the app closes.
  }
  listeners.forEach((l) => l());
}

/** Forget every draft on this phone. */
export function clearDrafts() {
  cache.clear();
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key);
  } catch {
    // Nothing was saved.
  }
  listeners.forEach((l) => l());
}

export function useDraft(userId: string, conversationId: string): string {
  return useSyncExternalStore(subscribe, () => readDraft(userId, conversationId), () => "");
}

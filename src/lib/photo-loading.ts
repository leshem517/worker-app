"use client";

import { useSyncExternalStore } from "react";

// When photos in chats load by themselves. Kept on this phone only, because
// each phone has its own internet plan.
export type PhotoLoading = "always" | "wifi" | "never";
const KEY = "photo-loading";

type Connection = EventTarget & { type?: string };
const connection = () => (navigator as Navigator & { connection?: Connection }).connection;

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  const c = connection();
  c?.addEventListener?.("change", listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    c?.removeEventListener?.("change", listener);
    window.removeEventListener("storage", listener);
  };
}

function read(): PhotoLoading {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === "wifi" || saved === "never" ? saved : "always";
  } catch {
    return "always";
  }
}

export function setPhotoLoading(value: PhotoLoading) {
  localStorage.setItem(KEY, value);
  listeners.forEach((l) => l());
}

/** The saved choice; null until the page is running on the phone. */
export function usePhotoLoading(): PhotoLoading | null {
  return useSyncExternalStore<PhotoLoading | null>(subscribe, read, () => null);
}

// iPhones never tell a website which kind of connection is in use.
export function useKnowsWifi(): boolean {
  return useSyncExternalStore(subscribe, () => !!connection()?.type, () => true);
}

/** Should photos load by themselves right now? When in doubt: no. */
export function usePhotosLoadNow(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => {
      const choice = read();
      if (choice !== "wifi") return choice === "always";
      const type = connection()?.type;
      return type === "wifi" || type === "ethernet";
    },
    () => false,
  );
}

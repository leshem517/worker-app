"use client";

import { useEffect, useRef } from "react";

/**
 * The chat screen, pinned to the part of the screen that is really visible.
 * When the phone's keyboard opens, the frame shrinks to fit above it, so the
 * name on top and the typing bar always stay in view.
 */
export function ChatFrame({ children }: { children: React.ReactNode }) {
  const frame = useRef<HTMLElement>(null);

  useEffect(() => {
    const view = window.visualViewport;
    const el = frame.current;
    if (!view || !el) return;
    let tallest = 0;
    let width = 0;

    function fit() {
      if (!view || !el) return;
      // Zoomed in with two fingers: leave the screen alone.
      if (view.scale > 1.05) return;
      // Turning the phone starts a new measurement.
      if (Math.abs(view.width - width) > 1) {
        width = view.width;
        tallest = 0;
      }
      tallest = Math.max(tallest, view.height);
      el.style.height = `${view.height}px`;
      el.style.top = `${view.offsetTop}px`;
      el.toggleAttribute("data-keyboard", tallest - view.height > 120);
    }
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
    };
  }, []);

  return (
    <main ref={frame} className="chat-frame fixed inset-x-0 top-0 mx-auto flex h-dvh w-full max-w-md flex-col overflow-hidden">
      {children}
    </main>
  );
}

"use client";

import { Fragment } from "react";

const URL_PATTERN = /(https?:\/\/[^\s<>"']+)/gi;
// Punctuation at the end of a sentence isn't part of the link.
const TRAILING = /[.,!?;:)\]}'"]+$/;

/**
 * Shows text with web links made tappable. Links to this app (like a group
 * invite) open here; other sites open in a new tab.
 */
export function Linkify({ text, className }: { text: string; className?: string }) {
  const parts = text.split(URL_PATTERN);
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
        const trailing = part.match(TRAILING)?.[0] ?? "";
        const href = trailing ? part.slice(0, -trailing.length) : part;
        let sameSite = false;
        try {
          sameSite = typeof window !== "undefined" && new URL(href).origin === window.location.origin;
        } catch {
          return <Fragment key={i}>{part}</Fragment>;
        }
        return (
          <Fragment key={i}>
            <a
              href={href}
              {...(sameSite ? {} : { target: "_blank", rel: "noopener noreferrer nofollow" })}
              className={className ?? "break-all underline"}
              dir="ltr"
            >
              {href}
            </a>
            {trailing}
          </Fragment>
        );
      })}
    </>
  );
}

"use client";

import { Icon } from "@/components/icon";
import { useState } from "react";

export const ALERTS_COOKIE = "doc_alerts_hidden";

// The alert box with a <Icon name="close" lead />that hides it until something changes
// (another document starts expiring, or one expires).
export function ClosableAlert({
  hideKey,
  closeLabel,
  className,
  children,
}: {
  hideKey: string;
  closeLabel: string;
  className: string;
  children: React.ReactNode;
}) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <section role="alert" className={`relative ${className}`}>
      <button
        type="button"
        aria-label={closeLabel}
        onClick={() => {
          document.cookie = `${ALERTS_COOKIE}=${encodeURIComponent(hideKey)}; path=/; max-age=31536000; samesite=lax`;
          setHidden(true);
        }}
        className="absolute end-2 top-2 flex size-9 items-center justify-center rounded-full text-lg hover:bg-black/5 dark:hover:bg-white/10"
      >
        <Icon name="close" />
      </button>
      {children}
    </section>
  );
}

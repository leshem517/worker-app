"use client";

import { Icon } from "@/components/icon";
import { useState } from "react";

// Share a place through the phone's share menu (or copy it on a computer).
export function ShareAddress({
  text,
  labels,
  className,
}: {
  text: string;
  labels: { share: string; copied: string };
  className: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          if (navigator.share) await navigator.share({ text });
          else {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }
        } catch {
          // Closed the share menu: nothing to do.
        }
      }}
    >
      <Icon name="share" lead />{copied ? labels.copied : labels.share}
    </button>
  );
}

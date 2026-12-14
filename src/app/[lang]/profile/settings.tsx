"use client";

import { useState } from "react";
import type { IconName } from "@/components/icon";
import type { Dictionary } from "@/i18n/dictionaries";
import { setPhotoLoading, useKnowsWifi, usePhotoLoading, type PhotoLoading } from "@/lib/photo-loading";
import { createClient } from "@/lib/supabase/client";
import { ROW, RowBody } from "./rows";

export function OnlineSwitch({ initial, me }: { initial: boolean; me: Dictionary["me"] }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function toggle() {
    const next = !on;
    setOn(next);
    setBusy(true);
    const { error } = await createClient().rpc("set_show_online", { p_show: next });
    if (error) {
      console.error("online setting failed:", error.message);
      setOn(!next);
    }
    setFailed(!!error);
    setBusy(false);
  }

  return (
    <button type="button" role="switch" aria-checked={on} onClick={toggle} disabled={busy} className={ROW}>
      <RowBody
        icon="eye"
        title={me.showOnline}
        hint={failed ? <span className="text-red-700 dark:text-red-300">{me.saveError}</span> : me.showOnlineHint}
      />
      <span
        aria-hidden="true"
        className={`flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors ${on ? "bg-emerald-500" : "bg-muted/35"}`}
      >
        <span className={`size-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5 rtl:-translate-x-5" : ""}`} />
      </span>
    </button>
  );
}

export function PhotoChoice({ me }: { me: Dictionary["me"] }) {
  const choice = usePhotoLoading();
  const knowsWifi = useKnowsWifi();
  const options: [PhotoLoading, IconName, string, string][] = [
    ["always", "image", me.always, me.alwaysHint],
    ["wifi", "wifi", me.wifi, knowsWifi ? me.wifiHint : me.wifiUnknown],
    ["never", "tap", me.never, me.neverHint],
  ];
  return (
    <div role="radiogroup" aria-label={me.photosHint} className="divide-y divide-line">
      <p className="px-4 pt-3 pb-2 text-sm text-muted">{me.photosHint}</p>
      {options.map(([value, icon, title, hint]) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={choice === value}
          onClick={() => setPhotoLoading(value)}
          className={ROW}
        >
          <RowBody icon={icon} title={title} hint={hint} />
          <span
            aria-hidden="true"
            className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${
              choice === value ? "border-brand" : "border-muted/40"
            }`}
          >
            {choice === value && <span className="size-3 rounded-full bg-(--brand)" />}
          </span>
        </button>
      ))}
    </div>
  );
}

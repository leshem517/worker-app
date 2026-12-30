"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { Icon, type IconName } from "@/components/icon";
import type { Dictionary } from "@/i18n/dictionaries";
import { shrinkImage } from "@/lib/image";
import { CHATS_OPEN } from "@/lib/features";
import { STATUS_MAX, STATUS_PRESETS, presetValue, readStatus, type StatusPreset } from "@/lib/status";
import { createClient } from "@/lib/supabase/client";
import { uploadAvatar } from "./upload-avatar";

type Props = {
  t: Dictionary["profile"];
  me: Dictionary["me"];
  userId: string;
  name: string;
  avatarUrl: string | null;
  status: string | null;
  facts: { icon: IconName; text: string }[];
};

/** The top of my profile: photo, name and status, each changed with one tap. */
export function ProfileHero({ t, me, userId, name, avatarUrl, status: saved, facts }: Props) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState(avatarUrl);
  const [status, setStatus] = useState(saved);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = readStatus(status, me);

  async function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    setBusy(true);
    setError(null);
    try {
      const url = await uploadAvatar(userId, await shrinkImage(picked));
      const { error: failed } = await createClient().from("profiles").update({ avatar_url: url }).eq("id", userId);
      if (failed) throw new Error(failed.message);
      setPhoto(url);
      router.refresh();
    } catch (err) {
      console.error("photo change failed:", err);
      setError(t.photoError);
    }
    setBusy(false);
  }

  async function saveStatus(value: string | null) {
    setBusy(true);
    setError(null);
    const { error: failed } = await createClient().from("profiles").update({ status_text: value }).eq("id", userId);
    setBusy(false);
    if (failed) {
      console.error("status save failed:", failed.message);
      setError(me.saveError);
      return;
    }
    setStatus(value);
    setEditing(false);
    router.refresh();
  }

  return (
    <section className="bg-fan flex flex-col items-center gap-3 rounded-[2rem] px-5 pt-7 pb-6 text-center shadow-soft">
      <button
        type="button"
        onClick={() => file.current?.click()}
        disabled={busy}
        aria-label={photo ? t.changePhoto : t.addPhoto}
        className={`relative rounded-full bg-background/70 p-1 shadow-soft ${busy ? "opacity-60" : ""}`}
      >
        <Avatar url={photo} name={name} size={104} />
        <span className="absolute end-0 bottom-0 flex size-9 items-center justify-center rounded-full bg-background text-lg text-brand shadow-soft">
          <Icon name="camera" />
        </span>
      </button>
      <input ref={file} type="file" accept="image/*" onChange={pickPhoto} className="hidden" />

      <h1 className="max-w-full text-2xl leading-tight font-bold break-words">
        <bdi>{name}</bdi>
      </h1>

      {CHATS_OPEN && <button
        type="button"
        onClick={() => {
          setDraft(shown && !shown.icon ? shown.text : "");
          setEditing(!editing);
        }}
        aria-expanded={editing}
        className="flex min-h-11 max-w-full items-center gap-2 rounded-full bg-background/75 px-4 py-2 text-sm font-medium"
      >
        {shown ? (
          <>
            {shown.icon && <Icon name={shown.icon} className="text-brand" />}
            <bdi className="min-w-0 break-words">{shown.text}</bdi>
            <Icon name="edit" className="text-muted" />
          </>
        ) : (
          <span className="text-brand">
            <Icon name="plus" lead />
            {me.statusAdd}
          </span>
        )}
      </button>}

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}

      {editing && (
        <div className="flex w-full flex-col gap-3 rounded-3xl bg-background/75 p-4 text-start">
          <p className="text-sm text-muted">{me.statusHint}</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(STATUS_PRESETS) as StatusPreset[]).map((p) => {
              const chosen = status === presetValue(p);
              return (
                <button
                  key={p}
                  type="button"
                  disabled={busy}
                  aria-pressed={chosen}
                  onClick={() => saveStatus(presetValue(p))}
                  className={`min-h-11 rounded-full px-4 text-sm font-medium disabled:opacity-50 ${
                    chosen ? "bg-brand" : "bg-brand-soft text-brand"
                  }`}
                >
                  <Icon name={STATUS_PRESETS[p]} lead />
                  {me[p]}
                </button>
              );
            })}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim()) saveStatus(draft.trim());
            }}
            className="flex gap-2"
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={STATUS_MAX}
              dir="auto"
              placeholder={me.statusWrite}
              aria-label={me.statusWrite}
              className="min-h-11 min-w-0 flex-1 rounded-2xl border border-line bg-background px-3 outline-none focus:border-brand"
            />
            <button
              type="submit"
              disabled={busy || !draft.trim()}
              className="min-h-11 shrink-0 rounded-2xl bg-brand px-4 font-semibold disabled:opacity-50"
            >
              {me.statusSave}
            </button>
          </form>
          {status && (
            <button
              type="button"
              disabled={busy}
              onClick={() => saveStatus(null)}
              className="min-h-11 self-start text-sm text-muted"
            >
              <Icon name="close" lead />
              {me.statusRemove}
            </button>
          )}
        </div>
      )}

      {facts.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-foreground/70">
          {facts.map((f) => (
            <li key={f.icon}>
              <Icon name={f.icon} lead />
              {f.text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

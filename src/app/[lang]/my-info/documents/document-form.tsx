"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { shrinkImage } from "@/lib/image";
import { DOC_BUCKET, DOC_ICONS, DOC_KINDS, type DocKind, type DocumentRow } from "@/lib/documents";
import type { Dictionary } from "@/i18n/dictionaries";
import { useDocLinks } from "./doc-photos";

const MAX_PHOTOS = 4;
const MAX_BYTES = 10 * 1024 * 1024;
// A photo or a PDF: already saved (path), or new (blob).
type Photo = { path?: string; blob?: Blob; preview?: string; pdf?: boolean; name?: string };
const isPdfPath = (path: string) => path.toLowerCase().endsWith(".pdf");

const field =
  "min-h-12 w-full rounded-xl border-2 border-line bg-background px-3 py-2 outline-none focus:border-brand";

// Add a new document, or change an existing one.
export function DocumentForm({
  lang,
  userId,
  t,
  initial,
}: {
  lang: string;
  userId: string;
  t: Dictionary["docs"];
  initial?: DocumentRow;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<DocKind>(initial?.kind ?? "passport");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [number, setNumber] = useState(initial?.number ?? "");
  const [expires, setExpires] = useState(initial?.expires_on ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [photos, setPhotos] = useState<Photo[]>(
    (initial?.files ?? []).map((path) => ({ path, pdf: isPdfPath(path) })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const links = useDocLinks(initial?.files ?? []);

  async function addPhotos(files: FileList | null) {
    if (!files) return;
    const room = MAX_PHOTOS - photos.length;
    const added: Photo[] = [];
    for (const file of Array.from(files).slice(0, room)) {
      if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
        if (file.size > MAX_BYTES) {
          setError(t.tooBig);
          continue;
        }
        added.push({ blob: file, pdf: true, name: file.name, preview: crypto.randomUUID() });
        continue;
      }
      try {
        // Large enough to read small print, small enough for slow networks.
        const blob = await shrinkImage(file, 2000);
        added.push({ blob, preview: URL.createObjectURL(blob) });
      } catch (err) {
        console.error("photo failed:", err);
      }
    }
    setPhotos((current) => [...current, ...added].slice(0, MAX_PHOTOS));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (photos.length === 0 && !expires && !number.trim()) {
      setError(t.needPhotoOrInfo);
      return;
    }
    setBusy(true);
    setError(null);
    const supabase = createClient();
    try {
      // Upload new photos to the person's own private folder.
      const paths: string[] = [];
      for (const p of photos) {
        if (p.path) {
          paths.push(p.path);
          continue;
        }
        const path = `${userId}/${crypto.randomUUID()}.${p.pdf ? "pdf" : "jpg"}`;
        const { error } = await supabase.storage
          .from(DOC_BUCKET)
          .upload(path, p.blob!, { contentType: p.pdf ? "application/pdf" : "image/jpeg" });
        if (error) throw error;
        paths.push(path);
      }

      const row = {
        kind,
        title: kind === "other" ? title.trim().slice(0, 80) || null : null,
        number: number.trim().slice(0, 40) || null,
        expires_on: expires || null,
        notes: notes.trim().slice(0, 500) || null,
        files: paths,
      };
      let id = initial?.id;
      if (id) {
        const { error } = await supabase
          .from("documents")
          .update({ ...row, updated_at: new Date().toISOString() })
          .eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("documents").insert(row).select("id").single();
        if (error) throw error;
        id = data.id as string;
      }

      // Photos that were taken out: delete them for good.
      const removed = (initial?.files ?? []).filter((p) => !paths.includes(p));
      if (removed.length) await supabase.storage.from(DOC_BUCKET).remove(removed);

      router.replace(`/${lang}/my-info/documents/${id}`);
      router.refresh();
    } catch (err) {
      console.error("save document failed:", err);
      setError(t.error);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-5 px-5 py-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">{t.kind}</legend>
        <div className="grid grid-cols-2 gap-2">
          {DOC_KINDS.map((k) => (
            <label
              key={k}
              className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border-2 px-3 ${
                kind === k ? "border-brand bg-brand-soft" : "border-line"
              }`}
            >
              <input
                type="radio"
                name="kind"
                value={k}
                checked={kind === k}
                onChange={() => setKind(k)}
                className="sr-only"
              />
              <span className="text-xl">{DOC_ICONS[k]}</span>
              <span className="text-sm font-medium">{t[`k_${k}`]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {kind === "other" && (
        <label className="flex flex-col gap-1">
          <span className="font-semibold">{t.name}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} dir="auto" className={field} />
        </label>
      )}

      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t.expires}</span>
        <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} className={field} />
      </label>

      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t.number}</span>
        <input
          value={number}
          onChange={(e) => setNumber(e.target.value)}
          maxLength={40}
          dir="ltr"
          autoComplete="off"
          className={field}
        />
      </label>

      <div className="flex flex-col gap-2">
        <span className="font-semibold">{t.photos}</span>
        <span className="text-sm text-muted">{t.photosHint}</span>
        <div className="grid grid-cols-2 gap-3">
          {photos.map((p, i) => {
            const src = p.pdf ? undefined : p.preview ?? (p.path ? links[p.path] : undefined);
            return (
              <div key={p.path ?? p.preview} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-surface">
                {p.pdf && (
                  <span className="flex size-full flex-col items-center justify-center gap-2 p-3 text-center">
                    <span className="text-5xl">📄</span>
                    <span dir="auto" className="line-clamp-2 text-xs break-all text-muted">{p.name ?? "PDF"}</span>
                  </span>
                )}
                {src && (
                  // eslint-disable-next-line @next/next/no-img-element -- private photo
                  <img src={src} alt="" className="size-full object-cover" />
                )}
                <button
                  type="button"
                  onClick={() => setPhotos((current) => current.filter((_, j) => j !== i))}
                  aria-label={t.removePhoto}
                  className="absolute end-2 top-2 flex size-9 items-center justify-center rounded-full bg-black/60 text-white"
                >
                  ✕
                </button>
              </div>
            );
          })}
          {photos.length < MAX_PHOTOS && (
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="flex aspect-[3/4] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-brand text-brand"
            >
              <span className="text-3xl">📷 📄</span>
              <span className="text-sm font-semibold">{t.addPhoto}</span>
            </button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            addPhotos(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <label className="flex flex-col gap-1">
        <span className="font-semibold">{t.notes}</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={500}
          rows={3}
          dir="auto"
          className={field}
        />
      </label>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="min-h-14 rounded-2xl bg-brand text-lg font-semibold text-white shadow-soft disabled:opacity-50"
      >
        {busy ? t.saving : t.save}
      </button>
    </form>
  );
}

// Delete a document and its photos.
export function DeleteDocument({ lang, doc, t }: { lang: string; doc: DocumentRow; t: Dictionary["docs"] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          if (!window.confirm(t.deleteConfirm)) return;
          setBusy(true);
          setError(false);
          const supabase = createClient();
          const { error } = await supabase.from("documents").delete().eq("id", doc.id);
          if (error) {
            console.error("delete document failed:", error.message);
            setError(true);
            setBusy(false);
            return;
          }
          if (doc.files.length) await supabase.storage.from(DOC_BUCKET).remove(doc.files);
          router.replace(`/${lang}/my-info/documents`);
          router.refresh();
        }}
        className="min-h-12 rounded-2xl border-2 border-red-300 font-semibold text-red-700 disabled:opacity-50 dark:text-red-300"
      >
        🗑️ {t.delete}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {t.error}
        </p>
      )}
    </>
  );
}

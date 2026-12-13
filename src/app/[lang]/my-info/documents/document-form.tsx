"use client";

import { Icon, IconTile } from "@/components/icon";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { shrinkImage } from "@/lib/image";
import { DOC_BUCKET, DOC_ICONS, DOC_KINDS, type DocKind, type DocumentRow } from "@/lib/documents";
import type { Dictionary } from "@/i18n/dictionaries";
import { useDocLinks } from "./doc-photos";
import { readUploadedDocument } from "./actions";

const MAX_PHOTOS = 4;
const MAX_BYTES = 10 * 1024 * 1024;
// A photo or PDF in the person's private folder. New ones are uploaded as soon
// as they're picked (so the document can be read right away).
type Photo = { path: string; pdf: boolean; name?: string; preview?: string; fresh?: boolean; uploading?: boolean };
const isPdfPath = (path: string) => path.toLowerCase().endsWith(".pdf");

const field =
  "min-h-12 w-full rounded-xl border border-line bg-background px-3 py-2 outline-none focus:border-brand";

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
  const [reading, setReading] = useState<"idle" | "reading" | "done" | "failed">("idle");
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const kindTouched = useRef(Boolean(initial));
  const readOnce = useRef(Boolean(initial));
  const links = useDocLinks(initial?.files ?? []);

  function reset() {
    setKind("passport");
    setTitle("");
    setNumber("");
    setExpires("");
    setNotes("");
    setPhotos([]);
    setReading("idle");
    setError(null);
    kindTouched.current = false;
    readOnce.current = false;
  }

  // Fill in what's still empty from the document itself.
  async function readDetails(path: string) {
    setReading("reading");
    const found = await readUploadedDocument(path, lang).catch(() => null);
    if (!found) {
      setReading("failed");
      return;
    }
    if (!kindTouched.current) setKind(found.kind);
    if (found.kind === "other" && found.title) setTitle((cur) => cur || found.title);
    if (found.expires_on) setExpires((cur) => cur || found.expires_on);
    if (found.number) setNumber((cur) => cur || found.number);
    setReading("done");
  }

  async function addFiles(files: FileList | null) {
    if (!files) return;
    setError(null);
    const supabase = createClient();
    const room = MAX_PHOTOS - photos.length;
    for (const file of Array.from(files).slice(0, room)) {
      const pdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      let blob: Blob = file;
      if (pdf) {
        if (file.size > MAX_BYTES) {
          setError(t.tooBig);
          continue;
        }
      } else {
        try {
          // Large enough to read small print, small enough for slow networks.
          blob = await shrinkImage(file, 2000);
        } catch (err) {
          console.error("photo failed:", err);
          setError(t.error);
          continue;
        }
      }
      const path = `${userId}/${crypto.randomUUID()}.${pdf ? "pdf" : "jpg"}`;
      const item: Photo = {
        path,
        pdf,
        name: file.name,
        preview: pdf ? undefined : URL.createObjectURL(blob),
        fresh: true,
        uploading: true,
      };
      setPhotos((current) => [...current, item].slice(0, MAX_PHOTOS));
      const { error } = await supabase.storage
        .from(DOC_BUCKET)
        .upload(path, blob, { contentType: pdf ? "application/pdf" : "image/jpeg" });
      if (error) {
        console.error("upload failed:", error.message);
        setPhotos((current) => current.filter((p) => p.path !== path));
        setError(t.error);
        continue;
      }
      setPhotos((current) => current.map((p) => (p.path === path ? { ...p, uploading: false } : p)));
      if (!readOnce.current) {
        readOnce.current = true;
        void readDetails(path);
      }
    }
  }

  function removePhoto(photo: Photo) {
    setPhotos((current) => current.filter((p) => p.path !== photo.path));
    // A file uploaded just now and not saved yet: delete it right away.
    if (photo.fresh && !photo.uploading) void createClient().storage.from(DOC_BUCKET).remove([photo.path]);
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
      const paths = photos.map((p) => p.path);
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

      // Files that were taken out: delete them for good.
      const removed = (initial?.files ?? []).filter((p) => !paths.includes(p));
      if (removed.length) await supabase.storage.from(DOC_BUCKET).remove(removed);

      router.replace(`/${lang}/my-info/documents/${id}`);
      router.refresh();
      // The screen is kept for next time: make it fresh again.
      if (initial) setBusy(false);
      else {
        reset();
        setBusy(false);
      }
    } catch (err) {
      console.error("save document failed:", err);
      setError(t.error);
      setBusy(false);
    }
  }

  const uploading = photos.some((p) => p.uploading);

  return (
    <form onSubmit={save} className="flex flex-col gap-5 px-5 py-4">
      <div className="flex flex-col gap-2">
        <span className="font-semibold">{t.photos}</span>
        <span className="text-sm text-muted">{t.photosHint}</span>
        <div className="grid grid-cols-2 gap-3">
          {photos.map((p) => {
            const src = p.pdf ? undefined : (p.preview ?? links[p.path]);
            return (
              <div key={p.path} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-surface">
                {p.pdf && (
                  <span className="flex size-full flex-col items-center justify-center gap-2 p-3 text-center">
                    <span className="text-5xl"><Icon name="file" /></span>
                    <span dir="auto" className="line-clamp-2 text-xs break-all text-muted">{p.fresh ? p.name : "PDF"}</span>
                  </span>
                )}
                {src && (
                  // eslint-disable-next-line @next/next/no-img-element -- private photo
                  <img src={src} alt="" className="size-full object-cover" />
                )}
                {p.uploading && (
                  <span className="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-center text-xs text-white">
                    {t.uploading}
                  </span>
                )}
                <button
                  type="button"
                  disabled={p.uploading}
                  onClick={() => removePhoto(p)}
                  aria-label={t.removePhoto}
                  className="absolute end-2 top-2 flex size-9 items-center justify-center rounded-full bg-black/60 text-white"
                >
                  <Icon name="close" />
                </button>
              </div>
            );
          })}
          {photos.length < MAX_PHOTOS && (
            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={busy}
              className="flex aspect-[3/4] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-brand text-brand"
            >
              <span className="text-3xl"><Icon name="camera" lead /><Icon name="file" /></span>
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
            void addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {reading !== "idle" && (
        <p
          role="status"
          className={`rounded-xl p-3 text-sm ${
            reading === "failed" ? "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200" : "bg-brand-soft"
          }`}
        >
          {reading === "reading" ? <><Icon name="loading" lead />{t.reading}</> : reading === "done" ? <><Icon name="sparkles" lead />{t.readDone}</> : t.readFailed}
        </p>
      )}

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
                onChange={() => {
                  kindTouched.current = true;
                  setKind(k);
                }}
                className="sr-only"
              />
              <IconTile name={DOC_ICONS[k]} className="size-9 text-base" />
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
        disabled={busy || uploading || reading === "reading"}
        className="min-h-14 rounded-2xl bg-brand text-lg font-semibold text-white shadow-soft disabled:opacity-50"
      >
        {busy ? t.saving : uploading ? t.uploading : reading === "reading" ? t.reading : t.save}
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
        <Icon name="trash" lead />{t.delete}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {t.error}
        </p>
      )}
    </>
  );
}

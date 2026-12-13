"use client";

import { Icon } from "@/components/icon";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { shrinkImage } from "@/lib/image";
import { DOC_BUCKET } from "@/lib/documents";
import type { Dictionary } from "@/i18n/dictionaries";

const MAX_FILES = 4;
const MAX_BYTES = 10 * 1024 * 1024;
type Item = { path: string; pdf: boolean; name: string; preview?: string; uploading: boolean };

// Take photos of a pay slip (or add the PDF), then have it explained.
export function PayslipUpload({ lang, userId, t }: { lang: string; userId: string; t: Dictionary["pay"] }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function addFiles(files: FileList | null) {
    if (!files) return;
    setError(null);
    const supabase = createClient();
    for (const file of Array.from(files).slice(0, MAX_FILES - items.length)) {
      const pdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      let blob: Blob = file;
      if (pdf && file.size > MAX_BYTES) {
        setError(t.tooBig);
        continue;
      }
      if (!pdf) {
        try {
          // Big enough to read small numbers.
          blob = await shrinkImage(file, 2400);
        } catch {
          setError(t.error);
          continue;
        }
      }
      const path = `${userId}/payslips/${crypto.randomUUID()}.${pdf ? "pdf" : "jpg"}`;
      setItems((cur) => [
        ...cur,
        { path, pdf, name: file.name, preview: pdf ? undefined : URL.createObjectURL(blob), uploading: true },
      ]);
      const { error } = await supabase.storage
        .from(DOC_BUCKET)
        .upload(path, blob, { contentType: pdf ? "application/pdf" : "image/jpeg" });
      if (error) {
        console.error("upload failed:", error.message);
        setItems((cur) => cur.filter((i) => i.path !== path));
        setError(t.error);
        continue;
      }
      setItems((cur) => cur.map((i) => (i.path === path ? { ...i, uploading: false } : i)));
    }
  }

  function remove(item: Item) {
    setItems((cur) => cur.filter((i) => i.path !== item.path));
    if (!item.uploading) void createClient().storage.from(DOC_BUCKET).remove([item.path]);
  }

  async function submit() {
    setBusy(true);
    setError(null);
    const { data, error } = await createClient()
      .from("payslips")
      .insert({ files: items.map((i) => i.path) })
      .select("id")
      .single();
    if (error || !data) {
      console.error("save payslip failed:", error?.message);
      setError(t.error);
      setBusy(false);
      return;
    }
    // The pay slip's screen reads and explains it.
    router.replace(`/${lang}/my-info/salary/${data.id}`);
    setItems([]);
    setBusy(false);
  }

  const uploading = items.some((i) => i.uploading);
  return (
    <div className="flex flex-col gap-4 px-5 py-4">
      <p className="text-muted">{t.photosHint}</p>
      <div className="grid grid-cols-2 gap-3">
        {items.map((i) => (
          <div key={i.path} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-surface">
            {i.pdf ? (
              <span className="flex size-full flex-col items-center justify-center gap-2 p-3 text-center">
                <span className="text-5xl"><Icon name="file" /></span>
                <span dir="auto" className="line-clamp-2 text-xs break-all text-muted">{i.name}</span>
              </span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- local preview
              <img src={i.preview} alt="" className="size-full object-cover" />
            )}
            {i.uploading && (
              <span className="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-center text-xs text-white">{t.uploading}</span>
            )}
            <button
              type="button"
              disabled={i.uploading || busy}
              onClick={() => remove(i)}
              aria-label={t.removePhoto}
              className="absolute end-2 top-2 flex size-9 items-center justify-center rounded-full bg-black/60 text-white"
            >
              <Icon name="close" />
            </button>
          </div>
        ))}
        {items.length < MAX_FILES && (
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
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
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={submit}
        disabled={busy || uploading || items.length === 0}
        className="min-h-14 rounded-2xl bg-brand text-lg font-semibold text-white shadow-soft disabled:opacity-50"
      >
        <Icon name="sparkles" lead />{t.explain}
      </button>
    </div>
  );
}

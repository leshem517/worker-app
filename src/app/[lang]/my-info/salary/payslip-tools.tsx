"use client";

import { Icon } from "@/components/icon";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { DOC_BUCKET } from "@/lib/documents";
import type { Dictionary } from "@/i18n/dictionaries";
import { explainPayslip } from "./actions";

// Reads and explains the pay slip: right away when it hasn't been read yet,
// or on request when the explanation is in another language.
export function ExplainNow({
  id,
  lang,
  auto,
  t,
}: {
  id: string;
  lang: string;
  auto: boolean;
  t: Dictionary["pay"];
}) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "working" | "failed">(auto ? "working" : "idle");
  const started = useRef(false);

  async function run() {
    setState("working");
    const ok = await explainPayslip(id, lang).catch(() => false);
    if (ok) router.refresh();
    else setState("failed");
  }

  useEffect(() => {
    if (!auto || started.current) return;
    started.current = true;
    explainPayslip(id, lang)
      .catch(() => false)
      .then((ok) => (ok ? router.refresh() : setState("failed")));
  }, [auto, id, lang, router]);

  if (state === "working") {
    return (
      <p role="status" className="flex items-center gap-3 rounded-2xl bg-brand-soft p-4">
        <span className="size-5 shrink-0 animate-spin rounded-full border-2 border-brand border-t-transparent" />
        {t.explaining}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-brand-soft p-4">
      <p>{state === "failed" ? t.failed : t.otherLang}</p>
      <button
        type="button"
        onClick={run}
        className="min-h-12 rounded-xl bg-brand font-semibold text-white shadow-soft"
      >
        {state === "failed" ? t.tryAgain : <><Icon name="sparkles" lead />{t.inMyLang}</>}
      </button>
    </div>
  );
}

export function DeletePayslip({ id, files, lang, t }: { id: string; files: string[]; lang: string; t: Dictionary["pay"] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        if (!window.confirm(t.deleteConfirm)) return;
        setBusy(true);
        const supabase = createClient();
        const { error } = await supabase.from("payslips").delete().eq("id", id);
        if (error) {
          console.error("delete payslip failed:", error.message);
          window.alert(t.error);
          setBusy(false);
          return;
        }
        await supabase.storage.from(DOC_BUCKET).remove(files);
        router.replace(`/${lang}/my-info/salary`);
        router.refresh();
      }}
      className="min-h-12 rounded-2xl border-2 border-red-300 font-semibold text-red-700 disabled:opacity-50 dark:text-red-300"
    >
      <Icon name="trash" lead />{t.delete}
    </button>
  );
}

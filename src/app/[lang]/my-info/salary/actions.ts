"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { DOC_BUCKET } from "@/lib/documents";
import { readPayslip, type PayslipFile } from "@/lib/read-payslip";

const LANGUAGES: Record<string, string> = { en: "English", he: "Hebrew", hi: "Hindi", th: "Thai", si: "Sinhala" };
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Reads one of the person's pay slips and saves the explanation, in their
 * language. Returns false if it couldn't be read.
 */
export async function explainPayslip(id: string, lang: string): Promise<boolean> {
  const supabase = await createClient();
  // Read with the person's own permissions: only their own slip and files.
  const { data: slip } = await supabase.from("payslips").select("id, files").eq("id", id).maybeSingle();
  if (!slip) return false;

  const files: PayslipFile[] = [];
  for (const path of slip.files as string[]) {
    const { data: file, error } = await supabase.storage.from(DOC_BUCKET).download(path);
    if (error || !file || file.size > MAX_BYTES) {
      console.error("payslip: could not download", error?.message);
      return false;
    }
    files.push({
      base64: Buffer.from(await file.arrayBuffer()).toString("base64"),
      mediaType: path.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg",
    });
  }

  // The person's other read slips, so changes from month to month can be noticed.
  const { data: others } = await supabase
    .from("payslips")
    .select("period, analysis")
    .neq("id", slip.id)
    .not("period", "is", null)
    .order("period", { ascending: false })
    .limit(3);
  const previous = (others ?? [])
    .filter((o) => o.analysis?.is_payslip)
    .map((o) =>
      JSON.stringify({
        period: o.period,
        gross: o.analysis.gross,
        net: o.analysis.net,
        hours: o.analysis.hours,
        hourly_rate: o.analysis.hourly_rate,
        lines: (o.analysis.lines ?? []).map((l: { original: string; amount: number; type: string }) => [l.original, l.amount, l.type]),
      }),
    )
    .join("\n");

  const language = LANGUAGES[lang] ?? "English";
  const analysis = await readPayslip(files, language, previous);
  if (!analysis) return false;

  const period = /^\d{4}-(0[1-9]|1[0-2])$/.test(analysis.period) ? analysis.period : null;
  const { error } = await createAdminClient()
    .from("payslips")
    .update({
      period,
      net_pay: analysis.is_payslip && analysis.net > 0 ? analysis.net : null,
      analysis,
      analysis_lang: lang,
    })
    .eq("id", slip.id);
  if (error) {
    console.error("payslip: could not save", error.message);
    return false;
  }
  return true;
}

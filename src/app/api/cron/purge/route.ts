import { connection, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Runs once a day (see vercel.json): erases deleted messages that were kept
// for staff for 90 days, and price-comparison requests 90 days after they were
// passed on. Safe to call at any time: it only ever removes
// content that is already past its date, and it returns no details.
export async function GET() {
  await connection();
  const admin = createAdminClient();

  const { error: leadsError } = await admin.rpc("purge_leads");
  if (leadsError) console.error("purge: leads failed", leadsError.message);

  const { data, error } = await admin.rpc("expired_archive");
  if (error) {
    console.error("purge: list failed", error.message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  const rows = (data ?? []) as { message_id: string; media_url: string | null }[];
  if (rows.length === 0) return NextResponse.json({ ok: true });

  // Files first: if that fails, the rows stay and tomorrow's run tries again.
  const files = rows.flatMap((r) => (r.media_url ? [r.media_url] : []));
  if (files.length) {
    const { error: filesError } = await admin.storage.from("chat-media").remove(files);
    if (filesError) {
      console.error("purge: files failed", filesError.message);
      return NextResponse.json({ ok: false }, { status: 500 });
    }
  }
  const { error: eraseError } = await admin.rpc("erase_archive", { p_messages: rows.map((r) => r.message_id) });
  if (eraseError) {
    console.error("purge: erase failed", eraseError.message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

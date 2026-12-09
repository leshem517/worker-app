import { NextResponse, type NextRequest } from "next/server";
import { isLocale, defaultLocale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/format";

// Google sends people back here after they approve the sign-in.
// We swap the one-time code for a session, then go to the home screen.
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/[lang]/auth/callback">,
) {
  const { lang: raw } = await params;
  const lang = isLocale(raw) ? raw : defaultLocale;
  const { origin, searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next")) ?? `/${lang}`;

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
    console.error("exchangeCodeForSession failed:", error.message);
  }
  return NextResponse.redirect(`${origin}/${lang}/login?error=auth`);
}

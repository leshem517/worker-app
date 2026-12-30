import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { CHATS_OPEN, HOME_PATH } from "@/lib/features";
import { defaultLocale, isLocale, LOCALE_COOKIE, locales, type Locale } from "@/i18n/config";

// Language from the browser settings, or English.
function browserLocale(request: NextRequest): Locale {
  const header = request.headers.get("accept-language") ?? "";
  for (const part of header.split(",")) {
    const base = part.split(";")[0].trim().toLowerCase().split("-")[0];
    if (isLocale(base)) return base;
  }
  return defaultLocale;
}

const CHAT_PAGES = /^\/[a-z]{2}(\/|\/(chat|new|join|add)(\/.*)?)?$/;

// Keeps the Supabase sign-in fresh on every page load
// (see https://supabase.com/docs/guides/auth/server-side/nextjs).
async function refreshSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Do not remove: this call refreshes an expiring sign-in. It checks the
  // sign-in's signature locally, so pages don't wait for the sign-in server.
  await supabase.auth.getClaims();
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const current = locales.find(
    (l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`),
  );

  if (!current) {
    // No language in the address. Returning visitors go to their language.
    // First-time visitors see the language picker, unless they opened a
    // specific page (like a friend's link): then use the browser's language.
    const saved = request.cookies.get(LOCALE_COOKIE)?.value;
    const rest = pathname === "/" ? "" : pathname;
    request.nextUrl.pathname =
      saved && isLocale(saved) ? `/${saved}${rest}`
      : rest ? `/${browserLocale(request)}${rest}`
      : `/${browserLocale(request)}/language`;
    return NextResponse.redirect(request.nextUrl);
  }

  // While chats are closed, their screens (the chat list is the home page)
  // and links to them lead to the first open screen.
  if (!CHATS_OPEN && CHAT_PAGES.test(pathname)) {
    request.nextUrl.pathname = `/${current}${HOME_PATH}`;
    request.nextUrl.search = "";
    return NextResponse.redirect(request.nextUrl);
  }

  const response = await refreshSession(request);

  // Remember the language once the person has picked one
  // (just looking at the picker doesn't count).
  const onPicker = pathname === `/${current}/language`;
  if (!onPicker && request.cookies.get(LOCALE_COOKIE)?.value !== current) {
    response.cookies.set(LOCALE_COOKIE, current, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
  }
  return response;
}

export const config = {
  // Skip Next.js internals and files such as icons, the manifest and images.
  matcher: ["/((?!_next|api|.*\\..*|manifest.webmanifest).*)"],
};

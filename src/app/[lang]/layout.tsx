import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import {
  Noto_Sans,
  Noto_Sans_Devanagari,
  Noto_Sans_Hebrew,
  Noto_Sans_Sinhala,
  Noto_Sans_Thai,
} from "next/font/google";
import { getDirection, isLocale, locales } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { BottomNav } from "@/components/bottom-nav";
import { Presence } from "@/components/presence";
import { CHATS_OPEN } from "@/lib/features";
import { ConsentGate } from "@/components/consent-gate";
import "../globals.css";

// One font per script. The browser picks the right one for each letter.
const notoLatin = Noto_Sans({ variable: "--font-latin", subsets: ["latin"] });
const notoHebrew = Noto_Sans_Hebrew({
  variable: "--font-hebrew",
  subsets: ["hebrew"],
  preload: false,
});
const notoDevanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  preload: false,
});
const notoThai = Noto_Sans_Thai({
  variable: "--font-thai",
  subsets: ["thai"],
  preload: false,
});
const notoSinhala = Noto_Sans_Sinhala({
  variable: "--font-sinhala",
  subsets: ["sinhala"],
  preload: false,
});

const fontVariables = [
  notoLatin,
  notoHebrew,
  notoDevanagari,
  notoThai,
  notoSinhala,
]
  .map((f) => f.variable)
  .join(" ");

export const metadata: Metadata = {
  title: "WorkerApp",
  description: "Important information for workers in Israel, in your language",
  appleWebApp: { capable: true, title: "WorkerApp", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3efff" },
    { media: "(prefers-color-scheme: dark)", color: "#171428" },
  ],
  width: "device-width",
  initialScale: 1,
};

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export default async function RootLayout({
  children,
  params,
}: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);

  return (
    <html
      lang={lang}
      dir={getDirection(lang)}
      className={`${fontVariables} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        {CHATS_OPEN && <Presence />}
        <Suspense fallback={null}>
          <BottomNav lang={lang} labels={t.nav} />
        </Suspense>
        <Suspense fallback={null}>
          <ConsentGate lang={lang} t={t.consent} />
        </Suspense>
      </body>
    </html>
  );
}

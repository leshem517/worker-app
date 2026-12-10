import Link from "next/link";
import { getDirection, type Locale } from "@/i18n/config";

// A screen title with a "back" arrow that points the right way in every language.
export function BackHeader({
  lang,
  href,
  backLabel,
  title,
  children,
}: {
  lang: Locale;
  href: string;
  backLabel: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-background/90 px-3 py-2 backdrop-blur-md">
      <Link href={href} aria-label={backLabel} className="rounded-full p-2 text-2xl leading-none hover:bg-surface">
        {getDirection(lang) === "rtl" ? "→" : "←"}
      </Link>
      <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{title}</h1>
      {children}
    </header>
  );
}

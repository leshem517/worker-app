import { Icon } from "@/components/icon";
import Link from "next/link";
import type { Locale } from "@/i18n/config";

// A screen title with a "back" arrow that points the right way in every language.
export function BackHeader({
  href,
  backLabel,
  title,
  children,
}: {
  lang: Locale;
  href: string;
  backLabel: string;
  title: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-10 flex items-center gap-2 bg-background/70 px-3 py-2 backdrop-blur-xl">
      <Link href={href} aria-label={backLabel} className="rounded-full p-2 text-2xl leading-none hover:bg-surface">
        <Icon name="back" />
      </Link>
      <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{title}</h1>
      {children}
    </header>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Labels = { chats: string; communities: string; myInfo: string; profile: string };

// The app's main sections, fixed to the bottom of the main screens.
// Screens that show it leave room at the bottom (pb-24).
export function BottomNav({ lang, labels }: { lang: string; labels: Labels }) {
  const path = usePathname();
  const tabs = [
    { href: `/${lang}`, icon: "💬", label: labels.chats, active: path === `/${lang}` },
    { href: `/${lang}/communities`, icon: "🌍", label: labels.communities, active: path.startsWith(`/${lang}/communities`) },
    { href: `/${lang}/my-info`, icon: "📁", label: labels.myInfo, active: path.startsWith(`/${lang}/my-info`) },
    { href: `/${lang}/profile`, icon: "👤", label: labels.profile, active: path.startsWith(`/${lang}/profile`) },
  ];
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
    >
      <ul className="mx-auto flex max-w-md">
        {tabs.map((tab) => (
          <li key={tab.href} className="flex-1">
            <Link
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
                tab.active ? "text-brand" : "text-muted"
              }`}
            >
              <span
                className={`flex h-8 w-14 items-center justify-center rounded-full text-xl ${
                  tab.active ? "bg-brand-soft" : ""
                }`}
              >
                {tab.icon}
              </span>
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

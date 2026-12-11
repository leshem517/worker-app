"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Labels = {
  chats: string;
  communities: string;
  myInfo: string;
  profile: string;
};

// The app's main sections, fixed to the bottom of the main screens.
// It floats a little above the bottom edge, with room on the sides.
// It's on every screen except sign-in and inside a chat (which has its own
// typing bar), and leaves room under the page so nothing hides behind it.
const HIDDEN =
  /^\/[a-z]{2}(\/(login|language|auth|join|staff)(\/.*)?|\/chat\/[^/]+|\/my-info\/(documents|addresses|salary)\/[^/]+(\/.*)?)$/;

export function BottomNav({ lang, labels }: { lang: string; labels: Labels }) {
  const path = usePathname();
  if (HIDDEN.test(path)) return null;
  const tabs = [
    {
      href: `/${lang}`,
      icon: "💬",
      label: labels.chats,
      active: path === `/${lang}`,
    },
    {
      href: `/${lang}/communities`,
      icon: "🌍",
      label: labels.communities,
      active: path.startsWith(`/${lang}/communities`),
    },
    {
      href: `/${lang}/my-info`,
      icon: "📁",
      label: labels.myInfo,
      active: path.startsWith(`/${lang}/my-info`),
    },
    {
      href: `/${lang}/profile`,
      icon: "👤",
      label: labels.profile,
      active: path.startsWith(`/${lang}/profile`),
    },
  ];
  return (
    <>
      <div aria-hidden="true" className="h-32 shrink-0" />
      <nav
        aria-label="Main"
        className="fixed inset-x-3 bottom-[max(2.5rem,calc(env(safe-area-inset-bottom)+1.25rem))] z-20 mx-auto max-w-md rounded-3xl border border-line bg-background/90 px-1 shadow-soft backdrop-blur-md"
      >
        <ul className="flex">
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
    </>
  );
}

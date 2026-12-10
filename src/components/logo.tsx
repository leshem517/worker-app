// The app's mark: two overlapping speech bubbles (two languages, one conversation).
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c3aed" />
          <stop offset="1" stopColor="#4f46e5" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#logo-bg)" />
      <path
        d="M14 18h24a6 6 0 0 1 6 6v10a6 6 0 0 1-6 6H26l-7 6v-6h-5a6 6 0 0 1-6-6V24a6 6 0 0 1 6-6z"
        fill="#fff"
      />
      <path
        d="M46 26h4a6 6 0 0 1 6 6v9a6 6 0 0 1-6 6h-2v5l-6-5h-9a6 6 0 0 1-5.2-3H38a8 8 0 0 0 8-8z"
        fill="#c4b5fd"
      />
      <circle cx="19" cy="29" r="2.6" fill="#6d28d9" />
      <circle cx="26" cy="29" r="2.6" fill="#6d28d9" />
      <circle cx="33" cy="29" r="2.6" fill="#6d28d9" />
    </svg>
  );
}

export function Logo({ name }: { name: string }) {
  return (
    <span className="flex items-center gap-2">
      <LogoMark size={34} />
      <span className="text-xl font-extrabold tracking-tight">{name}</span>
    </span>
  );
}

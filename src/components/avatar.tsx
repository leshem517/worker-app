// Round profile picture, or the first letter of the name when there's no photo.
export function Avatar({
  url,
  name,
  size = 96,
}: {
  url: string | null;
  name: string;
  size?: number;
}) {
  const style = { width: size, height: size };
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- photos come from Supabase storage
      <img src={url} alt="" style={style} className="shrink-0 rounded-full object-cover bg-surface" />
    );
  }
  return (
    <span
      aria-hidden="true"
      style={{ ...style, fontSize: size * 0.42, backgroundImage: gradientFor(name) }}
      className="flex shrink-0 items-center justify-center rounded-full font-bold text-white"
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

// Each name gets its own gentle color, so people are easy to tell apart.
const GRADIENTS = [
  ["#7c3aed", "#4f46e5"],
  ["#db2777", "#9333ea"],
  ["#0891b2", "#4f46e5"],
  ["#ea580c", "#db2777"],
  ["#059669", "#0891b2"],
  ["#6366f1", "#a855f7"],
];
function gradientFor(name: string) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.codePointAt(0)!) | 0;
  const [a, b] = GRADIENTS[Math.abs(hash) % GRADIENTS.length];
  return `linear-gradient(135deg, ${a}, ${b})`;
}

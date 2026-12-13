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
      style={{ ...style, fontSize: size * 0.42, ...colorsFor(name) }}
      className="flex shrink-0 items-center justify-center rounded-full font-bold"
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

// Each name gets its own gentle color, so people are easy to tell apart.
const GRADIENTS = [
  ["#ddd5ff", "#c9d8ff", "#5b4cb8"],
  ["#ffdcec", "#e6d8ff", "#9a4580"],
  ["#d0eefb", "#d3dcff", "#356b9f"],
  ["#ffe5cf", "#ffd9e4", "#a05a38"],
  ["#d0f2e4", "#cfeaf8", "#2b7569"],
  ["#dfe0ff", "#efd9fb", "#6650b0"],
];
function colorsFor(name: string) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.codePointAt(0)!) | 0;
  const [a, b, color] = GRADIENTS[Math.abs(hash) % GRADIENTS.length];
  return { backgroundImage: `linear-gradient(135deg, ${a}, ${b})`, color };
}

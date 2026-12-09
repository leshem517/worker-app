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
      <img src={url} alt="" style={style} className="rounded-full object-cover bg-surface" />
    );
  }
  return (
    <span
      aria-hidden="true"
      style={{ ...style, fontSize: size * 0.42 }}
      className="flex items-center justify-center rounded-full bg-brand font-bold text-white"
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

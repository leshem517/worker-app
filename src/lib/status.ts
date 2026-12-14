import type { IconName } from "@/components/icon";
import type { Dictionary } from "@/i18n/dictionaries";

// Ready-made statuses are saved by name, so each reader sees them in their
// own language. Anything else is shown exactly as it was written.
export const STATUS_PRESETS = {
  available: "checkCircle",
  work: "work",
  busy: "ban",
  home: "home",
  rest: "rest",
  vacation: "vacation",
} as const satisfies Record<string, IconName>;
export type StatusPreset = keyof typeof STATUS_PRESETS;

export const STATUS_MAX = 60;
const PREFIX = "preset:";

export const presetValue = (p: StatusPreset) => PREFIX + p;

export function readStatus(
  value: string | null | undefined,
  t: Dictionary["me"],
): { text: string; icon: IconName | null } | null {
  if (!value) return null;
  const name = value.startsWith(PREFIX) ? value.slice(PREFIX.length) : "";
  if (name && Object.keys(STATUS_PRESETS).includes(name)) {
    const preset = name as StatusPreset;
    return { text: t[preset], icon: STATUS_PRESETS[preset] };
  }
  return { text: value, icon: null };
}

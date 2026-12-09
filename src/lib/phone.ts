// Turns what people type into the international format SMS services need.
// Israeli numbers can be typed the local way: 050-123-4567 -> +972501234567.
// Numbers from other countries must start with + and the country code.
export function toInternationalPhone(input: string): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, "");

  let full: string;
  if (trimmed.startsWith("+")) full = digits;
  else if (digits.startsWith("00")) full = digits.slice(2);
  else if (digits.startsWith("0")) full = "972" + digits.slice(1);
  else if (digits.startsWith("972")) full = digits;
  else return null;

  // Israeli mobile numbers: 972 + 5X + 7 digits.
  if (full.startsWith("972") && !/^9725\d{8}$/.test(full)) return null;
  if (full.length < 8 || full.length > 15) return null;
  return "+" + full;
}

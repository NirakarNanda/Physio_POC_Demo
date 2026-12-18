// Phone normalization — DB_DESIGN.md: phones are stored as plain digits,
// `91XXXXXXXXXX` (no `+`, no spaces). The same form is the WhatsApp number
// for the PT report (wa.me/<digits>).

/** Normalize an Indian mobile to `91XXXXXXXXXX`. Returns null when invalid.
 *  Accepts the forms people actually type: 9876543210, 09876543210,
 *  +91 98765 43210, 919876543210. */
export function normalizeIndianPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, "");
  let ten = digits;
  if (digits.length === 12 && digits.startsWith("91")) ten = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) ten = digits.slice(1);
  if (/^[6-9]\d{9}$/.test(ten)) return `91${ten}`;
  return null;
}

/** Best-effort normalization for stored phone fields: Indian mobiles become
 *  `91XXXXXXXXXX`; anything else is kept trimmed as-is. */
export function storePhone(raw: string): string {
  return normalizeIndianPhone(raw) ?? raw.trim();
}

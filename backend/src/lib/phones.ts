// Phone normalization — DB_DESIGN.md: phones are stored as plain digits,
// `91XXXXXXXXXX` (no `+`, no spaces). The same form is the WhatsApp number
// for the PT report (wa.me/<digits>).

/** Normalize an Indian mobile to `91XXXXXXXXXX`. Returns null when invalid. */
export function normalizeIndianPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, "");
  const ten = digits.startsWith("91") && digits.length === 12 ? digits.slice(2) : digits;
  if (/^[6-9]\d{9}$/.test(ten)) return `91${ten}`;
  return null;
}

/** Best-effort normalization for stored phone fields: Indian mobiles become
 *  `91XXXXXXXXXX`; anything else is kept trimmed as-is. */
export function storePhone(raw: string): string {
  return normalizeIndianPhone(raw) ?? raw.trim();
}

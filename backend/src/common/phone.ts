// Puts phone numbers in one form so the same person is found whichever way the number
// was typed. Ethiopian numbers become +251XXXXXXXXX; other international numbers keep
// their country code. Anything else is only trimmed.
export function normalisePhone(input: string | null | undefined): string | null {
  const raw = input?.trim();
  if (!raw) return null;
  const compact = raw.replace(/[\s().-]/g, '');
  const digits = compact.replace(/^\+/, '').replace(/^00/, '');
  if (!/^\d+$/.test(digits)) return raw;
  if (/^(251)0?[1-9]\d{8}$/.test(digits)) return `+251${digits.slice(-9)}`;
  if (/^0[1-9]\d{8}$/.test(compact)) return `+251${compact.slice(1)}`;
  if (/^[79]\d{8}$/.test(compact)) return `+251${compact}`;
  if (/^(\+|00)\d{8,15}$/.test(compact)) return `+${digits}`;
  return raw;
}

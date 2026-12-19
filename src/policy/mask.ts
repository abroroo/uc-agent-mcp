const EMAIL = /([a-z0-9])[a-z0-9._%+-]*@([a-z0-9.-]+\.[a-z]{2,})/gi;

// Dates are matched first so that "2026-12-16" is not mistaken for a phone number.
const DATE_OR_PHONE =
  /(?<!\d)(\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))(?!\d)|\+?\(?\d[\d \u00a0().-]{5,}\d/g;

export function maskText(text: string): string {
  return text
    .replace(EMAIL, '$1***@$2')
    .replace(DATE_OR_PHONE, (match: string, date: string | undefined) => {
      if (date) return match;
      const digits = match.replace(/\D/g, '');
      return digits.length >= 7 ? `***-${digits.slice(-4)}` : match;
    });
}

/** Masks phone numbers and emails in every string of a JSON-like value. */
export function maskDeep(value: unknown): unknown {
  if (typeof value === 'string') return maskText(value);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(maskDeep);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, maskDeep(item)]));
  }
  return value;
}

/** Telefonu E.164'e çevirir (varsayılan ülke TR). Geçersizse null. */
export function normalizePhone(input: string): string | null {
  const plus = input.trim().startsWith('+');
  let digits = input.replace(/\D/g, '');
  if (!plus) {
    if (digits.startsWith('00')) digits = digits.slice(2);
    else if (digits.startsWith('0') && digits.length === 11) digits = `90${digits.slice(1)}`;
    else if (digits.length === 10) digits = `90${digits}`;
  }
  return /^[1-9]\d{9,14}$/.test(digits) ? `+${digits}` : null;
}

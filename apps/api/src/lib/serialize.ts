/** Yanıt şemaları ISO metni ister; Date alanlarını bununla çevirin. */
export function iso(d: Date): string;
export function iso(d: Date | null | undefined): string | null;
export function iso(d: Date | null | undefined): string | null {
  return d ? d.toISOString() : null;
}

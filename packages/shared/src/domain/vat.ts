import { allocate } from './money';

/** KDV dahil tutarın içindeki KDV. bp: baz puan (1000 = %10). */
export function vatFromGross(gross: number, rateBp: number): number {
  return Math.round((gross * rateBp) / (10000 + rateBp));
}

/** KDV hariç tutara KDV ekler (SaaS faturaları). */
export function addVat(net: number, rateBp: number): { net: number; vat: number; total: number } {
  const vat = Math.round((net * rateBp) / 10000);
  return { net, vat, total: net + vat };
}

export interface CheckLine {
  qty: number;
  unitPrice: number;
  vatRateBp: number;
  voided?: boolean;
}

export interface CheckTotals {
  subtotal: number;
  discount: number;
  total: number;
  taxTotal: number;
  byRate: { rateBp: number; gross: number; vat: number }[];
}

/**
 * Adisyon toplamı. İptal/void kalemler çağıran tarafından `voided` ile işaretlenir.
 * İndirim ara toplamı aşamaz; KDV oranlarına en büyük kalan yöntemiyle dağıtılır.
 */
export function computeCheckTotals(lines: readonly CheckLine[], discount = 0): CheckTotals {
  const groups = new Map<number, number>();
  for (const l of lines) {
    if (l.voided) continue;
    groups.set(l.vatRateBp, (groups.get(l.vatRateBp) ?? 0) + l.qty * l.unitPrice);
  }
  const rates = [...groups.keys()].sort((a, b) => a - b);
  const grosses = rates.map((r) => groups.get(r)!);
  const subtotal = grosses.reduce((a, b) => a + b, 0);
  const applied = Math.min(Math.max(discount, 0), subtotal);
  const shares = allocate(applied, grosses);
  const byRate = rates.map((rateBp, i) => {
    const gross = grosses[i]! - shares[i]!;
    return { rateBp, gross, vat: vatFromGross(gross, rateBp) };
  });
  return {
    subtotal,
    discount: applied,
    total: subtotal - applied,
    taxTotal: byRate.reduce((a, b) => a + b.vat, 0),
    byRate,
  };
}

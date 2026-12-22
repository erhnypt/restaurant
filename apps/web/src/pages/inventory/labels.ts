import type { MovementType, PurchaseOrder } from '@sofra/shared';
import type { Tone } from '../../ui';

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  sale: 'Satış', sale_reversal: 'Satış iadesi', purchase: 'Alış', count: 'Sayım', waste: 'Fire',
};
export const PO_STATUS: Record<PurchaseOrder['status'], { label: string; tone: Tone }> = {
  draft: { label: 'Taslak', tone: 'neutral' },
  ordered: { label: 'Yolda', tone: 'preparing' },
  received: { label: 'Teslim alındı', tone: 'ready' },
  cancelled: { label: 'İptal', tone: 'late' },
};
export const UNITS = [{ value: 'kg', label: 'kg' }, { value: 'lt', label: 'lt' }, { value: 'adet', label: 'adet' }];

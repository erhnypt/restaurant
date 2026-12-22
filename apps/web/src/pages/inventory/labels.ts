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
/** Kategori noktası; ada göre sıralı kategorilere sırayla verilir. */
export const CATEGORY_COLORS = ['var(--mint-b)', 'var(--butter-b)', 'var(--peach-b)', 'var(--chart-4)', 'var(--chart-context)'];

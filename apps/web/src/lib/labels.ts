import type { BillingMethod, PlanFeature, Role, SubscriptionStatus } from '@sofra/shared';

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'İşletme sahibi', manager: 'Müdür', cashier: 'Kasiyer', waiter: 'Garson', kitchen: 'Mutfak',
};
export const SUBSCRIPTION_LABELS: Record<SubscriptionStatus, string> = {
  trialing: 'Deneme', active: 'Aktif', past_due: 'Ödeme gecikti', read_only: 'Salt okunur',
  suspended: 'Askıda', cancelled: 'İptal edildi',
};
export const FEATURE_LABELS: Record<PlanFeature, string> = {
  inventory: 'Stok ve satın alma', staff: 'Personel ve vardiya', reports_advanced: 'Gelişmiş raporlar',
};
export const METHOD_LABELS: Record<BillingMethod, string> = {
  bank_transfer: 'Havale/EFT', cash: 'Nakit', card_manual: 'Kart (elle)', other: 'Diğer',
};

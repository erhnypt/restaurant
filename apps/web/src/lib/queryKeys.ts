import type { SseTopic } from '@sofra/shared';

/**
 * Sorgu anahtarı kuralı: İLK eleman aşağıdaki köklerden biri olmalı; SSE tazelemesi köke göre yapılır.
 *   useQuery({ queryKey: qk.orders('board'), ... })  →  ['orders', 'board']
 */
const root = <R extends string>(name: R) => (...rest: unknown[]) => [name, ...rest] as const;

export const qk = {
  me: ['me'] as const,
  overview: root('overview'),
  activity: root('activity'),
  alerts: root('alerts'),
  search: root('search'),
  orders: root('orders'),
  checks: root('checks'),
  floor: root('floor'),
  sections: root('sections'),
  tables: root('tables'),
  waitlist: root('waitlist'),
  reservations: root('reservations'),
  guests: root('guests'),
  menu: root('menu'),
  inventory: root('inventory'),
  purchaseOrders: root('purchase-orders'),
  staff: root('staff'),
  shifts: root('shifts'),
  reports: root('reports'),
  settings: root('settings'),
  users: root('users'),
  subscription: root('subscription'),
  platform: root('platform'),
  public: root('public'),
};

export const TOPIC_ROOTS: Record<SseTopic, readonly string[]> = {
  orders: ['orders', 'checks', 'floor', 'overview', 'activity', 'alerts', 'reports'],
  checks: ['checks', 'orders', 'floor', 'guests', 'overview', 'activity', 'reports'],
  floor: ['floor', 'sections', 'tables', 'overview'],
  reservations: ['reservations', 'floor', 'guests', 'overview', 'activity', 'alerts'],
  waitlist: ['waitlist', 'floor'],
  menu: ['menu', 'overview', 'alerts'],
  inventory: ['inventory', 'purchase-orders', 'menu', 'overview', 'alerts'],
  staff: ['staff', 'shifts', 'floor', 'reports'],
  settings: ['me', 'settings', 'users'],
  subscription: ['me', 'subscription'],
};

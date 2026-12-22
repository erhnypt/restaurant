import type { Permission, PlanFeature } from '@sofra/shared';

export interface NavItem {
  path: string;
  /** Sekme ve palet adı. */
  label: string;
  /** Sayfa başlığı (h1); Shell basar. */
  title: string;
  /** Üst sekme hapında yer alır mı. */
  tab: boolean;
  /** Yoksa herkese açık. */
  permission?: Permission;
  feature?: PlanFeature;
}

export const NAV: NavItem[] = [
  { path: '/', label: 'Genel Bakış', title: 'Genel Bakış', tab: true, permission: 'overview.read' },
  { path: '/mutfak', label: 'Mutfak', title: 'Mutfak Panosu', tab: true, permission: 'orders.read' },
  { path: '/salon', label: 'Salon', title: 'Salon Planı', tab: true, permission: 'floor.read' },
  { path: '/rezervasyonlar', label: 'Rezervasyon', title: 'Rezervasyon ve Misafirler', tab: true, permission: 'reservations.read' },
  { path: '/misafirler', label: 'Misafirler', title: 'Misafir Defteri', tab: false, permission: 'guests.read' },
  { path: '/menu', label: 'Menü', title: 'Menü', tab: true, permission: 'menu.read' },
  { path: '/stok', label: 'Stok', title: 'Stok ve Tedarik', tab: true, permission: 'inventory.read', feature: 'inventory' },
  { path: '/personel', label: 'Personel', title: 'Ekip ve Vardiya', tab: true, permission: 'shifts.read', feature: 'staff' },
  { path: '/raporlar', label: 'Raporlar', title: 'Satış Raporları', tab: true, permission: 'reports.read' },
  { path: '/ayarlar', label: 'Ayarlar', title: 'Ayarlar', tab: false },
];

export const matchesPath = (path: string, pathname: string) =>
  path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`);

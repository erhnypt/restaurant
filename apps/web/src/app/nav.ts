import type { Permission, PlanFeature } from '@sofra/shared';
import {
  BookOpen, CalendarDays, ChartColumn, ChefHat, ContactRound, LayoutDashboard, Package, Settings, SquareStack, Users,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  path: string;
  label: string;
  short?: string;
  icon: LucideIcon;
  group: 'Servis' | 'İşletme' | 'Yönetim';
  /** Yoksa herkese açık. */
  permission?: Permission;
  feature?: PlanFeature;
}

export const NAV: NavItem[] = [
  { path: '/', label: 'Genel Bakış', short: 'Özet', icon: LayoutDashboard, group: 'Servis', permission: 'overview.read' },
  { path: '/mutfak', label: 'Mutfak', icon: ChefHat, group: 'Servis', permission: 'orders.read' },
  { path: '/salon', label: 'Salon', icon: SquareStack, group: 'Servis', permission: 'floor.read' },
  { path: '/rezervasyonlar', label: 'Rezervasyon', icon: CalendarDays, group: 'Servis', permission: 'reservations.read' },
  { path: '/misafirler', label: 'Misafirler', icon: ContactRound, group: 'Servis', permission: 'guests.read' },
  { path: '/menu', label: 'Menü', icon: BookOpen, group: 'İşletme', permission: 'menu.read' },
  { path: '/stok', label: 'Stok', icon: Package, group: 'İşletme', permission: 'inventory.read', feature: 'inventory' },
  { path: '/personel', label: 'Personel', icon: Users, group: 'İşletme', permission: 'shifts.read', feature: 'staff' },
  { path: '/raporlar', label: 'Raporlar', icon: ChartColumn, group: 'Yönetim', permission: 'reports.read' },
  { path: '/ayarlar', label: 'Ayarlar', icon: Settings, group: 'Yönetim' },
];

export const NAV_GROUPS = ['Servis', 'İşletme', 'Yönetim'] as const;
/** Mobil alt çubuk (izinli olanlar); kalanı "Diğer". */
export const BOTTOM_PATHS = ['/', '/mutfak', '/salon', '/rezervasyonlar'];
export const EXTRA_TITLES: Record<string, string> = { '/misafirler': 'Misafirler' };

import type { Channel, OrderStatus, PaymentMethod, Reservation, Station, TableStatus } from '@sofra/shared';
import {
  Armchair, Bike, CalendarClock, CheckCheck, CircleCheck, CircleDashed, CircleDot, Clock, Flame, Receipt, ShoppingBag,
  Sparkles, Users, UtensilsCrossed, XCircle, type LucideIcon,
} from 'lucide-react';
import { Chip, type Tone } from '../../ui';

type Meta = { label: string; tone: Tone; icon: LucideIcon };

export const ORDER_META: Record<OrderStatus, Meta> = {
  new: { label: 'Yeni', tone: 'new', icon: CircleDot },
  preparing: { label: 'Hazırlanıyor', tone: 'preparing', icon: Flame },
  ready: { label: 'Hazır', tone: 'ready', icon: CircleCheck },
  served: { label: 'Servis edildi', tone: 'neutral', icon: CheckCheck },
  cancelled: { label: 'İptal', tone: 'late', icon: XCircle },
};
export const TABLE_META: Record<TableStatus, Meta> = {
  free: { label: 'Boş', tone: 'neutral', icon: CircleDashed },
  reserved: { label: 'Rezerve', tone: 'primary', icon: CalendarClock },
  seated: { label: 'Oturdu', tone: 'new', icon: Users },
  dining: { label: 'Serviste', tone: 'preparing', icon: UtensilsCrossed },
  bill: { label: 'Hesap istendi', tone: 'late', icon: Receipt },
  cleaning: { label: 'Temizlenecek', tone: 'ready', icon: Sparkles },
};
export const RESERVATION_META: Record<Reservation['status'], Meta> = {
  pending: { label: 'Onay bekliyor', tone: 'preparing', icon: Clock },
  confirmed: { label: 'Onaylı', tone: 'new', icon: CircleCheck },
  seated: { label: 'Oturdu', tone: 'ready', icon: Armchair },
  completed: { label: 'Tamamlandı', tone: 'neutral', icon: CheckCheck },
  no_show: { label: 'Gelmedi', tone: 'late', icon: XCircle },
  cancelled: { label: 'İptal', tone: 'neutral', icon: XCircle },
};
export const CHANNEL_META: Record<Channel, { label: string; icon: LucideIcon }> = {
  dine_in: { label: 'Salon', icon: UtensilsCrossed },
  takeaway: { label: 'Paket', icon: ShoppingBag },
  delivery: { label: 'Kurye', icon: Bike },
};
export const STATION_LABELS: Record<Station, string> = {
  hot: 'Sıcak', cold: 'Soğuk', grill: 'Izgara', oven: 'Fırın', bar: 'Bar', dessert: 'Tatlı',
};
export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'Nakit', card: 'Kart', meal_card: 'Yemek kartı', transfer: 'Havale/EFT',
};

export const TONE_TEXT: Record<Tone, string> = {
  neutral: 'text-muted', primary: 'text-primary', new: 'text-status-new', preparing: 'text-status-preparing',
  ready: 'text-status-ready', late: 'text-status-late',
};

export function StatusChip({ meta }: { meta: Meta }) {
  return <Chip tone={meta.tone} icon={meta.icon}>{meta.label}</Chip>;
}

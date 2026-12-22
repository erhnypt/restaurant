import type { Channel, OrderStatus, PaymentMethod, Reservation, Station, TableStatus } from '@sofra/shared';
import {
  Armchair, Bike, CalendarClock, CheckCheck, CircleCheck, CircleDashed, CircleDot, Clock, Flame, Receipt, ShoppingBag,
  Sparkles, Users, UtensilsCrossed, XCircle, type LucideIcon,
} from 'lucide-react';
import { Chip, type TileTone, type Tone } from '../../ui';

type Meta = { label: string; tone: Tone; tile: TileTone; icon: LucideIcon };

export const ORDER_META: Record<OrderStatus, Meta> = {
  new: { label: 'Yeni', tone: 'new', tile: 'butter', icon: CircleDot },
  preparing: { label: 'Hazırlanıyor', tone: 'preparing', tile: 'peach', icon: Flame },
  ready: { label: 'Hazır', tone: 'ready', tile: 'mint', icon: CircleCheck },
  served: { label: 'Servis edildi', tone: 'slate', tile: 'slate', icon: CheckCheck },
  cancelled: { label: 'İptal', tone: 'late', tile: 'hatched', icon: XCircle },
};
export const TABLE_META: Record<TableStatus, Meta> = {
  free: { label: 'Boş', tone: 'neutral', tile: 'outline', icon: CircleDashed },
  reserved: { label: 'Rezerve', tone: 'slate', tile: 'slate', icon: CalendarClock },
  seated: { label: 'Oturdu', tone: 'new', tile: 'butter', icon: Users },
  dining: { label: 'Serviste', tone: 'preparing', tile: 'peach', icon: UtensilsCrossed },
  bill: { label: 'Hesap istendi', tone: 'ready', tile: 'mint', icon: Receipt },
  cleaning: { label: 'Temizlenecek', tone: 'neutral', tile: 'hatched', icon: Sparkles },
};
export const RESERVATION_META: Record<Reservation['status'], Meta> = {
  pending: { label: 'Onay bekliyor', tone: 'new', tile: 'butter', icon: Clock },
  confirmed: { label: 'Onaylı', tone: 'ready', tile: 'mint', icon: CircleCheck },
  seated: { label: 'Oturdu', tone: 'preparing', tile: 'peach', icon: Armchair },
  completed: { label: 'Tamamlandı', tone: 'slate', tile: 'slate', icon: CheckCheck },
  no_show: { label: 'Gelmedi', tone: 'late', tile: 'hatched', icon: XCircle },
  cancelled: { label: 'İptal', tone: 'neutral', tile: 'hatched', icon: XCircle },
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
  neutral: 'text-muted', primary: 'text-accent-text', new: 'text-status-new', preparing: 'text-status-preparing',
  ready: 'text-status-ready', slate: 'text-muted', late: 'text-status-late',
};

export function StatusChip({ meta }: { meta: Meta }) {
  return <Chip tone={meta.tone} icon={meta.icon}>{meta.label}</Chip>;
}

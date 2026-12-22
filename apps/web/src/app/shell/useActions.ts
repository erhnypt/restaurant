import { CalendarPlus, ContactRound, Plus, Receipt, type LucideIcon } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useSession } from '../session';

export interface QuickAction {
  id: string;
  label: string;
  icon: LucideIcon;
  run: () => void;
}

/** "Yeni" menüsü ve ⌘K'nin ortak eylemleri. Form sayfaları `?yeni=1` ile açar. */
export function useQuickActions(openOrder: () => void): QuickAction[] {
  const { canWrite } = useSession();
  const navigate = useNavigate();
  const go = (to: string) => () => void navigate(to);
  return [
    canWrite('orders.create') && { id: 'order', label: 'Yeni sipariş', icon: Receipt, run: openOrder },
    canWrite('reservations.write') && { id: 'reservation', label: 'Yeni rezervasyon', icon: CalendarPlus, run: go('/rezervasyonlar?yeni=1') },
    canWrite('guests.write') && { id: 'guest', label: 'Yeni misafir', icon: ContactRound, run: go('/misafirler?yeni=1') },
    canWrite('menu.write') && { id: 'product', label: 'Yeni ürün', icon: Plus, run: go('/menu?yeni=1') },
  ].filter((a): a is QuickAction => !!a);
}

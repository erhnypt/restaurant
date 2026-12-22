import type { alertsResponse } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Bell, CalendarClock, ChefHat, CreditCard, Package, Utensils } from 'lucide-react';
import type { z } from 'zod';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatDateTime } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { EmptyState, ErrorState, IconButton, Popover, Skeleton } from '../../ui';

type Alerts = z.infer<typeof alertsResponse>;
const ICONS = { low_stock: Package, late_ticket: ChefHat, sold_out: Utensils, unassigned_reservation: CalendarClock, subscription: CreditCard };

export function Notifications() {
  const q = useQuery({ queryKey: qk.alerts(), queryFn: () => api.get<Alerts>('/alerts') });
  const items = q.data?.data ?? [];
  return (
    <Popover
      label="Bildirimler"
      trigger={
        <IconButton variant="secondary" label={items.length ? `Bildirimler (${items.length})` : 'Bildirimler'} className="relative">
          <Bell className="size-5" />
          {items.length > 0 && <span aria-hidden className="absolute top-2 right-2 size-2.5 rounded-full bg-primary" />}
        </IconButton>
      }
    >
      <h2 className="border-b border-line px-4 py-3 text-base font-bold">Bildirimler</h2>
      {q.isPending ? (
        <Skeleton className="m-4 h-20" />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState icon={Bell} title="Bildirim yok" description="Azalan stok ve geciken fişler burada görünür." />
      ) : (
        <ul className="divide-y divide-line">
          {items.map((a, i) => {
            const Icon = ICONS[a.type];
            return (
              <li key={i} className="flex gap-3 px-4 py-3">
                <Icon aria-hidden className={cn('mt-0.5 size-4 shrink-0', a.severity === 'danger' ? 'text-status-late' : a.severity === 'warning' ? 'text-status-preparing' : 'text-muted')} />
                <div>
                  <p className="font-semibold">{a.title}</p>
                  <p className="text-xs text-muted">{formatDateTime(a.at)}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Popover>
  );
}

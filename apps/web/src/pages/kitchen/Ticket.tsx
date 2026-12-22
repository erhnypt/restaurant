import { useDraggable } from '@dnd-kit/core';
import { advancePermission, type Order, type OrderStatus } from '@sofra/shared';
import { Bell, Check, Ellipsis, Flame, GripVertical, Timer as TimerIcon, TriangleAlert, Zap, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useSession } from '../../app/session';
import { CHANNEL_META, ORDER_META } from '../../features/order-entry/labels';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatMoney } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Avatar, Button, InnerPanel, Menu, Tile, type MenuItem } from '../../ui';

export const NEXT: Partial<Record<OrderStatus, { to: OrderStatus; label: string; icon: LucideIcon; variant: 'dark' | 'white' }>> = {
  new: { to: 'preparing', label: 'Başla', icon: Flame, variant: 'dark' },
  preparing: { to: 'ready', label: 'Hazır', icon: Bell, variant: 'white' },
  ready: { to: 'served', label: 'Servis et', icon: Check, variant: 'white' },
};
export const PREV: Partial<Record<OrderStatus, OrderStatus>> = { preparing: 'new', ready: 'preparing', served: 'ready' };

export const ticketPlace = (o: Order) =>
  o.tableLabel ? `Masa ${o.tableLabel}` : `${CHANNEL_META[o.channel].label}${o.customerName ? ` · ${o.customerName}` : ''}`;

export const orderTotal = (o: Order) => o.items.reduce((s, i) => (i.voidedAt ? s : s + i.qty * i.unitPrice), 0);
export const itemCount = (o: Order) => o.items.reduce((s, i) => (i.voidedAt ? s : s + i.qty), 0);

export function useNow(ms = 15_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/**
 * Fiş süresi (dakika). Gecikme mutfağın süresidir (API özetiyle aynı tanım): hazır fiş gecikmiş sayılmaz.
 * Servis edilende toplam hazırlık süresi.
 */
export function TimeChip({ order, targetMin, className }: { order: Order; targetMin: number; className?: string }) {
  const now = useNow();
  const served = order.status === 'served';
  const end = served ? Date.parse(order.servedAt ?? order.createdAt) : now;
  const min = Math.max(0, Math.floor((end - Date.parse(order.createdAt)) / 60_000));
  const late = !served && order.status !== 'ready' && min >= targetMin;
  const Icon = served ? Check : late ? TriangleAlert : TimerIcon;
  return (
    <span className={cn('num inline-flex h-[26px] items-center gap-1 rounded-full px-2.5 text-13 font-semibold whitespace-nowrap', late ? 'bg-(--chip-late-bg) text-(--chip-late-fg)' : 'bg-surface-2', className)}>
      <Icon aria-hidden className="size-3.5" />
      {min} dk
      {late && <span className="sr-only">gecikti</span>}
      {served && <span className="sr-only">içinde servis edildi</span>}
    </span>
  );
}

export const RushChip = () => (
  <span className="inline-flex h-[26px] items-center gap-1 rounded-full bg-ink-navy px-2.5 text-13 font-bold text-white">
    <Zap aria-hidden className="size-3.5" />Acil
  </span>
);

const DOTS = 'hit grid size-[38px] shrink-0 place-items-center rounded-full border border-line transition-colors hover:bg-surface-2';

/** Fiş üstündeki … menüsü: aç, bir adım geri al, acil işareti. */
export function TicketMenu({ order, onOpen, onMove }: { order: Order; onOpen: () => void; onMove: (to: OrderStatus) => void }) {
  const { canWrite } = useSession();
  const rush = useApiMutation({
    mutationFn: (isRush: boolean) => api.patch(`/orders/${order.id}`, { isRush }),
    invalidate: [qk.orders()],
    successMessage: 'Fiş güncellendi.',
  });
  const prev = PREV[order.status];
  const items: MenuItem[] = [{ label: 'Fişi aç', onSelect: onOpen }];
  if (prev && canWrite(advancePermission(order.status, prev))) items.push({ label: 'Bir adım geri al', onSelect: () => onMove(prev) });
  if (canWrite('orders.create') && order.status !== 'served') {
    items.push({ label: order.isRush ? 'Acil işaretini kaldır' : 'Acil yap', onSelect: () => rush.mutate(!order.isRush) });
  }
  return (
    <Menu
      items={items}
      trigger={<button type="button" aria-label={`#${order.number} menüsü`} className={DOTS}><Ellipsis aria-hidden className="size-4" /></button>}
    />
  );
}

export function Ticket({ order, targetMin, station, onOpen, onMove, dragHandle, overlay }: {
  order: Order; targetMin: number; station: string; onOpen: () => void; onMove: (to: OrderStatus) => void; dragHandle?: ReactNode;
  /** Sürükleme kopyası: testid ve ekran okuyucu yok. */
  overlay?: boolean;
}) {
  const { canWrite } = useSession();
  const next = NEXT[order.status];
  const Channel = CHANNEL_META[order.channel].icon;
  const items = order.items.filter((i) => !i.voidedAt && (station === '' || i.station === station));
  const shown = items.slice(0, 6);
  return (
    <article
      {...(overlay ? { 'aria-hidden': true } : { 'aria-label': `Fiş ${order.number}, ${ticketPlace(order)}`, 'data-testid': 'ticket', 'data-status': order.status })}
    >
      <Tile tone={ORDER_META[order.status].tile} className="space-y-2.5">
        <div className="flex items-start gap-1.5">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {dragHandle}
            <span className="num inline-flex h-[26px] items-center rounded-full bg-surface-2 px-2.5 text-13 font-bold">#{order.number}</span>
            <TimeChip order={order} targetMin={targetMin} />
            {order.isRush && <RushChip />}
          </div>
          <TicketMenu order={order} onOpen={onOpen} onMove={onMove} />
        </div>
        <button type="button" onClick={onOpen} className="flex min-h-11 w-full items-center gap-2.5 text-left">
          <span className="grid size-7 shrink-0 place-items-center rounded-[9px] bg-surface-2">
            <Channel aria-label={CHANNEL_META[order.channel].label} className="size-4" />
          </span>
          <span className="min-w-0 text-[1.25rem] leading-6 font-semibold [overflow-wrap:anywhere]">{ticketPlace(order)}</span>
        </button>
        <InnerPanel className="px-3 py-2.5">
          <ul className="space-y-1">
            {shown.map((i) => (
              <li key={i.id} className="grid grid-cols-[1.75rem_minmax(0,1fr)] items-baseline">
                <span className="num font-bold">{i.qty}×</span>
                <span className="min-w-0">
                  {i.name}
                  {i.note && (
                    <span className="mt-0.5 flex w-fit items-center gap-1 rounded-full bg-butter px-2 py-0.5 text-13 font-semibold text-on-butter">
                      <TriangleAlert aria-hidden className="size-3 shrink-0" />{i.note}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {items.length > shown.length && <p className="mt-1 pl-7 text-13 font-semibold text-muted">+{items.length - shown.length} kalem</p>}
        </InnerPanel>
        {order.note && <p className="px-1 text-13 font-semibold">Not: {order.note}</p>}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
          {order.serverName && <Avatar name={order.serverName} className="size-8 bg-surface-2 text-text" />}
          <span className="num text-[1.25rem] font-bold">{formatMoney(orderTotal(order)).replace(/,00$/, '')}</span>
          {order.status === 'served' ? (
            <span className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-full bg-surface-2 px-3 text-13 font-semibold">
              <Check aria-hidden className="size-3.5" />Servis edildi
            </span>
          ) : next && canWrite(advancePermission(order.status, next.to)) && (
            <Button variant={next.variant} className="ml-auto" icon={<next.icon aria-hidden className="size-4" />} onClick={() => onMove(next.to)}>
              {next.label}
            </Button>
          )}
        </div>
      </Tile>
    </article>
  );
}

export function DraggableTicket(props: Omit<Parameters<typeof Ticket>[0], 'dragHandle' | 'overlay'>) {
  const { canWrite } = useSession();
  const { status } = props.order;
  const movable = [NEXT[status]?.to, PREV[status]].some((to) => to && canWrite(advancePermission(status, to)));
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: props.order.id, disabled: !movable });
  return (
    <li ref={setNodeRef} className={cn(isDragging && 'opacity-40')}>
      <Ticket
        {...props}
        dragHandle={movable && (
          <button type="button" aria-label={`#${props.order.number} fişini sürükle`} className="relative -ml-1 hidden size-7 after:absolute after:-inset-2 shrink-0 cursor-grab touch-none place-items-center text-muted md:grid" {...listeners} {...attributes}>
            <GripVertical className="size-4" />
          </button>
        )}
      />
    </li>
  );
}

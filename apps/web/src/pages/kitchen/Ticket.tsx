import { useDraggable } from '@dnd-kit/core';
import type { Order, OrderStatus } from '@sofra/shared';
import { ArrowLeft, ArrowRight, GripVertical, StickyNote, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import { useSession } from '../../app/session';
import { CHANNEL_META, STATION_LABELS } from '../../features/order-entry/labels';
import { cn } from '../../lib/cn';
import { formatTime } from '../../lib/format';
import { Button, Chip, IconButton, Timer } from '../../ui';

export const NEXT: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  new: { to: 'preparing', label: 'Başla' },
  preparing: { to: 'ready', label: 'Hazır' },
  ready: { to: 'served', label: 'Servis et' },
};
export const PREV: Partial<Record<OrderStatus, OrderStatus>> = { preparing: 'new', ready: 'preparing', served: 'ready' };

export const ticketPlace = (o: Order) =>
  o.tableLabel ? `Masa ${o.tableLabel}` : `${CHANNEL_META[o.channel].label}${o.customerName ? ` · ${o.customerName}` : ''}`;

/** Açık fişte geçen süre; servis edilende toplam hazırlık süresi. */
export function TicketTime({ order, targetMin }: { order: Order; targetMin: number }) {
  // Gecikme mutfağın süresidir (API özetiyle aynı tanım); hazır fiş gecikmiş sayılmaz.
  if (order.status !== 'served') return <Timer since={order.createdAt} targetMin={order.status === 'ready' ? undefined : targetMin} />;
  const min = Math.max(0, Math.round((Date.parse(order.servedAt ?? order.createdAt) - Date.parse(order.createdAt)) / 60_000));
  return <span className="num text-13 text-muted">{min} dk’da servis</span>;
}

export function Ticket({ order, targetMin, station, onOpen, onMove, dragHandle }: {
  order: Order; targetMin: number; station: string; onOpen: () => void; onMove: (to: OrderStatus) => void; dragHandle?: ReactNode;
}) {
  const { canWrite } = useSession();
  const advance = canWrite('orders.advance');
  const next = NEXT[order.status];
  const prev = PREV[order.status];
  const Channel = CHANNEL_META[order.channel].icon;
  const items = order.items.filter((i) => !i.voidedAt && (station === '' || i.station === station));
  return (
    <article aria-label={`Fiş ${order.number}, ${ticketPlace(order)}`} data-testid="ticket" data-status={order.status}
      className={cn('rounded-card border bg-surface', order.isRush ? 'border-status-late' : 'border-line')}>
      <div className="flex items-start gap-1 pt-1 pr-2 pl-1">
        {dragHandle}
        <button type="button" onClick={onOpen} className={cn('min-h-11 min-w-0 flex-1 text-left', !dragHandle && 'pl-2')}>
          <span className="flex items-center gap-2">
            <span className="font-display text-base font-bold">#{order.number}</span>
            <Channel aria-label={CHANNEL_META[order.channel].label} className="size-4 shrink-0 text-muted" />
            <span className="min-w-0 font-semibold break-words">{ticketPlace(order)}</span>
          </span>
          <span className="block text-13 text-muted">{formatTime(order.createdAt)}{order.serverName && ` · ${order.serverName}`}</span>
        </button>
        <span className="flex flex-col items-end gap-1 pt-1">
          <TicketTime order={order} targetMin={targetMin} />
          {order.isRush && <Chip tone="late" icon={Zap}>Acil</Chip>}
        </span>
      </div>
      <ul className="space-y-1 px-3 py-2">
        {items.map((i) => (
          <li key={i.id} className="flex gap-2">
            <span className="num font-bold">{i.qty}×</span>
            <span className="min-w-0 flex-1">
              <span className="font-medium">{i.name}</span>
              <span className="ml-1 text-xs text-muted">{STATION_LABELS[i.station]}</span>
              {i.note && <span className="block text-13 font-semibold text-status-preparing">{i.note}</span>}
            </span>
          </li>
        ))}
      </ul>
      {order.note && (
        <p className="mx-3 mb-2 flex gap-2 rounded-control bg-surface-2 px-2 py-1 text-13">
          <StickyNote aria-hidden className="size-4 shrink-0" />{order.note}
        </p>
      )}
      {advance && (prev || next) && (
        <div className="flex gap-2 border-t border-line p-2">
          {prev && (
            <IconButton variant="secondary" label={`#${order.number} bir adım geri`} onClick={() => onMove(prev)}>
              <ArrowLeft className="size-4" />
            </IconButton>
          )}
          {next && (
            <Button className="flex-1" variant={order.status === 'ready' ? 'primary' : 'secondary'} onClick={() => onMove(next.to)}>
              {next.label}<ArrowRight aria-hidden className="size-4" />
            </Button>
          )}
        </div>
      )}
    </article>
  );
}

export function DraggableTicket(props: Omit<Parameters<typeof Ticket>[0], 'dragHandle'>) {
  const { canWrite } = useSession();
  const { setNodeRef, listeners, attributes, transform, isDragging } = useDraggable({ id: props.order.id, disabled: !canWrite('orders.advance') });
  return (
    <li
      ref={setNodeRef}
      style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)` } : undefined}
      className={cn(isDragging && 'relative z-20 opacity-90')}
    >
      <Ticket
        {...props}
        dragHandle={canWrite('orders.advance') && (
          <button type="button" aria-label={`#${props.order.number} fişini sürükle`} className="hidden min-h-11 w-7 shrink-0 cursor-grab touch-none place-items-center text-muted md:grid" {...listeners} {...attributes}>
            <GripVertical className="size-4" />
          </button>
        )}
      />
    </li>
  );
}

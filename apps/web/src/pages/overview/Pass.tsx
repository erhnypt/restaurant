import { advancePermission, type Order, type OrderBoardResponse, type Overview } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, ConciergeBell, Plus } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '../../app/session';
import { NewOrderDrawer } from '../../features/order-entry';
import { ORDER_META } from '../../features/order-entry/labels';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { Card, CardTitle, CircleButton, CircleLink, InnerPanel, Skeleton, Tile } from '../../ui';
import { itemCount, NEXT, orderTotal, RushChip, TicketMenu, ticketPlace, TimeChip } from '../kitchen/Ticket';
import { TicketDrawer } from '../kitchen/TicketDrawer';
import { boardKey, useStatus } from '../kitchen/useStatus';
import { money } from './LiveService';

const RANK: Partial<Record<Order['status'], number>> = { ready: 0, preparing: 1, new: 2 };

/** Mutfaktaki fişler: hazır → hazırlanıyor → yeni, en çok 6. */
export function Pass({ data, className }: { data: Overview; className?: string }) {
  const { can, canWrite } = useSession();
  const status = useStatus();
  const [ordering, setOrdering] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const board = useQuery({ queryKey: boardKey, queryFn: () => api.get<OrderBoardResponse>('/orders/board'), enabled: can('orders.read') });
  if (!can('orders.read')) return null;
  const open = (board.data?.data ?? [])
    .filter((o) => RANK[o.status] !== undefined)
    .sort((a, b) => RANK[a.status]! - RANK[b.status]! || a.createdAt.localeCompare(b.createdAt))
    .slice(0, 6);
  const k = data.kitchen;
  const selected = board.data?.data.find((o) => o.id === openId);
  const targetMin = board.data?.targetMin ?? 15;
  return (
    <Card aria-label="Mutfak" className={cn('flex flex-col', className)}>
      <CardTitle
        meta={`${k.new + k.preparing + k.ready} açık · ${k.ready} hazır`}
        action={
          <>
            {canWrite('orders.create') && <CircleButton label="Sipariş gir" onClick={() => setOrdering(true)}><Plus aria-hidden className="size-4.5" /></CircleButton>}
            <CircleLink to="/mutfak" label="Mutfak panosunu aç"><ArrowUpRight aria-hidden className="size-4.5" /></CircleLink>
          </>
        }
      >
        Mutfakta
      </CardTitle>
      {board.isPending ? <Skeleton className="h-64" /> : !open.length ? (
        <p className="flex flex-col items-center gap-2 py-10 text-muted"><ConciergeBell aria-hidden className="size-6" />Bekleyen fiş yok.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-2">
          {open.map((o) => {
            const next = NEXT[o.status]!;
            const items = o.items.filter((i) => !i.voidedAt);
            return (
              <li key={o.id} className="flex">
                <Tile tone={ORDER_META[o.status].tile} className="flex min-h-[266px] w-full flex-col gap-2.5 p-4">
                  <div className="flex items-start gap-1.5">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                      <span className="num text-13 font-bold">#{o.number}</span>
                      <TimeChip order={o} targetMin={targetMin} />
                      {o.isRush && <RushChip />}
                    </div>
                    <TicketMenu order={o} onOpen={() => setOpenId(o.id)} onMove={(to) => status.mutate({ id: o.id, to })} />
                  </div>
                  <p className="text-xl font-semibold [overflow-wrap:anywhere]">{ticketPlace(o)}</p>
                  <InnerPanel className="px-2.5 py-2 text-13 leading-[1.2rem] font-semibold">
                    <ul>
                      {items.slice(0, 4).map((i) => <li key={i.id} className="truncate">{i.qty}× {i.name}</li>)}
                    </ul>
                    {items.length > 4 && <p className="font-bold">+{items.length - 4} kalem</p>}
                  </InnerPanel>
                  <div className="mt-auto flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <p className="num text-xl font-bold">{money(orderTotal(o))}</p>
                      <p className="mt-0.5 w-fit rounded-full bg-surface-2 px-2.5 py-0.5 text-13 font-semibold">{ORDER_META[o.status].label} · {itemCount(o)} kalem</p>
                    </div>
                    {canWrite(advancePermission(o.status, next.to)) && (
                      <button type="button" aria-label={`${next.label} · #${o.number}`} title={next.label} onClick={() => status.mutate({ id: o.id, to: next.to })}
                        className={cn('hit grid size-[42px] shrink-0 place-items-center rounded-full shadow-tile', next.variant === 'dark' ? 'bg-ink-dark text-white' : 'bg-white text-ink-navy')}>
                        <next.icon aria-hidden className="size-4.5" />
                      </button>
                    )}
                  </div>
                </Tile>
              </li>
            );
          })}
        </ul>
      )}
      {selected && <TicketDrawer key={selected.id} order={selected} status={status} targetMin={targetMin} onClose={() => setOpenId(null)} />}
      {ordering && <NewOrderDrawer open onOpenChange={setOrdering} />}
    </Card>
  );
}

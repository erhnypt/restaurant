import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { advancePermission, canTransitionOrder, type Order, type OrderBoardResponse, type OrderStatus } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { ChefHat, Clock, ConciergeBell, Plus, ReceiptText, Timer as TimerIcon, TriangleAlert, UtensilsCrossed } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { PageStats } from '../../app/shell/PageHead';
import { useSession } from '../../app/session';
import { NewOrderDrawer } from '../../features/order-entry';
import { CHANNEL_META, ORDER_META, STATION_LABELS, StatusChip } from '../../features/order-entry/labels';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatMoney, formatTime } from '../../lib/format';
import {
  Button, buttonStyles, Card, EmptyState, ErrorState, FilterChips, HeadStat, PageSkeleton, SearchInput, SegmentedControl, Select, Table,
} from '../../ui';
import { DraggableTicket, NEXT, orderTotal, Ticket, ticketPlace, TimeChip, useNow } from './Ticket';
import { TicketDrawer } from './TicketDrawer';
import { boardKey, useStatus } from './useStatus';

const COLUMNS = ['new', 'preparing', 'ready', 'served'] as const;
const SERVED_LIMIT = 5;
const SHORT: Partial<Record<OrderStatus, string>> = { new: 'Yeni', preparing: 'Pişiyor', ready: 'Hazır', served: 'Servis' };
const DOT: Partial<Record<OrderStatus, string>> = {
  new: 'var(--butter-b)', preparing: 'var(--peach-b)', ready: 'var(--mint-b)', served: 'var(--chart-context)',
};
const money = (v: number) => formatMoney(v).replace(/,00$/, '');

export default function KitchenPage() {
  const { can, canWrite } = useSession();
  const [view, setView] = useState('board');
  const [channel, setChannel] = useState('all');
  const [station, setStation] = useState('');
  const [text, setText] = useState('');
  const [column, setColumn] = useState<OrderStatus>('new');
  const [openId, setOpenId] = useState<string | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const status = useStatus();
  const now = useNow();
  const board = useQuery({ queryKey: boardKey, queryFn: () => api.get<OrderBoardResponse>('/orders/board') });
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));

  if (board.isPending) return <PageSkeleton />;
  if (board.isError) return <ErrorState error={board.error} onRetry={() => void board.refetch()} />;
  const { data, targetMin } = board.data;

  const needle = text.trim().toLocaleLowerCase('tr-TR');
  const searched = data.filter((o) =>
    (!station || o.items.some((i) => i.station === station && !i.voidedAt)) &&
    (!needle || `#${o.number} ${ticketPlace(o)} ${o.items.map((i) => i.name).join(' ')}`.toLocaleLowerCase('tr-TR').includes(needle)));
  const shown = searched
    .filter((o) => channel === 'all' || o.channel === channel)
    // Acil önce, sonra en eski.
    .sort((a, b) => Number(b.isRush) - Number(a.isRush) || a.createdAt.localeCompare(b.createdAt));
  const open = data.filter((o) => o.status !== 'served');
  const ready = open.filter((o) => o.status === 'ready').length;
  const prepared = data.filter((o) => o.readyAt);
  const average = prepared.length
    ? Math.round(prepared.reduce((s, o) => s + (Date.parse(o.readyAt!) - Date.parse(o.createdAt)), 0) / prepared.length / 60_000)
    : null;
  const late = open.filter((o) => o.status !== 'ready' && now - Date.parse(o.createdAt) >= targetMin * 60_000).length;
  const selected = data.find((o) => o.id === openId);
  const dragged = data.find((o) => o.id === dragId);

  const move = (o: Order, to: OrderStatus) => status.mutate({ id: o.id, to });
  const drop = ({ active, over }: DragEndEvent) => {
    setDragId(null);
    const order = data.find((o) => o.id === active.id);
    const to = over?.id as OrderStatus | undefined;
    if (!order || !to || to === order.status) return;
    if (!canTransitionOrder(order.status, to, { checkOpen: true })) return void toast.error('Fiş tek adım ilerletilebilir veya geri alınabilir.');
    if (!canWrite(advancePermission(order.status, to))) return void toast.error('Bu adım için yetkiniz yok.');
    move(order, to);
  };
  const card = (o: Order) => ({ order: o, targetMin, station, onOpen: () => setOpenId(o.id), onMove: (to: OrderStatus) => move(o, to) });
  /** Servis edilenlerde yalnızca son birkaç fiş: pano güncel işe odaklanır. */
  const columnRows = (s: OrderStatus) => {
    const rows = shown.filter((o) => o.status === s);
    return s === 'served' ? rows.sort((a, b) => (b.servedAt ?? '').localeCompare(a.servedAt ?? '')).slice(0, SERVED_LIMIT) : rows;
  };
  const channelCount = (c: string) => searched.filter((o) => o.status !== 'served' && (c === 'all' || o.channel === c)).length;

  return (
    <div className="space-y-4">
      <PageStats>
        <HeadStat icon={ReceiptText} value={open.length} label="Açık fiş" badge={ready ? `${ready} hazır` : undefined} />
        <HeadStat icon={TimerIcon} value={average === null ? '—' : `${average} dk`} label="Ortalama hazırlık"
          badge={average === null ? undefined : average <= targetMin ? 'Hedefte' : 'Hedefin üstünde'} badgeTone={average !== null && average <= targetMin ? 'ready' : 'preparing'} />
        <HeadStat icon={TriangleAlert} value={late} label={`Geciken · hedef ${targetMin} dk`} badge={late ? 'Takip et' : undefined} badgeTone="preparing" />
      </PageStats>

      <div className="flex flex-wrap items-center gap-2.5">
        <SearchInput className="min-w-52 flex-1 xl:max-w-[280px]" aria-label="Fiş ara" placeholder="Fiş, masa veya ürün" value={text} onChange={(e) => setText(e.target.value)} />
        <FilterChips label="Kanal" value={channel} onValueChange={setChannel} options={[
          { value: 'all', label: 'Tümü', icon: ReceiptText, count: channelCount('all') },
          ...Object.entries(CHANNEL_META).map(([value, m]) => ({ value, label: m.label, icon: m.icon, count: channelCount(value) })),
        ]} />
        <Select aria-label="İstasyon" className="w-44 [&>select]:min-h-11 [&>select]:rounded-full" value={station} onChange={(e) => setStation(e.target.value)} placeholder="Tüm istasyonlar"
          options={Object.entries(STATION_LABELS).map(([value, label]) => ({ value, label }))} />
        <div className="ml-auto flex items-center gap-2.5">
          <SegmentedControl label="Görünüm" value={view} onValueChange={setView} options={[{ value: 'board', label: 'Pano' }, { value: 'list', label: 'Liste' }]} />
          {canWrite('orders.create') && (
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setOrdering(true)}>Yeni sipariş</Button>
          )}
        </div>
      </div>

      {!data.length ? (
        <Card>
          <EmptyState
            icon={ChefHat}
            title="Mutfakta bekleyen fiş yok"
            description={can('orders.create') ? 'Salondan bir masaya sipariş girin; fiş burada anında görünür.' : 'Yeni sipariş geldiğinde fiş burada anında görünür.'}
            action={can('floor.read') ? <Link to="/salon" className={buttonStyles({ variant: 'primary' })}>Salona git</Link> : undefined}
          />
        </Card>
      ) : view === 'list' ? (
        <Card>
          <Table
            caption="Fişler"
            rows={shown}
            rowKey={(o) => o.id}
            onRowClick={(o) => setOpenId(o.id)}
            columns={[
              { header: 'Fiş', primary: true, cell: (o) => `#${o.number} · ${ticketPlace(o)}` },
              { header: 'Durum', cell: (o) => <StatusChip meta={ORDER_META[o.status]} /> },
              { header: 'Kalem', cell: (o) => o.items.filter((i) => !i.voidedAt).map((i) => `${i.qty}× ${i.name}`).join(', ') },
              { header: 'Saat', cell: (o) => formatTime(o.createdAt) },
              { header: 'Süre', cell: (o) => <TimeChip order={o} targetMin={targetMin} /> },
              { header: 'Tutar', align: 'right', cell: (o) => money(orderTotal(o)) },
              {
                header: 'İşlem',
                cell: (o) => {
                  const next = NEXT[o.status];
                  return next && canWrite(advancePermission(o.status, next.to)) ? (
                    <Button onClick={(e) => { e.stopPropagation(); move(o, next.to); }}>{next.label}</Button>
                  ) : null;
                },
              },
            ]}
          />
        </Card>
      ) : (
        <>
          <SegmentedControl label="Sütun" className="flex md:hidden" value={column} onValueChange={(v) => setColumn(v as OrderStatus)}
            options={COLUMNS.map((s) => ({ value: s, label: `${SHORT[s]} ${shown.filter((o) => o.status === s).length}` }))} />
          <DndContext sensors={sensors} onDragStart={(e) => setDragId(String(e.active.id))} onDragCancel={() => setDragId(null)} onDragEnd={drop}>
            <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-4 lg:gap-2.5 xl:gap-3.5">
              {COLUMNS.map((s) => {
                const all = shown.filter((o) => o.status === s);
                return (
                  <Column key={s} status={s} count={all.length} hidden={column !== s}
                    footer={s === 'served' && all.length > SERVED_LIMIT && (
                      <button type="button" onClick={() => setView('list')} className="mt-2.5 flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-dashed border-line-strong text-13 font-semibold text-muted hover:text-text">
                        <Clock aria-hidden className="size-4" />+{all.length - SERVED_LIMIT} fiş, listede
                      </button>
                    )}
                    total={can('floor.read') ? money(all.reduce((sum, o) => sum + orderTotal(o), 0)) : null}>
                    {columnRows(s).map((o) =>
                      s === 'served' ? <li key={o.id}><Ticket {...card(o)} /></li> : <DraggableTicket key={o.id} {...card(o)} />)}
                  </Column>
                );
              })}
            </div>
            <DragOverlay dropAnimation={null}>
              {dragged && <Ticket {...card(dragged)} overlay />}
            </DragOverlay>
          </DndContext>
        </>
      )}
      {selected && <TicketDrawer key={selected.id} order={selected} status={status} targetMin={targetMin} onClose={() => setOpenId(null)} />}
      {ordering && <NewOrderDrawer open onOpenChange={setOrdering} />}
    </div>
  );
}

function Column({ status, count, total, hidden, footer, children }: {
  status: OrderStatus; count: number; total: string | null; hidden: boolean; footer?: ReactNode; children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const meta = ORDER_META[status];
  const Empty = status === 'ready' ? ConciergeBell : UtensilsCrossed;
  return (
    <section ref={setNodeRef} aria-label={meta.label}
      className={cn('glass flex min-w-0 flex-col rounded-card p-2.5 xl:h-[calc(100dvh-278px)] xl:min-h-[480px]', isOver && 'border-accent-text', hidden && 'max-md:hidden')}>
      <header className="mb-2.5 flex min-h-8 items-center gap-2 px-1.5">
        <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: DOT[status], boxShadow: `0 0 0 4px color-mix(in srgb, ${DOT[status]} 25%, transparent)` }} />
        <h2 className="min-w-0 truncate text-base font-semibold">{meta.label}</h2>
        <span className="num grid h-6 min-w-6 place-items-center rounded-full bg-surface-2 px-1.5 text-xs font-bold">{count}</span>
        {total && <span className="num ml-auto pl-1 text-13 font-semibold text-muted lg:max-xl:hidden">{total}</span>}
      </header>
      <div className="relative min-h-0 flex-1">
        <ul className="relative space-y-2.5 xl:h-full xl:overflow-y-auto xl:pb-10 xl:[mask-image:linear-gradient(to_bottom,black_calc(100%-40px),transparent)] xl:[scrollbar-width:none]">
          {children}
        </ul>
        {!count && (
          <p className="flex flex-col items-center gap-1 px-1 py-6 text-center text-13 text-muted xl:absolute xl:inset-x-0 xl:top-0">
            <Empty aria-hidden className="size-5" />Fiş yok
          </p>
        )}
      </div>
      {footer}
    </section>
  );
}

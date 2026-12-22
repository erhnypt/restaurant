import { DndContext, KeyboardSensor, PointerSensor, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { canTransitionOrder, type Order, type OrderBoardResponse, type OrderStatus } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { ChefHat, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useSession } from '../../app/session';
import { CHANNEL_META, ORDER_META, STATION_LABELS, StatusChip, TONE_TEXT } from '../../features/order-entry/labels';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatDuration, formatTime } from '../../lib/format';
import { Button, buttonStyles, Card, EmptyState, ErrorState, Input, PageSkeleton, SegmentedControl, Select, StatTile, Table } from '../../ui';
import { Link } from 'react-router';
import { DraggableTicket, NEXT, Ticket, ticketPlace, TicketTime } from './Ticket';
import { TicketDrawer } from './TicketDrawer';
import { boardKey, useStatus } from './useStatus';

const COLUMNS = ['new', 'preparing', 'ready', 'served'] as const;
const SERVED_LIMIT = 5;
const SHORT: Partial<Record<OrderStatus, string>> = { new: 'Yeni', preparing: 'Pişiyor', ready: 'Hazır', served: 'Servis' };

export default function KitchenPage() {
  const { can, canWrite } = useSession();
  const [view, setView] = useState('board');
  const [channel, setChannel] = useState('all');
  const [station, setStation] = useState('');
  const [text, setText] = useState('');
  const [column, setColumn] = useState<OrderStatus>('new');
  const [openId, setOpenId] = useState<string | null>(null);
  const status = useStatus();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  const board = useQuery({ queryKey: boardKey, queryFn: () => api.get<OrderBoardResponse>('/orders/board') });
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));

  if (board.isPending) return <PageSkeleton />;
  if (board.isError) return <ErrorState error={board.error} onRetry={() => void board.refetch()} />;
  const { data, targetMin } = board.data;

  const needle = text.trim().toLocaleLowerCase('tr-TR');
  const shown = data
    .filter((o) =>
      (channel === 'all' || o.channel === channel) &&
      (!station || o.items.some((i) => i.station === station && !i.voidedAt)) &&
      (!needle || `#${o.number} ${ticketPlace(o)} ${o.items.map((i) => i.name).join(' ')}`.toLocaleLowerCase('tr-TR').includes(needle)))
    // Acil önce, sonra en eski.
    .sort((a, b) => Number(b.isRush) - Number(a.isRush) || a.createdAt.localeCompare(b.createdAt));
  const open = data.filter((o) => o.status !== 'served');
  const waits = open.map((o) => Math.max(0, now - Date.parse(o.createdAt)) / 60_000);
  const late = open.filter((o) => o.status !== 'ready' && now - Date.parse(o.createdAt) >= targetMin * 60_000).length;
  const selected = data.find((o) => o.id === openId);

  const move = (o: Order, to: OrderStatus) => status.mutate({ id: o.id, to });
  const drop = ({ active, over }: DragEndEvent) => {
    const order = data.find((o) => o.id === active.id);
    const to = over?.id as OrderStatus | undefined;
    if (!order || !to || to === order.status) return;
    if (!canTransitionOrder(order.status, to, { checkOpen: true })) return void toast.error('Fiş tek adım ilerletilebilir veya geri alınabilir.');
    move(order, to);
  };
  const card = { targetMin, station };
  /** Servis edilenlerde yalnızca son birkaç fiş: pano güncel işe odaklanır. */
  const columnRows = (s: OrderStatus) => {
    const rows = shown.filter((o) => o.status === s);
    return s === 'served' ? rows.sort((a, b) => (b.servedAt ?? '').localeCompare(a.servedAt ?? '')).slice(0, SERVED_LIMIT) : rows;
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 md:gap-4">
        <StatTile label="Açık fiş" value={open.length} />
        <StatTile label="Ort. bekleme" value={waits.length ? formatDuration(Math.round(waits.reduce((a, b) => a + b, 0) / waits.length)) : '—'} />
        <StatTile label="Geciken" value={<span className={late ? 'text-status-late' : undefined}>{late}</span>} hint={`Hedef ${targetMin} dk`} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl label="Kanal" value={channel} onValueChange={setChannel}
          options={[{ value: 'all', label: 'Tümü' }, ...Object.entries(CHANNEL_META).map(([value, m]) => ({ value, label: m.label }))]} />
        <Select aria-label="İstasyon" className="w-44" value={station} onChange={(e) => setStation(e.target.value)} placeholder="Tüm istasyonlar"
          options={Object.entries(STATION_LABELS).map(([value, label]) => ({ value, label }))} />
        <div className="relative min-w-40 flex-1">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input type="search" aria-label="Fiş ara" placeholder="Fiş, masa, ürün…" className="pl-9" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <SegmentedControl label="Görünüm" value={view} onValueChange={setView} options={[{ value: 'board', label: 'Pano' }, { value: 'list', label: 'Liste' }]} />
      </div>

      {!data.length ? (
        <EmptyState
          icon={ChefHat}
          title="Mutfakta bekleyen fiş yok"
          description={can('orders.create') ? 'Salondan bir masaya sipariş girin; fiş burada anında görünür.' : 'Yeni sipariş geldiğinde fiş burada anında görünür.'}
          action={can('floor.read') ? <Link to="/salon" className={buttonStyles({ variant: 'primary' })}>Salona git</Link> : undefined}
        />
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
              { header: 'Süre', cell: (o) => <TicketTime order={o} targetMin={targetMin} /> },
              {
                header: 'İşlem',
                cell: (o) => {
                  const next = NEXT[o.status];
                  return next && canWrite('orders.advance') ? (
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
          <DndContext sensors={sensors} onDragEnd={drop}>
            <div className="grid items-start gap-3 md:grid-cols-2 lg:grid-cols-4">
              {COLUMNS.map((s) => (
                <Column key={s} status={s} count={shown.filter((o) => o.status === s).length} hidden={column !== s}>
                  {columnRows(s).map((o) =>
                    s === 'served' ? (
                      <li key={o.id}><Ticket order={o} {...card} onOpen={() => setOpenId(o.id)} onMove={(to) => move(o, to)} /></li>
                    ) : (
                      <DraggableTicket key={o.id} order={o} {...card} onOpen={() => setOpenId(o.id)} onMove={(to) => move(o, to)} />
                    ))}
                  {s === 'served' && shown.filter((o) => o.status === s).length > SERVED_LIMIT && (
                    <li className="px-1 text-center text-13 text-muted">Son {SERVED_LIMIT} fiş; tümü liste görünümünde.</li>
                  )}
                </Column>
              ))}
            </div>
          </DndContext>
        </>
      )}
      {selected && <TicketDrawer key={selected.id} order={selected} status={status} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function Column({ status, count, hidden, children }: { status: OrderStatus; count: number; hidden: boolean; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const meta = ORDER_META[status];
  return (
    <section ref={setNodeRef} aria-label={meta.label} className={cn('min-w-0 rounded-card border border-line bg-surface-2 p-2', isOver && 'border-accent-text', hidden && 'max-md:hidden')}>
      <h2 className={cn('mb-2 flex items-center gap-2 px-1 text-base font-bold', TONE_TEXT[meta.tone])}>
        <meta.icon aria-hidden className="size-4" />
        {meta.label}
        <span className="num ml-auto text-text">{count}</span>
      </h2>
      <ul className="space-y-2">{children}</ul>
      {!count && <p className="px-1 py-4 text-center text-13 text-muted">Fiş yok</p>}
    </section>
  );
}

import { advancePermission, canTransitionOrder, type Order, type OrderStatus } from '@sofra/shared';
import { Zap } from 'lucide-react';
import { ToggleGroup } from 'radix-ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { useSession } from '../../app/session';
import { CHANNEL_META, ORDER_META, STATION_LABELS, StatusChip } from '../../features/order-entry/labels';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatMoney, formatTime } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, ConfirmDialog, Drawer, Field, Input, Switch, Textarea, Tile } from '../../ui';
import { orderTotal, ticketPlace, TimeChip } from './Ticket';
import type { useStatus } from './useStatus';

const STATUSES = ['new', 'preparing', 'ready', 'served'] as const;

export function TicketDrawer({ order, status, onClose, targetMin = 15 }: {
  order: Order; status: ReturnType<typeof useStatus>; onClose: () => void; targetMin?: number;
}) {
  const { can, canWrite } = useSession();
  const [note, setNote] = useState(order.note ?? '');
  const [cancel, setCancel] = useState(false);
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState(false);
  const update = useApiMutation({
    mutationFn: (body: { isRush?: boolean; note?: string | null }) => api.patch(`/orders/${order.id}`, body),
    invalidate: [qk.orders()],
    successMessage: 'Fiş güncellendi.',
  });
  const steps: [string, string | null][] = [
    ['Alındı', order.createdAt], ['Hazırlanmaya başladı', order.startedAt], ['Hazır', order.readyAt], ['Servis edildi', order.servedAt],
  ];
  const editable = canWrite('orders.create') && order.status !== 'served';
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title={`Fiş #${order.number}`}>
      <div className="space-y-4">
        <Tile tone={ORDER_META[order.status].tile} className="space-y-2 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip meta={ORDER_META[order.status]} />
            <TimeChip order={order} targetMin={targetMin} />
          </div>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-xl font-semibold">{ticketPlace(order)}</p>
              <p className="text-13 text-muted">{CHANNEL_META[order.channel].label}{order.createdByName && ` · ${order.createdByName}`}</p>
            </div>
            <p className="num text-2xl font-bold">{formatMoney(orderTotal(order))}</p>
          </div>
        </Tile>

        {canWrite('orders.advance') && (
          <ToggleGroup.Root type="single" aria-label="Durum" value={order.status}
            onValueChange={(to) => to && status.mutate({ id: order.id, to: to as OrderStatus })}
            className="flex rounded-full bg-surface-2 p-1">
            {STATUSES.map((s) => (
              <ToggleGroup.Item key={s} value={s} disabled={s !== order.status && !(canTransitionOrder(order.status, s, { checkOpen: true }) && canWrite(advancePermission(order.status, s)))}
                className="min-h-11 min-w-0 flex-1 rounded-full px-1 text-13 font-semibold disabled:text-muted disabled:opacity-50 data-[state=on]:bg-(--segment-on)">
                {s === 'served' ? 'Servis' : ORDER_META[s].label}
              </ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
        )}

        <ol aria-label="Zaman çizelgesi" className="grid grid-cols-4">
          {steps.map(([label, at], i) => {
            const prev = steps[i - 1]?.[1];
            const gap = at && prev ? Math.max(0, Math.round((Date.parse(at) - Date.parse(prev)) / 60_000)) : null;
            return (
              <li key={label} className="relative flex flex-col items-center gap-1 text-center">
                {i > 0 && <span aria-hidden className={cn('absolute top-[5px] right-1/2 left-[-50%] h-0.5', at ? 'bg-accent-text' : 'bg-line')} />}
                <span aria-hidden className={cn('relative size-3 rounded-full', at ? 'bg-accent-text' : 'border border-line-strong bg-surface')} />
                <span className={cn('text-xs', at ? 'font-semibold' : 'text-muted')}>{label}</span>
                <span className="num text-xs text-muted">{at ? formatTime(at) : '—'}{gap !== null && ` · ${gap} dk`}</span>
              </li>
            );
          })}
        </ol>

        <section>
          <h3 className="mb-1.5 text-13 font-bold text-muted">Fişteki ürünler</h3>
          <ul className="divide-y divide-line">
            {order.items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 py-2">
                <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-surface-2 text-base font-bold text-muted">
                  {i.name.charAt(0).toLocaleUpperCase('tr-TR')}
                </span>
                <span className={cn('min-w-0 flex-1', i.voidedAt && 'text-muted line-through')}>
                  <span className="block font-semibold"><span className="num">{i.qty}×</span> {i.name}</span>
                  <span className="block text-13 text-muted">{STATION_LABELS[i.station]} · {formatMoney(i.unitPrice)}</span>
                  {i.note && <span className="block text-13 text-muted">{i.note}</span>}
                </span>
                <span className={cn('num font-semibold', i.voidedAt && 'text-muted line-through')}>{formatMoney(i.qty * i.unitPrice)}</span>
              </li>
            ))}
          </ul>
        </section>

        {editable ? (
          <>
            <Switch label="Acil" checked={order.isRush} onCheckedChange={(isRush) => update.mutate({ isRush })} />
            <Field label="Mutfak notu" optional><Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
            {note !== (order.note ?? '') && <Button loading={update.isPending} onClick={() => update.mutate({ note: note.trim() || null })}>Notu kaydet</Button>}
          </>
        ) : (
          <>
            {order.isRush && <p className="flex items-center gap-2 font-semibold text-status-late"><Zap className="size-4" />Acil</p>}
            {order.note && <p>Not: {order.note}</p>}
          </>
        )}
        <div className="flex flex-wrap gap-2">
          {can('floor.read') && (
            <Link className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4" to={`/salon?adisyon=${order.checkId}`}>Adisyonu aç</Link>
          )}
          {canWrite('orders.void') && order.status !== 'served' && (
            <Button variant="dangerOutline" className="ml-auto" onClick={() => setCancel(true)}>Fişi iptal et</Button>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={cancel}
        onOpenChange={setCancel}
        title={`Fiş #${order.number} iptal edilsin mi?`}
        confirmLabel="İptal et"
        danger
        onConfirm={() => {
          status.mutate({ id: order.id, to: 'cancelled', reason: reason.trim() || undefined, restock: restock || undefined });
          setCancel(false);
          onClose();
        }}
      >
        <div className="space-y-2">
          <Field label="Gerekçe" optional><Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /></Field>
          {order.startedAt && <Switch label="Malzemeyi stoğa geri ver" checked={restock} onCheckedChange={setRestock} />}
        </div>
      </ConfirmDialog>
    </Drawer>
  );
}

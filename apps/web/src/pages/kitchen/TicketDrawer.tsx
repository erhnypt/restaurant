import type { Order } from '@sofra/shared';
import { Zap } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useSession } from '../../app/session';
import { CHANNEL_META, ORDER_META, STATION_LABELS, StatusChip } from '../../features/order-entry/labels';
import { api } from '../../lib/api';
import { formatTime } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, ConfirmDialog, Drawer, Field, Input, Switch, Textarea } from '../../ui';
import { ticketPlace } from './Ticket';
import type { useStatus } from './useStatus';

export function TicketDrawer({ order, status, onClose }: { order: Order; status: ReturnType<typeof useStatus>; onClose: () => void }) {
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
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip meta={ORDER_META[order.status]} />
          <span className="font-semibold">{ticketPlace(order)}</span>
          <span className="text-13 text-muted">{CHANNEL_META[order.channel].label}{order.createdByName && ` · ${order.createdByName}`}</span>
        </div>
        <ul className="divide-y divide-line rounded-card border border-line">
          {order.items.map((i) => (
            <li key={i.id} className="flex gap-3 px-3 py-2">
              <span className="num font-bold">{i.qty}×</span>
              <span className={i.voidedAt ? 'flex-1 text-muted line-through' : 'flex-1'}>
                {i.name}
                {i.note && <span className="block text-13 text-muted">{i.note}</span>}
              </span>
              <span className="text-13 text-muted">{STATION_LABELS[i.station]}</span>
            </li>
          ))}
        </ul>
        <ol aria-label="Zaman çizelgesi" className="space-y-1">
          {steps.map(([label, at]) => (
            <li key={label} className="flex justify-between gap-3">
              <span className={at ? 'font-medium' : 'text-muted'}>{label}</span>
              <span className="num text-muted">{at ? formatTime(at) : '—'}</span>
            </li>
          ))}
        </ol>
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

import { computeCheckTotals, type Check, type FloorResponse, type Order, type OrderItem, type PaymentMethod } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowRightLeft, CircleCheck, Percent, Plus, Receipt, Trash2, Zap } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '../../app/session';
import { ORDER_META, PAYMENT_LABELS, StatusChip } from '../../features/order-entry/labels';
import { cartTotal, ProductPicker, toItems, type CartLine } from '../../features/order-entry/ProductPicker';
import { useSeat } from '../../features/order-entry/useSeat';
import { api } from '../../lib/api';
import { CustomerCard } from './CustomerCard';
import { formatMoney, formatTime } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import {
  Button, Checkbox, Chip, ConfirmDialog, Dialog, ErrorState, Field, IconButton, Input, MoneyInput, PageSkeleton,
  SegmentedControl, Select, Switch,
} from '../../ui';

const changed = [qk.checks(), qk.orders(), qk.floor()];

export function CheckView({ checkId, onMoved }: { checkId: string; onMoved?: (tableId: string) => void }) {
  const check = useQuery({ queryKey: qk.checks(checkId), queryFn: () => api.get<Check>(`/checks/${checkId}`) });
  if (check.isPending) return <PageSkeleton />;
  if (check.isError) return <ErrorState error={check.error} onRetry={() => void check.refetch()} />;
  return <CheckBody check={check.data} onMoved={onMoved} />;
}

function CheckBody({ check, onMoved }: { check: Check; onMoved?: (tableId: string) => void }) {
  const { canWrite } = useSession();
  const open = check.status === 'open';
  const hasItems = check.orders.some((o) => o.status !== 'cancelled');
  const remaining = check.total - check.paidTotal;
  const [adding, setAdding] = useState(false);
  const [dialog, setDialog] = useState<'discount' | 'move' | 'void' | null>(null);

  const requestBill = useApiMutation({
    mutationFn: () => api.post<Check>(`/checks/${check.id}/request-bill`),
    invalidate: changed,
    successMessage: 'Hesap istendi.',
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-13 text-muted">
        <span className="font-semibold text-text">Adisyon #{check.number}</span>
        <span>· {check.partySize} kişi</span>
        <span>· {formatTime(check.openedAt)}</span>
        {check.serverName && <span>· {check.serverName}</span>}
        {check.customerName && <span>· {check.customerName}</span>}
        {check.deliveryAddress && <span>· {check.deliveryAddress}</span>}
        {check.status === 'closed' && <Chip tone="ready" icon={CircleCheck}>Kapandı</Chip>}
        {check.status === 'void' && <Chip>İptal edildi</Chip>}
        {open && check.billRequestedAt && <Chip tone="late" icon={Receipt}>Hesap istendi</Chip>}
      </div>

      {open && <CustomerCard key={`${check.guestId}:${check.pointsRedeemed}`} check={check} />}

      {!check.orders.length && <p className="rounded-inner border border-dashed border-line-strong p-4 text-muted">Henüz sipariş yok. “Sipariş ekle” ile başlayın.</p>}
      {check.orders.map((o) => <OrderBlock key={o.id} order={o} open={open} />)}

      {open && canWrite('orders.create') && (
        adding ? (
          <AddOrder checkId={check.id} onDone={() => setAdding(false)} />
        ) : (
          <Button variant={hasItems ? 'secondary' : 'primary'} className="w-full" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>
            Sipariş ekle
          </Button>
        )
      )}

      <dl className="space-y-1 rounded-inner bg-surface-2 p-3.5">
        <Row label="Ara toplam" value={formatMoney(check.subtotal)} />
        {check.discount - check.pointsDiscount > 0 && <Row label={`İndirim${check.discountReason ? ` (${check.discountReason})` : ''}`} value={`−${formatMoney(check.discount - check.pointsDiscount)}`} />}
        {check.pointsDiscount > 0 && <Row label={`Puan (${check.pointsRedeemed})`} value={`−${formatMoney(check.pointsDiscount)}`} />}
        <Row label="İçindeki KDV" value={formatMoney(check.taxTotal)} />
        <Row label="Toplam" value={formatMoney(check.total)} strong />
        {check.paidTotal > 0 && <Row label="Ödenen" value={formatMoney(check.paidTotal)} />}
        {open && <Row label="Kalan" value={formatMoney(remaining)} strong />}
      </dl>
      <Payments check={check} />

      {open && (
        <div className="flex flex-wrap gap-2">
          {canWrite('orders.create') && !check.billRequestedAt && hasItems && (
            <Button loading={requestBill.isPending} icon={<Receipt className="size-4" />} onClick={() => requestBill.mutate()}>Hesap iste</Button>
          )}
          {canWrite('checks.discount') && hasItems && (
            <Button icon={<Percent className="size-4" />} onClick={() => setDialog('discount')}>İndirim</Button>
          )}
          {canWrite('floor.operate') && check.channel === 'dine_in' && (
            <Button icon={<ArrowRightLeft className="size-4" />} onClick={() => setDialog('move')}>Masayı taşı</Button>
          )}
          {canWrite('orders.void') && !hasItems && (
            <Button variant="dangerOutline" onClick={() => setDialog('void')}>Adisyonu iptal et</Button>
          )}
        </div>
      )}
      <p className="text-center text-xs text-muted">Mali değeri yoktur.</p>

      {dialog === 'discount' && <DiscountDialog check={check} onClose={() => setDialog(null)} />}
      {dialog === 'move' && <MoveDialog check={check} onClose={() => setDialog(null)} onMoved={onMoved} />}
      {dialog === 'void' && <VoidDialog check={check} onClose={() => setDialog(null)} />}
    </div>
  );
}

const Row = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className={strong ? 'flex justify-between gap-3 text-base font-bold' : 'flex justify-between gap-3 text-muted'}>
    <dt>{label}</dt>
    <dd className="num">{value}</dd>
  </div>
);

function OrderBlock({ order, open }: { order: Order; open: boolean }) {
  const { canWrite } = useSession();
  const [removing, setRemoving] = useState<OrderItem | null>(null);
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState(false);
  const serve = useApiMutation({
    mutationFn: () => api.post(`/orders/${order.id}/status`, { to: 'served' }),
    invalidate: changed,
    successMessage: 'Servis edildi.',
  });
  const remove = useApiMutation({
    mutationFn: (v: { itemId: string; reason?: string; restock?: boolean }) =>
      api.delete(`/orders/${order.id}/items/${v.itemId}`, { query: { reason: v.reason, restock: v.restock || undefined } }),
    invalidate: changed,
    successMessage: 'Kalem çıkarıldı.',
    onSuccess: () => setRemoving(null),
  });
  const cancelled = order.status === 'cancelled';
  const removable = open && !cancelled && canWrite('orders.create') && (order.status === 'new' || canWrite('orders.void'));

  return (
    <section aria-label={`Fiş ${order.number}`} className="overflow-hidden rounded-inner bg-surface-2">
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <span className="font-bold">Fiş #{order.number}</span>
        <StatusChip meta={ORDER_META[order.status]} />
        {order.isRush && <Chip tone="late" icon={Zap}>Acil</Chip>}
        <span className="text-13 text-muted">{formatTime(order.createdAt)}</span>
        {open && order.status === 'ready' && canWrite('orders.serve') && (
          <Button variant="primary" className="ml-auto" loading={serve.isPending} onClick={() => serve.mutate()}>Servis edildi</Button>
        )}
      </header>
      <ul className="divide-y divide-line">
        {order.items.map((i) => {
          const gone = cancelled || !!i.voidedAt;
          return (
            <li key={i.id} className="flex min-h-11 items-center gap-3 px-3 py-1">
              <span className="num w-8 font-bold">{i.qty}×</span>
              <span className={gone ? 'min-w-0 flex-1 text-muted line-through' : 'min-w-0 flex-1'}>
                {i.name}
                {i.note && <span className="block text-13 text-muted">{i.note}</span>}
              </span>
              <span className={gone ? 'num text-muted line-through' : 'num'}>{formatMoney(i.qty * i.unitPrice)}</span>
              {removable && !i.voidedAt ? (
                <IconButton label={`${i.name} kalemini çıkar`} onClick={() => { setReason(''); setRestock(false); setRemoving(i); }}>
                  <Trash2 className="size-4" />
                </IconButton>
              ) : <span className="w-2" />}
            </li>
          );
        })}
      </ul>
      {order.note && <p className="border-t border-line px-3 py-2 text-13 text-muted">Not: {order.note}</p>}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Kalemi çıkar"
        description={removing ? `${removing.qty}× ${removing.name} adisyondan çıkarılacak.` : ''}
        confirmLabel="Çıkar"
        danger
        loading={remove.isPending}
        onConfirm={() => remove.mutate({ itemId: removing!.id, reason: reason.trim() || undefined, restock: restock && order.status !== 'served' })}
      >
        {order.status !== 'new' && (
          <div className="mt-3 space-y-2">
            <Field label="Gerekçe" optional><Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /></Field>
            {order.status !== 'served' && <Switch label="Malzemeyi stoğa geri ver" checked={restock} onCheckedChange={setRestock} />}
          </div>
        )}
      </ConfirmDialog>
    </section>
  );
}

function AddOrder({ checkId, onDone }: { checkId: string; onDone: () => void }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [rush, setRush] = useState(false);
  const send = useApiMutation({
    idempotent: true,
    mutationFn: (body: unknown, { idempotencyKey }) => api.post(`/checks/${checkId}/orders`, body, { idempotencyKey }),
    invalidate: changed,
    successMessage: 'Sipariş mutfağa gönderildi.',
    onSuccess: onDone,
  });
  return (
    <section aria-label="Yeni fiş" className="space-y-3 rounded-inner border border-accent-text p-3">
      <ProductPicker lines={lines} onChange={setLines} />
      <Checkbox checked={rush} onCheckedChange={setRush}>Acil</Checkbox>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span className="num mr-auto font-bold">{formatMoney(cartTotal(lines))}</span>
        <Button onClick={onDone}>Vazgeç</Button>
        <Button variant="primary" disabled={!lines.length} loading={send.isPending} onClick={() => send.mutate({ items: toItems(lines), isRush: rush })}>
          Mutfağa gönder
        </Button>
      </div>
    </section>
  );
}

function Payments({ check }: { check: Check }) {
  const { canWrite } = useSession();
  const open = check.status === 'open';
  const remaining = check.total - check.paidTotal;
  const [method, setMethod] = useState<PaymentMethod>('cash');
  /** null: kalanın tamamı. */
  const [amount, setAmount] = useState<number | null>(null);
  const value = amount ?? remaining;
  const pay = useApiMutation({
    idempotent: true,
    mutationFn: (v: { method: PaymentMethod; amount: number; paidBefore: number }, { idempotencyKey }) =>
      api.post<Check>(`/checks/${check.id}/payments`, { method: v.method, amount: v.amount }, { idempotencyKey }),
    invalidate: changed,
    successMessage: 'Ödeme alındı.',
    onSuccess: () => setAmount(null),
  });
  const undo = useApiMutation({
    mutationFn: (paymentId: string) => api.delete(`/checks/${check.id}/payments/${paymentId}`),
    invalidate: changed,
    successMessage: 'Ödeme iptal edildi.',
  });
  const unserved = check.orders.some((o) => o.status !== 'served' && o.status !== 'cancelled');

  return (
    <>
      {check.payments.length > 0 && (
        <ul aria-label="Ödemeler" className="divide-y divide-line rounded-inner bg-surface-2">
          {check.payments.map((p) => (
            <li key={p.id} className="flex min-h-11 items-center gap-3 px-3">
              <span className={p.voidedAt ? 'flex-1 text-muted line-through' : 'flex-1'}>{PAYMENT_LABELS[p.method]} · {formatTime(p.createdAt)}</span>
              <span className={p.voidedAt ? 'num text-muted line-through' : 'num font-semibold'}>{formatMoney(p.amount)}</span>
              {open && !p.voidedAt && canWrite('checks.pay') ? (
                <IconButton label={`${formatMoney(p.amount)} ödemeyi iptal et`} onClick={() => undo.mutate(p.id)}><Trash2 className="size-4" /></IconButton>
              ) : <span className="w-2" />}
            </li>
          ))}
        </ul>
      )}
      {open && remaining === 0 && check.total > 0 && unserved && (
        <p className="text-13 text-muted">Ödeme tamam. Tüm fişler servis edilince adisyon kapanır.</p>
      )}
      {open && remaining > 0 && canWrite('checks.pay') && (
        <section aria-label="Ödeme al" className="space-y-3 rounded-inner bg-surface-2 p-3.5">
          <SegmentedControl
            label="Ödeme yöntemi"
            className="flex"
            value={method}
            onValueChange={(v) => setMethod(v as PaymentMethod)}
            options={Object.entries(PAYMENT_LABELS).map(([v, label]) => ({ value: v, label }))}
          />
          <div className="flex items-end gap-2">
            <Field label="Tutar" className="flex-1" error={value > remaining ? 'Kalan tutarı aşıyor.' : undefined}>
              <MoneyInput value={value} onChange={setAmount} />
            </Field>
            <Button
              variant="primary"
              disabled={!value || value > remaining}
              loading={pay.isPending}
              onClick={() => pay.mutate({ method, amount: value, paidBefore: check.paidTotal })}
            >
              Ödeme al
            </Button>
          </div>
        </section>
      )}
    </>
  );
}

function DiscountDialog({ check, onClose }: { check: Check; onClose: () => void }) {
  const [amount, setAmount] = useState<number | null>(check.discount - check.pointsDiscount || null);
  const max = check.subtotal - check.pointsDiscount;
  const [reason, setReason] = useState(check.discountReason ?? '');
  const save = useApiMutation({
    mutationFn: (body: { amount: number; reason?: string }) => api.post(`/checks/${check.id}/discount`, body),
    invalidate: changed,
    successMessage: 'İndirim güncellendi.',
    onSuccess: onClose,
  });
  const lines = check.orders.flatMap((o) => o.items.map((i) => ({ ...i, voided: !!i.voidedAt || o.status === 'cancelled' })));
  const preview = computeCheckTotals(lines, (amount ?? 0) + check.pointsDiscount);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="İndirim"
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button variant="primary" loading={save.isPending} disabled={(amount ?? 0) > max} onClick={() => save.mutate({ amount: amount ?? 0, reason: reason.trim() || undefined })}>Uygula</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="İndirim tutarı" hint={`Yeni toplam: ${formatMoney(preview.total)}`} error={(amount ?? 0) > max ? 'Ara toplamı aşamaz.' : undefined}>
          <MoneyInput value={amount} onChange={setAmount} />
        </Field>
        <Field label="Gerekçe" optional><Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /></Field>
      </div>
    </Dialog>
  );
}

function MoveDialog({ check, onClose, onMoved }: { check: Check; onClose: () => void; onMoved?: (tableId: string) => void }) {
  const [tableId, setTableId] = useState('');
  const floor = useQuery({ queryKey: qk.floor(), queryFn: () => api.get<FloorResponse>('/floor') });
  const move = useSeat(
    (v: { tableId: string; force?: boolean }) => api.post<Check>(`/checks/${check.id}/move`, v),
    (c) => { onClose(); if (c.tableId) onMoved?.(c.tableId); },
  );
  const free = floor.data?.tables.filter((t) => !t.check) ?? [];
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="Masayı taşı"
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button variant="primary" disabled={!tableId} loading={move.loading} onClick={() => move.seat({ tableId })}>Taşı</Button>
        </>
      }
    >
      <Field label="Yeni masa">
        <Select placeholder="Masa seçin" value={tableId} onChange={(e) => setTableId(e.target.value)} options={free.map((t) => ({ value: t.id, label: `${t.label} · ${t.seats} kişilik` }))} />
      </Field>
      {move.dialog}
    </Dialog>
  );
}

function VoidDialog({ check, onClose }: { check: Check; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const run = useApiMutation({
    mutationFn: (body: { reason: string }) => api.post(`/checks/${check.id}/void`, body),
    invalidate: changed,
    successMessage: 'Adisyon iptal edildi.',
    onSuccess: onClose,
  });
  return (
    <ConfirmDialog open onOpenChange={onClose} title="Adisyonu iptal et" confirmLabel="İptal et" danger loading={run.isPending}
      onConfirm={() => run.mutate({ reason: reason.trim() || 'Sipariş alınmadı' })}>
      <Field label="Gerekçe" optional><Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /></Field>
    </ConfirmDialog>
  );
}

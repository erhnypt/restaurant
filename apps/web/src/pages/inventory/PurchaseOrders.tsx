import type { Ingredient, PurchaseOrder, Supplier } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2, Truck } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { formatDate, formatMoney, formatNumber } from '../../lib/format';
import { errorMessage } from '../../lib/queryClient';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Chip, ConfirmDialog, Drawer, EmptyState, ErrorState, Field, FormError, IconButton, Input, MoneyInput, PageSkeleton, QtyInput, SegmentedControl, Select } from '../../ui';
import { PO_STATUS } from './labels';

interface Line { key: number; ingredientId: string; qty: number | null; unitCost: number | null }
export type Mode = { kind: 'new'; supplierId?: string } | { kind: 'edit' | 'receive'; po: PurchaseOrder };

const invalidate = [qk.purchaseOrders(), qk.inventory(), qk.menu()];
const total = (lines: Line[]) => lines.reduce((s, l) => s + Math.round((l.qty ?? 0) * (l.unitCost ?? 0)), 0);
/** Gün seçimi → İstanbul öğlen (gün kaymaz). */
const dayToIso = (day: string) => `${day}T12:00:00+03:00`;
const isoToDay = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' }) : '');

export function OrderDrawer({ mode, ingredients, suppliers, onClose }: { mode: Mode; ingredients: Ingredient[]; suppliers: Supplier[]; onClose: () => void }) {
  const po = mode.kind === 'new' ? null : mode.po;
  const receiving = mode.kind === 'receive';
  const nextKey = useRef(1000);
  const [supplierId, setSupplierId] = useState(po?.supplierId ?? (mode.kind === 'new' ? mode.supplierId : undefined) ?? '');
  const [expected, setExpected] = useState(() => isoToDay(po?.expectedAt ?? null));
  const [lines, setLines] = useState<Line[]>(
    () => po?.items.map((i, k) => ({ key: k, ingredientId: i.ingredientId, qty: i.qty, unitCost: i.unitCost ?? null })) ?? [{ key: 0, ingredientId: '', qty: null, unitCost: null }],
  );
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  const createdId = useRef<string | null>(null);

  const save = useApiMutation({
    idempotent: true,
    silent: true,
    invalidate,
    mutationFn: async (vars: { send: boolean; lines: Line[]; supplierId: string; expected: string }, { idempotencyKey }) => {
      const items = vars.lines.map((l) => ({ ingredientId: l.ingredientId, qty: l.qty, unitCost: l.unitCost }));
      if (receiving) return api.post(`/purchase-orders/${po!.id}/receive`, { items });
      const body = { supplierId: vars.supplierId, items };
      const expectedAt = vars.expected ? dayToIso(vars.expected) : undefined;
      let id = po?.id ?? createdId.current;
      if (id) await api.patch(`/purchase-orders/${id}`, { ...body, expectedAt: expectedAt ?? null });
      else {
        id = (await api.post<PurchaseOrder>('/purchase-orders', { ...body, expectedAt }, { idempotencyKey })).id;
        createdId.current = id;
      }
      if (vars.send) await api.post(`/purchase-orders/${id}/order`);
      return null;
    },
    successMessage: receiving ? 'Teslim alındı; stok güncellendi.' : 'Satın alma kaydedildi.',
    onSuccess: onClose,
  });

  const complete = !!supplierId && lines.length > 0 && lines.every((l) => l.ingredientId && l.qty && l.unitCost !== null);
  const submit = (send: boolean) => complete && save.mutate({ send, lines, supplierId, expected });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit(!receiving);
  };
  const patch = (key: number, value: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...value } : l)));
  const low = ingredients.filter((i) => i.isActive && i.supplierId === supplierId && i.onHand < i.parLevel && !lines.some((l) => l.ingredientId === i.id));
  const addLow = () =>
    setLines((ls) => [
      ...ls.filter((l) => l.ingredientId),
      ...low.map((i) => ({ key: nextKey.current++, ingredientId: i.id, qty: Math.ceil((i.parLevel - i.onHand) * 1000) / 1000, unitCost: i.unitCost ?? null })),
    ]);

  return (
    <Drawer
      open
      wide
      onOpenChange={(v) => !v && onClose()}
      title={receiving ? `Teslim al · #${po!.number}` : po ? `Satın alma #${po.number}` : 'Yeni satın alma'}
      description={receiving ? 'Gelen miktar ve fiyatı kontrol edin; stok bu değerlerle artar.' : undefined}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          {receiving ? (
            <Button type="submit" form="po-form" variant="primary" disabled={!complete} loading={save.isPending}>Teslim al</Button>
          ) : (
            <>
              <Button disabled={!complete} loading={save.isPending && !save.variables?.send} onClick={() => submit(false)}>Taslak kaydet</Button>
              <Button type="submit" form="po-form" variant="primary" disabled={!complete} loading={save.isPending && save.variables?.send}>Sipariş ver</Button>
            </>
          )}
        </>
      }
    >
      <form id="po-form" onSubmit={onSubmit} className="space-y-4">
        {!receiving && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tedarikçi">
              <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} placeholder="Tedarikçi seçin" options={suppliers.map((s) => ({ value: s.id, label: s.name }))} />
            </Field>
            <Field label="Beklenen teslim" optional><Input type="date" value={expected} onChange={(e) => setExpected(e.target.value)} /></Field>
          </div>
        )}
        <fieldset className="space-y-3">
          <legend className="mb-1 text-base font-bold">Kalemler</legend>
          {lines.map((line, index) => {
            const item = byId.get(line.ingredientId);
            return (
              <div key={line.key} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 border-b border-line pb-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
                <Field label={`Malzeme ${index + 1}`} className="col-span-3 sm:col-span-1">
                  <Select
                    value={line.ingredientId}
                    onChange={(e) => patch(line.key, { ingredientId: e.target.value, unitCost: byId.get(e.target.value)?.unitCost ?? null })}
                    placeholder="Seçin"
                    options={ingredients.filter((i) => i.isActive || i.id === line.ingredientId).map((i) => ({ value: i.id, label: i.name }))}
                  />
                </Field>
                <Field label={`Miktar${item ? ` (${item.unit})` : ''}`}><QtyInput value={line.qty} onChange={(qty) => patch(line.key, { qty })} /></Field>
                <Field label="Birim fiyat"><MoneyInput value={line.unitCost} onChange={(unitCost) => patch(line.key, { unitCost })} /></Field>
                <IconButton label={`${index + 1}. kalemi sil`} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((l) => l.key !== line.key))}>
                  <Trash2 className="size-4" />
                </IconButton>
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2">
            <Button icon={<Plus className="size-4" />} onClick={() => setLines((ls) => [...ls, { key: nextKey.current++, ingredientId: '', qty: null, unitCost: null }])}>Kalem ekle</Button>
            {!receiving && low.length > 0 && <Button onClick={addLow}>Par altındakileri ekle ({low.length})</Button>}
          </div>
        </fieldset>
        <p className="num text-right text-base font-bold">Toplam: {formatMoney(total(lines))}</p>
        <FormError>{save.error ? errorMessage(save.error) : null}</FormError>
      </form>
    </Drawer>
  );
}

export function PurchaseOrders({ ingredients, suppliers }: { ingredients: Ingredient[]; suppliers: Supplier[] }) {
  const { canWrite } = useSession();
  const writable = canWrite('inventory.write');
  const [status, setStatus] = useState('all');
  // Uç tüm listeyi döner; ekran parça parça gösterir.
  const [limit, setLimit] = useState(20);
  const [mode, setMode] = useState<Mode | null>(null);
  const [cancelling, setCancelling] = useState<PurchaseOrder | null>(null);
  const q = useQuery({ queryKey: qk.purchaseOrders(), queryFn: () => api.get<{ data: PurchaseOrder[] }>('/purchase-orders') });
  const order = useApiMutation({ mutationFn: (id: string) => api.post(`/purchase-orders/${id}/order`), invalidate, successMessage: 'Sipariş verildi.' });
  const cancel = useApiMutation({ mutationFn: (id: string) => api.post(`/purchase-orders/${id}/cancel`), invalidate, onSuccess: () => setCancelling(null) });
  if (q.isPending) return <PageSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const rows = q.data.data.filter((p) => status === 'all' || p.status === status);
  const ready = suppliers.length > 0 && ingredients.length > 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          label="Durum"
          value={status}
          onValueChange={setStatus}
          options={[{ value: 'all', label: 'Tümü' }, ...Object.entries(PO_STATUS).map(([value, s]) => ({ value, label: s.label }))]}
        />
        {writable && <Button variant="primary" icon={<Plus className="size-4" />} disabled={!ready} onClick={() => setMode({ kind: 'new' })}>Yeni satın alma</Button>}
      </div>
      {!ready && <p className="text-muted">Satın alma için en az bir tedarikçi ve bir malzeme gerekir.</p>}
      {!rows.length ? (
        <EmptyState icon={Truck} title={q.data.data.length ? 'Bu durumda satın alma yok' : 'Henüz satın alma yok'} description="Teslim aldığınızda stok ve ortalama maliyet güncellenir." />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2" aria-label="Satın almalar">
          {rows.slice(0, limit).map((po) => (
            <li key={po.id} className="rounded-card border border-line bg-surface p-4" data-testid={`po-${po.number}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-bold">#{po.number} · {po.supplierName}</p>
                  <p className="text-13 text-muted">
                    {formatDate(po.createdAt)}
                    {po.receivedAt ? ` · teslim ${formatDate(po.receivedAt)}` : po.expectedAt ? ` · beklenen ${formatDate(po.expectedAt)}` : ''}
                  </p>
                </div>
                <Chip tone={PO_STATUS[po.status].tone}>{PO_STATUS[po.status].label}</Chip>
              </div>
              <ul className="mt-2 text-13 text-muted">
                {po.items.slice(0, 4).map((i) => (
                  <li key={i.ingredientId}>{i.name} · <span className="num">{formatNumber(i.qty)} {i.unit}</span></li>
                ))}
                {po.items.length > 4 && <li>+{po.items.length - 4} kalem daha</li>}
              </ul>
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <span className="num mr-auto font-bold">{po.total !== undefined && formatMoney(po.total)}</span>
                {writable && (po.status === 'draft' || po.status === 'ordered') && (
                  <>
                    <Button variant="ghost" onClick={() => setCancelling(po)}>İptal et</Button>
                    {po.status === 'draft' && (
                      <>
                        <Button onClick={() => setMode({ kind: 'edit', po })}>Düzenle</Button>
                        <Button loading={order.isPending && order.variables === po.id} onClick={() => order.mutate(po.id)}>Sipariş ver</Button>
                      </>
                    )}
                    {po.status === 'ordered' && <Button variant="primary" onClick={() => setMode({ kind: 'receive', po })}>Teslim al</Button>}
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {rows.length > limit && (
        <div className="text-center">
          <Button onClick={() => setLimit(limit + 20)}>Daha fazla göster</Button>
        </div>
      )}
      {mode && <OrderDrawer mode={mode} ingredients={ingredients} suppliers={suppliers} onClose={() => setMode(null)} />}
      <ConfirmDialog
        open={!!cancelling}
        onOpenChange={(v) => !v && setCancelling(null)}
        title="Satın alma iptal edilsin mi?"
        description={cancelling ? `#${cancelling.number} · ${cancelling.supplierName}` : undefined}
        confirmLabel="İptal et"
        danger
        loading={cancel.isPending}
        onConfirm={() => cancelling && cancel.mutate(cancelling.id)}
      />
    </div>
  );
}

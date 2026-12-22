import type { Ingredient, PurchaseOrder, Supplier } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownToLine, Plus, Truck } from 'lucide-react';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { formatDayMonth, formatNumber } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { Button, Card, CardTitle, Chip, CircleButton } from '../../ui';
import { money } from '../reports/format';
import { PO_STATUS } from './labels';
import type { Mode } from './PurchaseOrders';

const sumValue = (list: Ingredient[]) => list.reduce((s, i) => s + Math.max(i.value ?? 0, 0), 0);

/** Malzemeler sekmesinin sağ sütunu: son satın almalar, kategori değerleri, tedarikçiler. */
export function Side({ ingredients, suppliers, categories, colorOf, onOrder }: {
  ingredients: Ingredient[]; suppliers: Supplier[]; categories: string[]; colorOf: (c: string) => string; onOrder: (mode: Mode) => void;
}) {
  const { can, canWrite } = useSession();
  const writable = canWrite('inventory.write');
  const q = useQuery({ queryKey: qk.purchaseOrders(), queryFn: () => api.get<{ data: PurchaseOrder[] }>('/purchase-orders') });
  const orders = q.data?.data ?? [];
  const coming = orders.filter((o) => o.status === 'ordered');
  const recent = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  const costly = can('inventory.write');
  const total = sumValue(ingredients);
  const byCategory = categories
    .map((c) => {
      const list = ingredients.filter((i) => i.category === c);
      return { name: c, count: list.length, below: list.filter((i) => i.onHand < i.parLevel).length, value: sumValue(list) };
    })
    .sort((a, b) => b.value - a.value);
  const bySupplier = suppliers
    .map((s) => {
      const list = ingredients.filter((i) => i.supplierId === s.id);
      return { ...s, count: list.length, below: list.filter((i) => i.onHand < i.parLevel).length, value: sumValue(list) };
    })
    .sort((a, b) => b.below - a.below || a.name.localeCompare(b.name, 'tr'));

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2 xl:grid-cols-1">
      <Card>
        <CardTitle
          meta={coming.length ? `${coming.length} yolda${costly ? ` · ${money(coming.reduce((s, o) => s + (o.total ?? 0), 0))}` : ''}` : undefined}
          action={writable && suppliers.length > 0 && (
            <CircleButton label="Satın alma ekle" onClick={() => onOrder({ kind: 'new' })}><Plus aria-hidden className="size-4.5" /></CircleButton>
          )}
          to="/stok?sekme=satin-alma"
          toLabel="Satın alma sekmesine git"
        >
          Satın alma
        </CardTitle>
        {!recent.length ? (
          <p className="text-muted">Henüz satın alma yok.</p>
        ) : (
          <ul className="space-y-2.5">
            {recent.map((o) => (
              <li key={o.id} className={`rounded-tile border border-line p-3 ${o.status === 'ordered' ? 'bg-surface-2' : ''}`}>
                <div className="flex items-center gap-2">
                  <span className="num font-bold">#{o.number}</span>
                  <Chip tone={PO_STATUS[o.status].tone}>{PO_STATUS[o.status].label}</Chip>
                </div>
                <p className="mt-1.5 font-semibold">{o.supplierName}</p>
                <p className="line-clamp-2 text-13 text-muted">{o.items.map((i) => `${i.name} × ${formatNumber(i.qty)} ${i.unit}`).join(' · ')}</p>
                <div className="mt-2 flex min-h-8 flex-wrap items-center gap-2">
                  <span className="mr-auto text-13 text-muted">
                    {o.receivedAt ? `Teslim ${formatDayMonth(o.receivedAt)}` : o.expectedAt ? `Beklenen ${formatDayMonth(o.expectedAt)}` : formatDayMonth(o.createdAt)}
                  </span>
                  {o.total !== undefined && <span className="num text-base font-bold">{money(o.total)}</span>}
                  {writable && o.status === 'ordered' && (
                    <Button variant="primary" icon={<ArrowDownToLine className="size-4" />} onClick={() => onOrder({ kind: 'receive', po: o })}>Teslim al</Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {costly && (
        <Card>
          <CardTitle meta={<span className="num font-bold text-text">{money(total)}</span>}>Kategoriye göre değer</CardTitle>
          <div aria-hidden className="flex h-3 gap-1">
            {byCategory.filter((c) => c.value > 0).map((c) => (
              <span key={c.name} className="rounded-full" style={{ flexGrow: c.value, flexBasis: 0, background: colorOf(c.name) }} />
            ))}
          </div>
          <ul className="mt-2">
            {byCategory.map((c) => (
              <li key={c.name} className="flex items-center gap-2.5 px-1 py-2">
                <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: colorOf(c.name) }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{c.name}</p>
                  <p className="text-13 text-muted">{c.count} malzeme{c.below > 0 && <span className="font-semibold text-status-new"> · {c.below} par altında</span>}</p>
                </div>
                <div className="text-right">
                  <p className="num font-bold">{money(c.value)}</p>
                  <p className="num text-13 text-muted">%{total ? Math.round((c.value / total) * 100) : 0}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <CardTitle meta={`${bySupplier.filter((s) => s.below > 0).length}/${bySupplier.length} eksikli`} to="/stok?sekme=tedarikciler" toLabel="Tedarikçiler sekmesine git">
          Tedarikçiler
        </CardTitle>
        {!bySupplier.length ? (
          <p className="text-muted">Henüz tedarikçi yok.</p>
        ) : (
          <ul className="divide-y divide-line">
            {bySupplier.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-2.5">
                <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-[12px] border border-line bg-surface-2 text-13 font-bold">
                  {s.name.split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toLocaleUpperCase('tr-TR')).join('')}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{s.name}</p>
                  <p className="num text-13 text-muted">{s.count} malzeme{costly ? ` · ${money(s.value)}` : ''}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {s.below > 0 && <Chip tone={s.below > 2 ? 'preparing' : 'new'}>{s.below} par altında</Chip>}
                  {coming.some((o) => o.supplierId === s.id) ? (
                    <span className="inline-flex items-center gap-1 text-13 font-bold text-status-ready"><Truck aria-hidden className="size-3.5" />Yolda</span>
                  ) : (
                    writable && <Button aria-label={`${s.name}: sipariş oluştur`} onClick={() => onOrder({ kind: 'new', supplierId: s.id })}>Sipariş</Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

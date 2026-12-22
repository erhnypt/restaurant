import type { Ingredient, Supplier } from '@sofra/shared';
import { ClipboardCheck, Minus, Package, Plus, Search, Trash2, TriangleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { formatMoney, formatNumber } from '../../lib/format';
import { errorMessage } from '../../lib/queryClient';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import {
  Button, Card, CHART_COLORS, chartAxis, chartGrid, ChartFrame, ChartTooltip, Checkbox, Chip, ConfirmDialog, Dialog, Drawer,
  EmptyState, Field, FormError, IconButton, Input, MoneyInput, QtyInput, SegmentedControl, Select, StatTile, Table,
} from '../../ui';
import { UNITS } from './labels';

const qty = (n: number, unit: string) => `${formatNumber(n)} ${unit}`;

/** Sayım (yeni toplam), fire veya alış. */
function MovementDialog({ item, onClose }: { item: Ingredient; onClose: () => void }) {
  const { canWrite } = useSession();
  const [type, setType] = useState<'count' | 'waste' | 'purchase'>('count');
  const [amount, setAmount] = useState<number | null>(Math.max(item.onHand, 0));
  const [unitCost, setUnitCost] = useState<number | null>(item.unitCost ?? null);
  const [note, setNote] = useState('');
  const save = useApiMutation({
    idempotent: true,
    silent: true,
    successMessage: 'Stok güncellendi.',
    invalidate: [qk.inventory(), qk.menu()],
    mutationFn: (body: Record<string, unknown>, { idempotencyKey }) => api.post('/inventory/movements', body, { idempotencyKey }),
    onSuccess: onClose,
  });
  const invalid = amount === null || (type !== 'count' && amount <= 0) || (type === 'purchase' && unitCost === null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (invalid) return;
    save.mutate({
      ingredientId: item.id,
      type,
      qty: amount,
      ...(type === 'purchase' ? { unitCost } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    });
  };
  const bump = (d: number) => setAmount(Math.max(0, Math.round(((amount ?? 0) + d) * 1000) / 1000));
  const diff = amount === null ? null : Math.round((amount - item.onHand) * 1000) / 1000;
  const label = type === 'count' ? 'Sayılan miktar' : type === 'waste' ? 'Fire miktarı' : 'Alınan miktar';
  return (
    <Dialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={item.name}
      description={`Kayıtlı stok: ${qty(item.onHand, item.unit)}`}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" form="movement-form" variant="primary" disabled={invalid} loading={save.isPending}>Kaydet</Button>
        </>
      }
    >
      <form id="movement-form" onSubmit={submit} className="space-y-4">
        <SegmentedControl
          label="Hareket türü"
          value={type}
          onValueChange={(v) => {
            setType(v as typeof type);
            setAmount(v === 'count' ? Math.max(item.onHand, 0) : null);
          }}
          options={[{ value: 'count', label: 'Sayım' }, { value: 'waste', label: 'Fire' }, ...(canWrite('inventory.write') ? [{ value: 'purchase', label: 'Alış' }] : [])]}
        />
        <div className="flex items-end gap-2">
          <IconButton variant="secondary" label="Bir azalt" onClick={() => bump(-1)}><Minus className="size-4" /></IconButton>
          <Field label={`${label} (${item.unit})`} className="flex-1"><QtyInput value={amount} onChange={setAmount} /></Field>
          <IconButton variant="secondary" label="Bir artır" onClick={() => bump(1)}><Plus className="size-4" /></IconButton>
        </div>
        {type === 'count' && diff !== null && <p className="text-13 text-muted">Fark: <span className="num font-semibold text-text">{diff > 0 ? '+' : ''}{qty(diff, item.unit)}</span></p>}
        {type === 'purchase' && <Field label={`Birim maliyet (1 ${item.unit})`}><MoneyInput value={unitCost} onChange={setUnitCost} /></Field>}
        <Field label="Not" optional><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
        <FormError>{save.error ? errorMessage(save.error) : null}</FormError>
      </form>
    </Dialog>
  );
}

function IngredientDrawer({ item, suppliers, onClose }: { item: Ingredient | null; suppliers: Supplier[]; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState(item?.category ?? '');
  const [unit, setUnit] = useState<string>(item?.unit ?? 'kg');
  const [par, setPar] = useState<number | null>(item?.parLevel ?? 0);
  const [onHand, setOnHand] = useState<number | null>(0);
  const [unitCost, setUnitCost] = useState<number | null>(item?.unitCost ?? 0);
  const [supplierId, setSupplierId] = useState(item?.supplierId ?? '');
  const [confirming, setConfirming] = useState(false);
  const invalidate = [qk.inventory(), qk.menu()];
  const save = useApiMutation({
    silent: true,
    successMessage: item ? 'Malzeme güncellendi.' : 'Malzeme eklendi.',
    invalidate,
    mutationFn: () => {
      const body = { name: name.trim(), category: category.trim(), unit, parLevel: par ?? 0, unitCost: unitCost ?? 0, supplierId: supplierId || null };
      return item
        ? api.patch(`/inventory/ingredients/${item.id}`, { ...body, isActive: true })
        : api.post('/inventory/ingredients', { ...body, onHand: onHand ?? 0 });
    },
    onSuccess: onClose,
  });
  const remove = useApiMutation({
    mutationFn: () => api.delete(`/inventory/ingredients/${item!.id}`),
    invalidate,
    successMessage: 'Malzeme kaldırıldı.',
    onSuccess: onClose,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  return (
    <Drawer
      open
      onOpenChange={(v) => !v && onClose()}
      title={item ? item.name : 'Yeni malzeme'}
      footer={
        <>
          {item?.isActive && <Button variant="dangerOutline" className="mr-auto" icon={<Trash2 className="size-4" />} onClick={() => setConfirming(true)}>Kaldır</Button>}
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" form="ingredient-form" variant="primary" disabled={!name.trim() || !category.trim()} loading={save.isPending}>
            {item && !item.isActive ? 'Geri aç' : 'Kaydet'}
          </Button>
        </>
      }
    >
      <form id="ingredient-form" onSubmit={submit} className="space-y-4">
        <Field label="Malzeme adı"><Input required value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
        <Field label="Kategori" hint="Ör. Sebze, Et, İçecek"><Input required value={category} onChange={(e) => setCategory(e.target.value)} maxLength={60} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Birim"><Select value={unit} onChange={(e) => setUnit(e.target.value)} options={UNITS} /></Field>
          <Field label="Par seviyesi"><QtyInput value={par} onChange={setPar} /></Field>
          {!item && <Field label="Açılış stoğu"><QtyInput value={onHand} onChange={setOnHand} /></Field>}
          <Field label="Birim maliyet"><MoneyInput value={unitCost} onChange={setUnitCost} /></Field>
        </div>
        <Field label="Tedarikçi" optional>
          <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} placeholder="Seçilmedi" options={suppliers.map((s) => ({ value: s.id, label: s.name }))} />
        </Field>
        <FormError>{save.error ? errorMessage(save.error) : null}</FormError>
      </form>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Malzeme kaldırılsın mı?"
        description="Hareketi veya reçetesi olan malzeme silinmez, pasifleştirilir."
        confirmLabel="Kaldır"
        danger
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </Drawer>
  );
}

export function Ingredients({ ingredients, suppliers }: { ingredients: Ingredient[]; suppliers: Supplier[] }) {
  const { can, canWrite } = useSession();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [belowOnly, setBelowOnly] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<Ingredient | 'new' | null>(null);
  const [counting, setCounting] = useState<Ingredient | null>(null);

  const active = ingredients.filter((i) => i.isActive);
  const below = active.filter((i) => i.onHand < i.parLevel);
  const categories = [...new Set(active.map((i) => i.category))].sort((a, b) => a.localeCompare(b, 'tr'));
  const term = search.trim().toLocaleLowerCase('tr-TR');
  const rows = (showInactive ? ingredients : active).filter(
    (i) => (!category || i.category === category) && (!belowOnly || i.onHand < i.parLevel) && (!term || i.name.toLocaleLowerCase('tr-TR').includes(term)),
  );
  const byCategory = categories
    .map((c) => ({ category: c, value: active.filter((i) => i.category === c).reduce((sum, i) => sum + Math.max(i.value ?? 0, 0), 0) }))
    .sort((a, b) => b.value - a.value);
  // Maliyetler yalnızca inventory.write izni olana döner (mutfak görmez).
  const costly = can('inventory.write');
  const addButton = canWrite('inventory.write') && (
    <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Yeni malzeme</Button>
  );

  return (
    <div className="space-y-4">
      {!ingredients.length ? (
        <EmptyState icon={Package} title="Henüz malzeme yok" description="Malzemeleri ekleyin; reçeteli ürünler satıldıkça stok kendiliğinden düşer." action={addButton || undefined} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {costly && <StatTile label="Stok değeri" value={formatMoney(byCategory.reduce((s, c) => s + c.value, 0))} icon={Package} />}
            <StatTile label="Par altında" value={below.length} hint="Sipariş verilmesi gerekenler" icon={TriangleAlert} />
            <StatTile label="Malzeme" value={active.length} hint={`${categories.length} kategori`} icon={ClipboardCheck} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative block w-full sm:w-56">
              <span className="sr-only">Malzeme ara</span>
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <Input className="pl-9" placeholder="Malzeme ara" value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <Select className="w-full sm:w-48" aria-label="Kategori" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Tüm kategoriler" options={categories.map((c) => ({ value: c, label: c }))} />
            <Checkbox checked={belowOnly} onCheckedChange={setBelowOnly}>Yalnızca par altı</Checkbox>
            {active.length < ingredients.length && <Checkbox checked={showInactive} onCheckedChange={setShowInactive}>Pasifler</Checkbox>}
            <div className="ml-auto">{addButton}</div>
          </div>
          <Card>
            {rows.length ? (
              <Table
                caption="Malzemeler"
                rows={rows}
                rowKey={(i) => i.id}
                columns={[
                  {
                    header: 'Malzeme',
                    primary: true,
                    cell: (i) => (
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{i.name}</span>
                        {!i.isActive && <Chip>Pasif</Chip>}
                        {i.onHand < 0 ? <Chip tone="late" icon={TriangleAlert}>Eksi</Chip> : i.onHand < i.parLevel && <Chip tone="preparing" icon={TriangleAlert}>Par altı</Chip>}
                      </span>
                    ),
                  },
                  { header: 'Kategori', cell: (i) => i.category },
                  { header: 'Eldeki', align: 'right', cell: (i) => <span data-testid={`onhand-${i.name}`}>{qty(i.onHand, i.unit)}</span> },
                  { header: 'Par', align: 'right', cell: (i) => qty(i.parLevel, i.unit) },
                  { header: 'Kalan gün', align: 'right', cell: (i) => (i.daysLeft === null ? '—' : formatNumber(Math.max(0, Math.round(i.daysLeft)))) },
                  ...(costly
                    ? [
                        { header: 'Birim maliyet', align: 'right' as const, cell: (i: Ingredient) => formatMoney(i.unitCost ?? 0) },
                        { header: 'Değer', align: 'right' as const, cell: (i: Ingredient) => formatMoney(i.value ?? 0) },
                      ]
                    : []),
                  {
                    header: 'İşlem',
                    align: 'right',
                    cell: (i) => (
                      <span className="inline-flex flex-wrap justify-end gap-2">
                        {canWrite('inventory.count') && i.isActive && <Button onClick={() => setCounting(i)} aria-label={`${i.name} say`}>Say</Button>}
                        {canWrite('inventory.write') && <Button variant="ghost" onClick={() => setEditing(i)} aria-label={`${i.name} düzenle`}>Düzenle</Button>}
                      </span>
                    ),
                  },
                ]}
              />
            ) : (
              <EmptyState icon={Search} title="Eşleşen malzeme yok" />
            )}
          </Card>
          {costly && <ChartFrame
            title="Kategoriye göre stok değeri"
            unit="₺"
            height={Math.max(160, byCategory.length * 36 + 40)}
            isEmpty={!byCategory.some((c) => c.value > 0)}
            emptyText="Stok değeri henüz sıfır."
            table={{ columns: ['Kategori', 'Değer'], rows: byCategory.map((c) => [c.category, formatMoney(c.value)]) }}
          >
            <BarChart data={byCategory} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid {...chartGrid} vertical horizontal={false} />
              <XAxis type="number" {...chartAxis} tickFormatter={(v: number) => formatNumber(v / 100)} />
              <YAxis type="category" dataKey="category" width={96} {...chartAxis} />
              <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip format={formatMoney} />} />
              <Bar isAnimationActive={false} dataKey="value" name="Stok değeri" fill={CHART_COLORS[0]} radius={[0, 4, 4, 0]} maxBarSize={20} />
            </BarChart>
          </ChartFrame>}
        </>
      )}
      {editing && <IngredientDrawer item={editing === 'new' ? null : editing} suppliers={suppliers} onClose={() => setEditing(null)} />}
      {counting && <MovementDialog item={counting} onClose={() => setCounting(null)} />}
    </div>
  );
}

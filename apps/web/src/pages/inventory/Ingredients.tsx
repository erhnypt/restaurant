import type { Ingredient, Supplier } from '@sofra/shared';
import { Ellipsis, Minus, Package, Pencil, Plus, Search, Trash2, TriangleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { formatMoney, formatNumber } from '../../lib/format';
import { errorMessage } from '../../lib/queryClient';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import {
  Button, Card, CardTitle, Checkbox, Chip, ConfirmDialog, Dialog, Drawer, EmptyState, Field, FilterChips, FormError, IconButton, Input, Menu,
  MoneyInput, ProgressBar, QtyInput, SearchInput, SegmentedControl, Select, Table,
} from '../../ui';
import { money } from '../reports/format';
import { CATEGORY_COLORS, UNITS } from './labels';
import { OrderDrawer, type Mode } from './PurchaseOrders';
import { Side } from './Side';

const qty = (n: number, unit: string) => `${formatNumber(n)} ${unit}`;

/** Sayım (yeni toplam), fire veya alış. */
function MovementDialog({ item, delta = 0, onClose }: { item: Ingredient; delta?: number; onClose: () => void }) {
  const { canWrite } = useSession();
  const [type, setType] = useState<'count' | 'waste' | 'purchase'>('count');
  const [amount, setAmount] = useState<number | null>(Math.max(Math.round((item.onHand + delta) * 1000) / 1000, 0));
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
  const [category, setCategory] = useState('all');
  const [belowOnly, setBelowOnly] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<Ingredient | 'new' | null>(null);
  const [counting, setCounting] = useState<{ item: Ingredient; delta: number } | null>(null);
  const [order, setOrder] = useState<Mode | null>(null);

  const active = ingredients.filter((i) => i.isActive);
  const below = active.filter((i) => i.onHand < i.parLevel);
  const categories = [...new Set(active.map((i) => i.category))].sort((a, b) => a.localeCompare(b, 'tr'));
  const colorOf = (c: string) => CATEGORY_COLORS[Math.max(0, categories.indexOf(c)) % CATEGORY_COLORS.length]!;
  const term = search.trim().toLocaleLowerCase('tr-TR');
  const ratio = (i: Ingredient) => (i.parLevel > 0 ? i.onHand / i.parLevel : Number.MAX_SAFE_INTEGER);
  const rows = (showInactive ? ingredients : active)
    .filter((i) => (category === 'all' || i.category === category) && (!belowOnly || i.onHand < i.parLevel) && (!term || i.name.toLocaleLowerCase('tr-TR').includes(term)))
    .sort((a, b) => ratio(a) - ratio(b) || a.name.localeCompare(b.name, 'tr'));
  // Maliyetler yalnızca inventory.write izni olana döner (mutfak görmez).
  const costly = can('inventory.write');
  const addButton = canWrite('inventory.write') && (
    <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Yeni malzeme</Button>
  );

  const stepper = (i: Ingredient) => (
    <span className="inline-flex items-center justify-end gap-1">
      {canWrite('inventory.count') && i.isActive && (
        <span className="inline-flex h-11 items-center rounded-full bg-surface-2">
          <IconButton className="size-11" label={`${i.name}: bir eksik`} onClick={() => setCounting({ item: i, delta: -1 })}><Minus aria-hidden className="size-4" /></IconButton>
          <button type="button" className="num min-h-11 min-w-11 rounded-full px-1 font-bold hover:bg-surface-3" aria-label={`${i.name} say`} title="Say" onClick={() => setCounting({ item: i, delta: 0 })}>
            {formatNumber(i.onHand)}
          </button>
          <IconButton className="size-11" label={`${i.name}: bir fazla`} onClick={() => setCounting({ item: i, delta: 1 })}><Plus aria-hidden className="size-4" /></IconButton>
        </span>
      )}
      {canWrite('inventory.write') && (
        <Menu
          trigger={<IconButton className="size-11" label={`${i.name} işlemleri`}><Ellipsis aria-hidden className="size-4" /></IconButton>}
          items={[{ label: 'Düzenle', icon: <Pencil className="size-4" />, onSelect: () => setEditing(i) }]}
        />
      )}
    </span>
  );

  return (
    <div className="space-y-4">
      {!ingredients.length ? (
        <Card>
          <EmptyState icon={Package} title="Henüz malzeme yok" description="Malzemeleri ekleyin; reçeteli ürünler satıldıkça stok kendiliğinden düşer." action={addButton || undefined} />
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <FilterChips
              label="Kategoriler"
              value={category}
              onValueChange={setCategory}
              options={[
                { value: 'all', label: 'Tümü', count: active.length },
                ...categories.map((c) => ({ value: c, label: c, dot: colorOf(c), count: active.filter((i) => i.category === c).length })),
              ]}
            />
            <SearchInput className="w-full sm:w-44" aria-label="Malzeme ara" placeholder="Malzeme ara" value={search} onChange={(e) => setSearch(e.target.value)} />
            <Button aria-pressed={belowOnly} className={belowOnly ? 'bg-primary text-on-primary hover:bg-primary' : ''} icon={<TriangleAlert className="size-4" />} onClick={() => setBelowOnly((v) => !v)}>
              Yalnızca par altı <span className="num">{below.length}</span>
            </Button>
            {active.length < ingredients.length && <Checkbox checked={showInactive} onCheckedChange={setShowInactive}>Pasifler</Checkbox>}
            <div className="ml-auto">{addButton}</div>
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,883fr)_minmax(0,403fr)]">
            <Card>
              <CardTitle meta={`${rows.length} malzeme`}>Stok sayımı</CardTitle>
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
                        <span className="flex items-center gap-2.5">
                          <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: colorOf(i.category) }} />
                          <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-2 font-semibold">
                              {i.name}
                              {!i.isActive && <Chip>Pasif</Chip>}
                              {i.onHand < 0 && <Chip tone="late" icon={TriangleAlert}>Eksi</Chip>}
                            </span>
                            <span className="block text-13 font-medium text-muted">{i.category}{i.supplierName ? ` · ${i.supplierName}` : ''}</span>
                          </span>
                        </span>
                      ),
                    },
                    {
                      header: 'Eldeki / par',
                      className: 'md:w-44',
                      cell: (i) => (
                        <span className="inline-block w-36 text-left">
                          <span className="num block whitespace-nowrap">
                            <span className="font-bold" data-testid={`onhand-${i.name}`}>{qty(i.onHand, i.unit)}</span>
                            <span className="text-muted"> / {qty(i.parLevel, i.unit)}</span>
                            {i.onHand < i.parLevel && <span className="sr-only"> (par altı)</span>}
                          </span>
                          <ProgressBar
                            className="mt-1.5"
                            value={Math.max(0, i.onHand)}
                            max={i.parLevel > 0 ? i.parLevel * 1.5 : Math.max(1, i.onHand)}
                            marker={i.parLevel > 0 ? i.parLevel : undefined}
                            tone={ratio(i) < 0.5 ? 'peach' : ratio(i) < 1 ? 'butter' : 'mint'}
                            label={`${i.name} stok düzeyi`}
                          />
                        </span>
                      ),
                    },
                    {
                      header: 'Kalan gün',
                      cell: (i) => (i.daysLeft === null ? '—' : i.daysLeft < 1 ? <span className="font-bold text-danger">Bugün biter</span> : <span className={`num whitespace-nowrap ${i.daysLeft < 2 ? 'text-danger' : i.daysLeft < 4 ? 'text-status-new' : ''}`}><b>{formatNumber(Math.round(i.daysLeft * 10) / 10)}</b> gün</span>),
                    },
                    ...(costly
                      ? [
                          { header: 'Birim maliyet', align: 'right' as const, cell: (i: Ingredient) => formatMoney(i.unitCost ?? 0) },
                          { header: 'Değer', align: 'right' as const, cell: (i: Ingredient) => <b>{money(i.value ?? 0)}</b> },
                        ]
                      : []),
                    { header: 'Sayım', align: 'right', cell: stepper },
                  ]}
                />
              ) : (
                <EmptyState icon={Search} title="Eşleşen malzeme yok" />
              )}
            </Card>
            <Side ingredients={active} suppliers={suppliers} categories={categories} colorOf={colorOf} onOrder={setOrder} />
          </div>
        </>
      )}
      {editing && <IngredientDrawer item={editing === 'new' ? null : editing} suppliers={suppliers} onClose={() => setEditing(null)} />}
      {counting && <MovementDialog item={counting.item} delta={counting.delta} onClose={() => setCounting(null)} />}
      {order && <OrderDrawer mode={order} ingredients={ingredients} suppliers={suppliers} onClose={() => setOrder(null)} />}
    </div>
  );
}

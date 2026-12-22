import { vatFromGross, type Ingredient, type MenuCategory, type ProductDetail, type Station } from '@sofra/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { formatMoney, formatNumber } from '../../lib/format';
import { errorMessage } from '../../lib/queryClient';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Chip, ConfirmDialog, Drawer, ErrorState, Field, FormError, IconButton, Input, MoneyInput, NumberStepper, PageSkeleton, Select, Switch, Textarea } from '../../ui';
import { QtyInput } from '../inventory/QtyInput';
import { percent, STATION_LABELS } from './labels';

interface Line { key: number; ingredientId: string; qty: number | null }
interface Props { id: string | null; categories: MenuCategory[]; onClose: () => void; onCreated: (id: string) => void }

const FORM_ID = 'product-form';

export function ProductDrawer(props: Props) {
  const q = useQuery({
    queryKey: qk.menu('product', props.id),
    queryFn: () => api.get<ProductDetail>(`/menu/products/${props.id}`),
    enabled: !!props.id,
  });
  const { canWrite } = useSession();
  const writable = canWrite('menu.write');
  const product = props.id ? q.data : undefined;

  if (props.id && !product) {
    return (
      <Drawer open onOpenChange={(v) => !v && props.onClose()} title="Ürün" wide>
        {q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : <PageSkeleton />}
      </Drawer>
    );
  }
  return writable ? <ProductEditor {...props} product={product} /> : <ProductView product={product!} categories={props.categories} onClose={props.onClose} />;
}

function ProductView({ product: p, categories, onClose }: { product: ProductDetail; categories: MenuCategory[]; onClose: () => void }) {
  return (
    <Drawer open onOpenChange={(v) => !v && onClose()} title={p.name} description={categories.find((c) => c.id === p.categoryId)?.name} wide>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="num font-display text-2xl font-bold">{formatMoney(p.price)}</span>
          {p.soldOut && <Chip tone="late">Tükendi</Chip>}
          {p.tags.map((t) => <Chip key={t}>{t}</Chip>)}
        </div>
        {p.description && <p>{p.description}</p>}
        <p className="text-muted">{STATION_LABELS[p.station]} istasyonu · {p.prepMin} dk hazırlık</p>
        <section>
          <h3 className="mb-2 text-base font-bold">Reçete</h3>
          {p.recipe.length ? (
            <ul className="divide-y divide-line">
              {p.recipe.map((l) => (
                <li key={l.ingredientId} className="flex justify-between gap-3 py-2">
                  <span>{l.name}</span>
                  <span className="num">{formatNumber(l.qty)} {l.unit}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">Bu ürün için reçete girilmemiş.</p>
          )}
        </section>
      </div>
    </Drawer>
  );
}

function ProductEditor({ product, categories, onClose, onCreated }: Props & { product?: ProductDetail }) {
  const { settings, hasFeature, can, canWrite } = useSession();
  const client = useQueryClient();
  const nextKey = useRef(1000);
  const [name, setName] = useState(product?.name ?? '');
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? categories[0]?.id ?? '');
  const [price, setPrice] = useState<number | null>(product?.price ?? null);
  const [vat, setVat] = useState(product?.vatRateBp ?? settings.defaultVatBp);
  const [station, setStation] = useState<Station>(product?.station ?? 'hot');
  const [prep, setPrep] = useState(product?.prepMin ?? 10);
  const [tags, setTags] = useState(product?.tags.join(', ') ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [isActive, setActive] = useState(product?.isActive ?? true);
  const [lines, setLines] = useState<Line[]>(() => product?.recipe.map((l, i) => ({ key: i, ingredientId: l.ingredientId, qty: l.qty })) ?? []);
  const [dirtyRecipe, setDirtyRecipe] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const recipeAllowed = hasFeature('inventory') && can('inventory.read');

  const ingredients = useQuery({
    queryKey: qk.inventory('ingredients', 'all'),
    queryFn: () => api.get<{ data: Ingredient[] }>('/inventory/ingredients', { includeInactive: true }),
    enabled: can('inventory.read'),
  });
  const byId = new Map((ingredients.data?.data ?? []).map((i) => [i.id, i]));
  const editLines = (next: Line[]) => {
    setLines(next);
    setDirtyRecipe(true);
  };

  // Plan reçeteyi kapatmışsa sunucunun maliyeti gösterilir.
  const foodCost = recipeAllowed
    ? Math.round(lines.reduce((sum, l) => sum + (l.qty ?? 0) * (byId.get(l.ingredientId)?.unitCost ?? 0), 0))
    : (product?.foodCost ?? 0);
  const net = price === null ? 0 : price - vatFromGross(price, vat);
  const marginBp = net > 0 ? Math.round(((net - foodCost) / net) * 10_000) : 0;

  const save = useApiMutation({
    silent: true,
    successMessage: product ? 'Ürün güncellendi.' : 'Ürün eklendi.',
    mutationFn: async () => {
      const body = {
        categoryId,
        name: name.trim(),
        price: price!,
        vatRateBp: vat,
        station,
        prepMin: prep,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
        description: description.trim() || null,
      };
      let id = product?.id;
      if (id) await api.patch(`/menu/products/${id}`, { ...body, isActive });
      else id = (await api.post<{ id: string }>('/menu/products', body)).id;
      if (recipeAllowed && dirtyRecipe) {
        try {
          await api.put(`/menu/products/${id}/recipe`, { items: lines.map((l) => ({ ingredientId: l.ingredientId, qty: l.qty })) });
        } catch (err) {
          // Ürün oluştu: tekrar kaydetme ikinci bir ürün açmasın.
          if (!product) {
            await client.invalidateQueries({ queryKey: qk.menu() });
            onCreated(id);
          }
          throw err;
        }
      }
      await client.invalidateQueries({ queryKey: qk.menu() });
      return id;
    },
    onSuccess: onClose,
  });
  const remove = useApiMutation({
    mutationFn: () => api.delete(`/menu/products/${product!.id}`),
    invalidate: [qk.menu()],
    successMessage: 'Ürün kaldırıldı.',
    onSuccess: onClose,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'Ürün adı gerekli.';
    if (price === null) next.price = 'Geçerli bir fiyat girin.';
    if (recipeAllowed && lines.some((l) => !l.ingredientId || !l.qty)) next.recipe = 'Her satırda malzeme ve sıfırdan büyük miktar olmalı.';
    else if (new Set(lines.map((l) => l.ingredientId)).size !== lines.length) next.recipe = 'Aynı malzeme birden fazla kez eklenmiş.';
    setErrors(next);
    if (!Object.keys(next).length) save.mutate();
  };

  const vatOptions = [...new Set([0, 100, 1000, 2000, settings.defaultVatBp, vat])].sort((a, b) => a - b);

  return (
    <Drawer
      open
      onOpenChange={(v) => !v && onClose()}
      title={product ? product.name : 'Yeni ürün'}
      wide
      footer={
        <>
          {product && <Button variant="dangerOutline" className="mr-auto" icon={<Trash2 className="size-4" />} onClick={() => setConfirming(true)}>Kaldır</Button>}
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" form={FORM_ID} variant="primary" loading={save.isPending}>Kaydet</Button>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={submit} className="space-y-4">
        <Field label="Ürün adı" error={errors.name}><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kategori">
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} options={categories.map((c) => ({ value: c.id, label: c.name }))} />
          </Field>
          <Field label="İstasyon">
            <Select value={station} onChange={(e) => setStation(e.target.value as Station)} options={Object.entries(STATION_LABELS).map(([value, label]) => ({ value, label }))} />
          </Field>
          <Field label="Satış fiyatı (KDV dahil)" error={errors.price}>
            <MoneyInput value={price} onChange={setPrice} />
          </Field>
          <Field label="KDV oranı">
            <Select value={String(vat)} onChange={(e) => setVat(Number(e.target.value))} options={vatOptions.map((v) => ({ value: String(v), label: percent(v) }))} />
          </Field>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-13 font-semibold">Hazırlık süresi (dk)</span>
          <NumberStepper label="Hazırlık süresi" value={prep} onChange={(v) => setPrep(Math.round(v))} min={0} max={600} />
        </div>
        <Field label="Etiketler" optional hint="Virgülle ayırın, ör. vegan, acılı"><Input value={tags} onChange={(e) => setTags(e.target.value)} /></Field>
        <Field label="Açıklama" optional><Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} /></Field>
        {product && <Switch label="Menüde" description="Kapalıysa yeni siparişe eklenemez." checked={isActive} onCheckedChange={setActive} />}

        <section aria-labelledby="recipe-title" className="space-y-2 border-t border-line pt-4">
          <h3 id="recipe-title" className="text-base font-bold">Reçete (1 porsiyon)</h3>
          {!recipeAllowed ? (
            <p className="text-muted">
              Reçete ve maliyet takibi planınızda yok. {can('billing.read') && <Link to="/ayarlar/abonelik" className="font-semibold text-primary underline">Aboneliği görüntüle</Link>}
            </p>
          ) : ingredients.isError ? (
            <ErrorState error={ingredients.error} onRetry={() => void ingredients.refetch()} />
          ) : ingredients.data && !ingredients.data.data.length ? (
            <p className="text-muted">
              Reçete için önce <Link to="/stok" className="font-semibold text-primary underline">stoğa malzeme ekleyin</Link>.
            </p>
          ) : (
            <>
              {lines.map((line, index) => {
                const unit = byId.get(line.ingredientId)?.unit;
                const patch = (value: Partial<Line>) => editLines(lines.map((l) => (l.key === line.key ? { ...l, ...value } : l)));
                return (
                  <div key={line.key} className="flex items-center gap-2" data-testid="recipe-line">
                    <Select
                      className="min-w-0 flex-1"
                      aria-label={`${index + 1}. malzeme`}
                      value={line.ingredientId}
                      onChange={(e) => patch({ ingredientId: e.target.value })}
                      placeholder="Malzeme seçin"
                      options={[...byId.values()]
                        .filter((i) => i.isActive || i.id === line.ingredientId)
                        .map((i) => ({ value: i.id, label: i.name }))}
                    />
                    <QtyInput className="w-20" aria-label={`${index + 1}. miktar`} value={line.qty} onChange={(qty) => patch({ qty })} />
                    <span className="w-8 shrink-0 text-13 text-muted">{unit}</span>
                    <IconButton label={`${index + 1}. satırı sil`} onClick={() => editLines(lines.filter((l) => l.key !== line.key))}>
                      <Trash2 className="size-4" />
                    </IconButton>
                  </div>
                );
              })}
              <Button icon={<Plus className="size-4" />} onClick={() => editLines([...lines, { key: nextKey.current++, ingredientId: '', qty: null }])}>Malzeme ekle</Button>
            </>
          )}
          {errors.recipe && <p role="alert" className="text-13 font-medium text-danger">{errors.recipe}</p>}
        </section>

        <dl className="grid grid-cols-3 gap-2 rounded-card border border-line bg-surface-2 p-3" aria-label="Maliyet özeti">
          <div><dt className="text-13 text-muted">Net fiyat</dt><dd className="num font-bold">{formatMoney(Math.max(net, 0))}</dd></div>
          <div><dt className="text-13 text-muted">Gıda maliyeti</dt><dd className="num font-bold">{foodCost ? formatMoney(foodCost) : '—'}</dd></div>
          <div><dt className="text-13 text-muted">Marj</dt><dd className="num font-bold" data-testid="drawer-margin">{foodCost && net > 0 ? percent(marginBp) : '—'}</dd></div>
        </dl>
        <FormError>{save.error ? errorMessage(save.error) : null}</FormError>
      </form>
      {canWrite('menu.write') && product && (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title="Ürün kaldırılsın mı?"
          description="Satış geçmişi olan ürün silinmez, menüden çıkarılır."
          confirmLabel="Kaldır"
          danger
          loading={remove.isPending}
          onConfirm={() => remove.mutate()}
        />
      )}
    </Drawer>
  );
}

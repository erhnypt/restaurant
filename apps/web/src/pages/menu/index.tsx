import type { MenuCategory, Product } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Clock, Plus, Search, Tags } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { formatMoney, formatNumber } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Avatar, Button, Chip, EmptyState, ErrorState, Input, PageSkeleton, SegmentedControl, Switch } from '../../ui';
import { CategoryDrawer } from './CategoryDrawer';
import { Engineering } from './Engineering';
import { percent, STATION_LABELS } from './labels';
import { ProductDrawer } from './ProductDrawer';

function ProductCard({ product: p, category, onOpen }: { product: Product; category: string; onOpen: () => void }) {
  const { canWrite } = useSession();
  const soldOut = useApiMutation({
    mutationFn: (value: boolean) => api.post(`/menu/products/${p.id}/sold-out`, { soldOut: value }),
    invalidate: [qk.menu()],
  });
  return (
    <li className="flex flex-col rounded-card border border-line bg-surface p-4" data-testid="product-card">
      <div className="flex items-start gap-3">
        <Avatar name={p.name} className="size-10" />
        <div className="min-w-0 flex-1">
          <button type="button" onClick={onOpen} className="min-h-11 text-left text-base font-bold underline-offset-4 hover:underline">
            {p.name}
          </button>
          <p className="text-13 text-muted">{category} · {STATION_LABELS[p.station]}</p>
        </div>
        <span className="num font-display text-xl font-bold whitespace-nowrap">{formatMoney(p.price)}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-13 text-muted">
        <span className="inline-flex items-center gap-1"><Clock aria-hidden className="size-3.5" />{p.prepMin} dk</span>
        <span>· 30 günde <span className="num font-semibold text-text">{formatNumber(p.sold30d)}</span> satış</span>
        {!p.isActive && <Chip>Menüde değil</Chip>}
        {p.soldOut && <Chip tone="late">Tükendi</Chip>}
        {p.tags.map((t) => <Chip key={t}>{t}</Chip>)}
      </div>
      {p.marginBp !== undefined && p.foodCost !== undefined && (
        <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3 text-13">
          <div>
            <dt className="text-muted">Gıda maliyeti</dt>
            <dd className="num font-semibold">{p.foodCost ? formatMoney(p.foodCost) : 'Reçete yok'}</dd>
          </div>
          <div>
            <dt className="text-muted">Marj</dt>
            <dd className="num font-semibold" data-testid="margin">{p.foodCost ? percent(p.marginBp) : '—'}</dd>
          </div>
        </dl>
      )}
      {canWrite('menu.soldout') && p.isActive && (
        <div className="mt-auto pt-2">
          <Switch label={<span className="text-13">Bugün tükendi<span className="sr-only">: {p.name}</span></span>} checked={p.soldOut} disabled={soldOut.isPending} onCheckedChange={(v) => soldOut.mutate(v)} />
        </div>
      )}
    </li>
  );
}

export default function MenuPage() {
  const { can, canWrite } = useSession();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const costly = can('menu.write');
  const view = costly && params.get('gorunum') === 'karlilik' ? 'engineering' : 'products';

  const categories = useQuery({ queryKey: qk.menu('categories'), queryFn: () => api.get<{ data: MenuCategory[] }>('/menu/categories') });
  const products = useQuery({
    queryKey: qk.menu('products', { costly }),
    queryFn: () => api.get<{ data: Product[] }>('/menu/products', { includeInactive: costly || undefined }),
  });

  const set = (key: string, value: string | null) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value === null) next.delete(key);
      else next.set(key, value);
      return next;
    }, { replace: true });
  const closeDrawer = () =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('urun');
      next.delete('yeni');
      return next;
    }, { replace: true });

  if (products.isPending || categories.isPending) return <PageSkeleton />;
  if (products.isError) return <ErrorState error={products.error} onRetry={() => void products.refetch()} />;
  if (categories.isError) return <ErrorState error={categories.error} onRetry={() => void categories.refetch()} />;

  const cats = categories.data.data;
  const names = new Map(cats.map((c) => [c.id, c.name]));
  const term = search.trim().toLocaleLowerCase('tr-TR');
  const list = products.data.data.filter(
    (p) => (category === 'all' || p.categoryId === category) && (!term || p.name.toLocaleLowerCase('tr-TR').includes(term)),
  );
  const soldOutCount = products.data.data.filter((p) => p.soldOut).length;
  const selected = params.get('urun');
  const creating = params.get('yeni') === '1' && canWrite('menu.write') && cats.length > 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {costly && (
          <SegmentedControl
            label="Görünüm"
            value={view}
            onValueChange={(v) => set('gorunum', v === 'engineering' ? 'karlilik' : null)}
            options={[{ value: 'products', label: 'Ürünler' }, { value: 'engineering', label: 'Kârlılık' }]}
          />
        )}
        {soldOutCount > 0 && <Chip tone="late">{soldOutCount} ürün bugün tükendi</Chip>}
        <div className="ml-auto flex flex-wrap gap-2">
          {canWrite('menu.write') && (
            <>
              <Button icon={<Tags className="size-4" />} onClick={() => setCategoriesOpen(true)}>Kategoriler</Button>
              <Button variant="primary" icon={<Plus className="size-4" />} disabled={!cats.length} onClick={() => set('yeni', '1')}>Yeni ürün</Button>
            </>
          )}
        </div>
      </div>

      {view === 'engineering' ? (
        <Engineering categories={names} onOpen={(id) => set('urun', id)} />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <label className="relative block w-full sm:w-64">
              <span className="sr-only">Menüde ara</span>
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <Input className="pl-9" placeholder="Menüde ara" value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <SegmentedControl
              label="Kategori"
              value={category}
              onValueChange={setCategory}
              options={[{ value: 'all', label: 'Tümü' }, ...cats.map((c) => ({ value: c.id, label: <span className="whitespace-nowrap">{c.name}</span> }))]}
            />
          </div>
          {list.length ? (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Ürünler">
              {list.map((p) => (
                <ProductCard key={p.id} product={p} category={names.get(p.categoryId) ?? ''} onOpen={() => set('urun', p.id)} />
              ))}
            </ul>
          ) : products.data.data.length ? (
            <EmptyState icon={Search} title="Eşleşen ürün yok" description="Aramayı veya kategori seçimini değiştirin." />
          ) : (
            <EmptyState
              icon={BookOpen}
              title="Menünüz henüz boş"
              description={cats.length ? 'İlk ürününüzü ekleyin; reçete girerseniz kâr marjı kendiliğinden hesaplanır.' : 'Önce bir kategori ekleyin (ör. Ana yemekler), ardından ürünleri girin.'}
              action={canWrite('menu.write') && (
                <Button variant="primary" onClick={() => (cats.length ? set('yeni', '1') : setCategoriesOpen(true))}>
                  {cats.length ? 'Ürün ekle' : 'Kategori ekle'}
                </Button>
              )}
            />
          )}
        </>
      )}

      <CategoryDrawer open={categoriesOpen} onOpenChange={setCategoriesOpen} categories={cats} />
      {(selected || creating) && <ProductDrawer key={selected ? 'edit' : 'new'} id={selected} categories={cats} onClose={closeDrawer} onCreated={(id) => setParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('yeni');
        next.set('urun', id);
        return next;
      }, { replace: true })} />}
    </div>
  );
}

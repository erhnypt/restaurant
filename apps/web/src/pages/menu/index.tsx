import type { MenuCategory, Product } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Ban, BookOpen, ChartPie, Plus, Search, Tags, UtensilsCrossed } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { useSession } from '../../app/session';
import { PageStats } from '../../app/shell/PageHead';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatMoney, formatNumber } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Card, Chip, CircleButton, EmptyState, ErrorState, FilterChips, HeadStat, InnerPanel, PageSkeleton, SearchInput, SegmentedControl, Switch } from '../../ui';
import { money } from '../reports/format';
import { CategoryDrawer } from './CategoryDrawer';
import { Engineering } from './Engineering';
import { percent } from './labels';
import { ProductDrawer } from './ProductDrawer';

/** Fotoğraf yerine: kategoriye göre dört tile renginden birinin soluk gradyanı. */
const ART = ['--butter-b', '--peach-b', '--mint-b', '--slate-a'];
const art = (i: number) => {
  const c = `var(${ART[i % ART.length]})`;
  return { background: `linear-gradient(140deg, color-mix(in srgb, ${c} 34%, transparent), color-mix(in srgb, ${c} 12%, transparent))` };
};

const Stat = ({ label, children, className }: { label: string; children: ReactNode; className?: string }) => (
  <div className="min-w-0 text-center">
    <dt className="truncate text-xs text-muted">{label}</dt>
    <dd className={cn('num font-bold', className)}>{children}</dd>
  </div>
);

function ProductCard({ product: p, category, tone, onOpen }: { product: Product; category: string; tone: number; onOpen: () => void }) {
  const { canWrite } = useSession();
  const soldOut = useApiMutation({
    mutationFn: (value: boolean) => api.post(`/menu/products/${p.id}/sold-out`, { soldOut: value }),
    invalidate: [qk.menu()],
  });
  const costed = p.marginBp !== undefined && p.foodCost !== undefined;
  const hasRecipe = costed && p.foodCost! > 0;
  const share = hasRecipe ? 100 - p.marginBp! / 100 : 0;
  const net = Math.round((p.price * 10_000) / (10_000 + p.vatRateBp));
  return (
    <li
      className="glass grid min-w-0 grid-cols-[104px_minmax(0,1fr)] content-start gap-x-3 rounded-card p-2.5 sm:flex sm:flex-col"
      data-testid="product-card"
    >
      <div aria-hidden={!p.soldOut || undefined} className="relative grid min-h-[104px] place-items-center overflow-hidden rounded-[20px] sm:h-[184px]" style={art(tone)}>
        <span aria-hidden className={cn('text-[4rem] leading-none font-semibold', p.soldOut ? 'opacity-20' : 'opacity-60')}>{p.name.charAt(0).toLocaleUpperCase('tr-TR')}</span>
        {p.soldOut && (
          <>
            <span aria-hidden className="absolute inset-0 bg-overlay" />
            <span className="absolute -rotate-8 rounded-[10px] border-2 border-white bg-danger-fill px-3 py-1 text-base font-bold text-on-danger shadow-tile sm:px-4 sm:text-xl">Tükendi</span>
          </>
        )}
      </div>
      <div className="min-w-0 sm:mt-2.5 sm:px-1.5">
        <div className="flex min-h-[26px] flex-wrap items-center justify-between gap-1.5">
          <span className="text-13 text-muted">{category} · {p.prepMin} dk</span>
          <span className="flex flex-wrap gap-1">
            {!p.isActive && <Chip>Menüde değil</Chip>}
            {p.tags.map((t) => <Chip key={t}>{t}</Chip>)}
          </span>
        </div>
        <button type="button" onClick={onOpen} className={cn('min-h-11 min-w-11 text-left text-[1.125rem] leading-6 font-semibold underline-offset-4 hover:underline', p.soldOut && 'text-muted')}>
          {p.name}
        </button>
        <p className="line-clamp-2 min-h-9 text-13 text-muted">{p.description}</p>
      </div>
      <div className="col-span-2 mt-2.5 flex flex-1 flex-col justify-end sm:px-1.5">
        <InnerPanel>
          <dl className={cn('grid gap-x-2 gap-y-2.5', costed ? 'grid-cols-4 sm:grid-cols-2' : 'grid-cols-2')}>
            <Stat label="Fiyat">{formatMoney(p.price)}</Stat>
            {costed && (
              <>
                <Stat label="Gıda maliyeti" className={!hasRecipe ? 'text-muted' : share <= 30 ? 'text-status-ready' : share <= 36 ? 'text-status-new' : 'text-danger'}>
                  {hasRecipe ? percent(share * 100) : 'Reçete yok'}
                </Stat>
                <Stat label="Marj">
                  {hasRecipe ? (
                    <>
                      {money(net - p.foodCost!)} <span className="text-xs font-semibold text-muted" data-testid="margin">{percent(p.marginBp!)}</span>
                    </>
                  ) : (
                    <span data-testid="margin">—</span>
                  )}
                </Stat>
              </>
            )}
            <Stat label="30 gün satış">{formatNumber(p.sold30d)}</Stat>
          </dl>
        </InnerPanel>
        <div className="flex min-h-11 items-center justify-between gap-2 pt-1">
          <span aria-hidden className={cn('text-13 font-bold', p.soldOut ? 'text-danger' : 'text-status-ready')}>{p.soldOut ? 'Bugün yok' : 'Satışta'}</span>
          {canWrite('menu.soldout') && p.isActive && (
            <Switch hideLabel label={`${p.name} satışta`} checked={!p.soldOut} disabled={soldOut.isPending} onCheckedChange={(v) => soldOut.mutate(!v)} />
          )}
        </div>
      </div>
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
  const tones = new Map(cats.map((c, i) => [c.id, i]));
  const term = search.trim().toLocaleLowerCase('tr-TR');
  const all = products.data.data;
  const list = all.filter(
    (p) => (category === 'all' || p.categoryId === category) && (!term || p.name.toLocaleLowerCase('tr-TR').includes(term)),
  );
  const listed = all.filter((p) => p.isActive);
  const out = listed.filter((p) => p.soldOut);
  const recipes = listed.filter((p) => p.marginBp !== undefined && !!p.foodCost);
  const foodShare = recipes.length ? Math.round(recipes.reduce((sum, p) => sum + 10_000 - p.marginBp!, 0) / recipes.length) : null;
  const selected = params.get('urun');
  const creating = params.get('yeni') === '1' && canWrite('menu.write') && cats.length > 0;

  return (
    <div className="space-y-4">
      <PageStats>
        <HeadStat icon={UtensilsCrossed} value={listed.length - out.length} label={`${listed.length} üründen satışta`} />
        {costly && (
          <HeadStat
            icon={ChartPie}
            value={foodShare === null ? '—' : percent(foodShare)}
            label="Ortalama gıda maliyeti"
            badge={foodShare === null ? undefined : foodShare <= 3000 ? '%30 hedefin altında' : '%30 hedefin üstünde'}
            badgeTone={foodShare !== null && foodShare <= 3000 ? 'ready' : 'preparing'}
          />
        )}
        <HeadStat icon={Ban} value={out.length} label="Bugün tükenen" badge={out[0]?.name} badgeTone="new" />
      </PageStats>

      <div className="flex flex-wrap items-center gap-2">
        {view === 'products' && (
          <>
            <FilterChips
              label="Kategori"
              value={category}
              onValueChange={setCategory}
              options={[{ value: 'all', label: 'Tümü', count: all.length }, ...cats.map((c) => ({ value: c.id, label: c.name, count: c.productCount }))]}
            />
            <SearchInput className="w-full sm:w-32 sm:min-w-36 sm:flex-1" aria-label="Menüde ara" placeholder="Menüde ara" value={search} onChange={(e) => setSearch(e.target.value)} />
          </>
        )}
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {costly && (
            <SegmentedControl
              label="Görünüm"
              value={view}
              onValueChange={(v) => set('gorunum', v === 'engineering' ? 'karlilik' : null)}
              options={[{ value: 'products', label: 'Ürünler' }, { value: 'engineering', label: 'Kârlılık' }]}
            />
          )}
          {canWrite('menu.write') && (
            <>
              <CircleButton label="Kategoriler" className="size-11" onClick={() => setCategoriesOpen(true)}>
                <Tags aria-hidden className="size-4" />
              </CircleButton>
              <Button variant="primary" icon={<Plus className="size-4" />} disabled={!cats.length} onClick={() => set('yeni', '1')}>Yeni ürün</Button>
            </>
          )}
        </div>
      </div>

      {view === 'engineering' ? (
        <Engineering categories={names} onOpen={(id) => set('urun', id)} />
      ) : list.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-label="Ürünler">
          {list.map((p) => (
            <ProductCard key={p.id} product={p} category={names.get(p.categoryId) ?? ''} tone={tones.get(p.categoryId) ?? 0} onOpen={() => set('urun', p.id)} />
          ))}
        </ul>
      ) : (
        <Card>
          {all.length ? (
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
        </Card>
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

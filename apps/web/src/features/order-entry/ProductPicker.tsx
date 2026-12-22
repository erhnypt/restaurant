import type { MenuCategory, Product } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, MessageSquarePlus, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { buttonStyles, EmptyState, ErrorState, IconButton, Input, NumberStepper, SegmentedControl, Skeleton } from '../../ui';

export interface CartLine {
  productId: string;
  name: string;
  price: number;
  qty: number;
  note?: string;
}

export const cartTotal = (lines: CartLine[]) => lines.reduce((sum, l) => sum + l.qty * l.price, 0);
export const toItems = (lines: CartLine[]) =>
  lines.map((l) => ({ productId: l.productId, qty: l.qty, note: l.note?.trim() || undefined }));

/** Ürün arama + seçilen kalemler. Fiyat yalnızca gösterim içindir; sunucu belirler. */
export function ProductPicker({ lines, onChange }: { lines: CartLine[]; onChange: (lines: CartLine[]) => void }) {
  const { can } = useSession();
  const [text, setText] = useState('');
  const [category, setCategory] = useState('all');
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const products = useQuery({ queryKey: qk.menu('products'), queryFn: () => api.get<{ data: Product[] }>('/menu/products') });
  const categories = useQuery({ queryKey: qk.menu('categories'), queryFn: () => api.get<{ data: MenuCategory[] }>('/menu/categories') });

  if (products.isPending) return <Skeleton className="h-48" />;
  if (products.isError) return <ErrorState error={products.error} onRetry={() => void products.refetch()} />;
  if (!products.data.data.length) {
    return (
      <EmptyState
        icon={BookOpen}
        title="Menüde henüz ürün yok"
        description={can('menu.write') ? 'Sipariş alabilmek için önce menüye ürün ekleyin.' : 'Menüye ürün eklenmesini isteyin.'}
        action={can('menu.write') ? <Link className={buttonStyles({ variant: 'primary' })} to="/menu?yeni=1">Ürün ekle</Link> : undefined}
      />
    );
  }

  const needle = text.trim().toLocaleLowerCase('tr-TR');
  const shown = products.data.data.filter(
    (p) => (needle ? p.name.toLocaleLowerCase('tr-TR').includes(needle) : category === 'all' || p.categoryId === category),
  );
  const add = (p: Product) => {
    const found = lines.find((l) => l.productId === p.id);
    onChange(found
      ? lines.map((l) => (l === found ? { ...l, qty: Math.min(100, l.qty + 1) } : l))
      : [...lines, { productId: p.id, name: p.name, price: p.price, qty: 1 }]);
  };
  const patch = (id: string, change: Partial<CartLine>) =>
    onChange(lines.flatMap((l) => (l.productId !== id ? [l] : change.qty === 0 ? [] : [{ ...l, ...change }])));

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <Input type="search" aria-label="Ürün ara" placeholder="Ürün ara…" className="pl-9" value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      {!needle && (
        <SegmentedControl
          label="Kategori"
          value={category}
          onValueChange={setCategory}
          options={[{ value: 'all', label: 'Tümü' }, ...(categories.data?.data ?? []).map((c) => ({ value: c.id, label: <span className="whitespace-nowrap">{c.name}</span> }))]}
        />
      )}
      <ul aria-label="Ürünler" className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
        {shown.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              disabled={p.soldOut}
              onClick={() => add(p)}
              className="flex min-h-12 w-full items-center gap-2 rounded-control border border-line bg-surface px-3 py-2 text-left hover:bg-surface-2 disabled:opacity-60"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.name}</span>
                <span className="num block text-13 text-muted">{formatMoney(p.price)}{p.soldOut && ' · Tükendi'}</span>
              </span>
              <Plus aria-hidden className="size-4 shrink-0 text-muted" />
            </button>
          </li>
        ))}
        {!shown.length && <li className="py-3 text-muted">Aramaya uyan ürün yok.</li>}
      </ul>
      {lines.length > 0 && (
        <div>
          <h3 className="mb-1 text-13 font-bold text-muted">Seçilen kalemler</h3>
          <ul aria-label="Seçilen kalemler" className="divide-y divide-line rounded-card border border-line">
            {lines.map((l) => (
              <li key={l.productId} className="space-y-2 p-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-32 flex-1">
                    <span className="block font-semibold">{l.name}</span>
                    <span className="num block text-13 text-muted">{formatMoney(l.price * l.qty)}</span>
                  </span>
                  <IconButton label={`${l.name} için not`} onClick={() => setNoteFor(noteFor === l.productId ? null : l.productId)}>
                    <MessageSquarePlus className="size-4" />
                  </IconButton>
                  <NumberStepper label={`${l.name} adedi`} value={l.qty} min={0} max={100} onChange={(qty) => patch(l.productId, { qty: Math.round(qty) })} />
                </div>
                {(noteFor === l.productId || l.note) && (
                  <Input aria-label={`${l.name} notu`} placeholder="Mutfağa not (ör. soğansız)" maxLength={500} value={l.note ?? ''} onChange={(e) => patch(l.productId, { note: e.target.value })} />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

import type { Product } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Ban } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Dialog, EmptyState, ErrorState, SearchInput, Skeleton, Switch } from '../../ui';

const lower = (s: string) => s.toLocaleLowerCase('tr-TR');

/** Dock "Tükendi işaretle": anahtar açık = satışta. */
export function SoldOutDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [text, setText] = useState('');
  const products = useQuery({ queryKey: qk.menu('products'), queryFn: () => api.get<{ data: Product[] }>('/menu/products'), enabled: open });
  const toggle = useApiMutation({
    mutationFn: (v: { id: string; soldOut: boolean }) => api.post(`/menu/products/${v.id}/sold-out`, { soldOut: v.soldOut }),
    invalidate: [qk.menu()],
  });
  const rows = (products.data?.data ?? []).filter((p) => p.isActive && lower(p.name).includes(lower(text.trim())));
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Tükendi işaretle" description="Kapalı ürünler bugün sipariş alınamaz.">
      <SearchInput aria-label="Ürün ara" placeholder="Ürün ara" value={text} onChange={(e) => setText(e.target.value)} />
      {products.isPending ? (
        <Skeleton className="mt-3 h-40" />
      ) : products.isError ? (
        <ErrorState error={products.error} onRetry={() => void products.refetch()} />
      ) : !rows.length ? (
        <EmptyState icon={Ban} title="Ürün bulunamadı" />
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {rows.map((p) => (
            <li key={p.id} className="py-1.5">
              <Switch
                label={p.name}
                description={p.soldOut ? 'Tükendi' : 'Satışta'}
                checked={!p.soldOut}
                disabled={toggle.isPending && toggle.variables?.id === p.id}
                onCheckedChange={(on) => toggle.mutate({ id: p.id, soldOut: !on })}
              />
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

import type { Ingredient, StockMovement } from '@sofra/shared';
import { History } from 'lucide-react';
import { useState } from 'react';
import { formatDateTime, formatNumber } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { usePaged } from '../../lib/usePaged';
import { Card, EmptyState, ErrorState, MoreButton, PageSkeleton, Select, Table } from '../../ui';
import { MOVEMENT_LABELS } from './labels';

export function Movements({ ingredients }: { ingredients: Ingredient[] }) {
  const [ingredientId, setIngredient] = useState('');
  const [type, setType] = useState('');
  const query = { ingredientId: ingredientId || undefined, type: type || undefined };
  const q = usePaged<StockMovement>(qk.inventory('movements', query), '/inventory/movements', query);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Select className="w-full sm:w-56" aria-label="Malzeme" value={ingredientId} onChange={(e) => setIngredient(e.target.value)} placeholder="Tüm malzemeler" options={ingredients.map((i) => ({ value: i.id, label: i.name }))} />
        <Select className="w-full sm:w-48" aria-label="Tür" value={type} onChange={(e) => setType(e.target.value)} placeholder="Tüm hareketler" options={Object.entries(MOVEMENT_LABELS).map(([value, label]) => ({ value, label }))} />
      </div>
      {q.isPending ? (
        <PageSkeleton />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !q.rows.length ? (
        <EmptyState icon={History} title="Hareket yok" />
      ) : (
        <Card>
          <Table
            caption="Stok hareketleri"
            rows={q.rows}
            rowKey={(m) => m.id}
            columns={[
              { header: 'Malzeme', primary: true, cell: (m) => m.ingredientName },
              { header: 'Zaman', cell: (m) => formatDateTime(m.createdAt) },
              { header: 'Tür', cell: (m) => MOVEMENT_LABELS[m.type] },
              { header: 'Değişim', align: 'right', cell: (m) => `${m.qtyDelta > 0 ? '+' : ''}${formatNumber(m.qtyDelta)} ${m.unit}` },
              { header: 'Not', cell: (m) => m.note ?? '—' },
            ]}
          />
          <MoreButton q={q} />
        </Card>
      )}
    </div>
  );
}

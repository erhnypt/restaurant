import type { menuEngineeringResponse } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { HelpCircle, Star, TrendingDown, Truck } from 'lucide-react';
import { useState } from 'react';
import type { z } from 'zod';
import { api } from '../../lib/api';
import { formatMoney, formatNumber } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { Card, Chip, EmptyState, ErrorState, PageSkeleton, SegmentedControl, Table, Tile } from '../../ui';

type Item = z.infer<typeof menuEngineeringResponse>['data'][number];
const CLASSES = {
  star: { label: 'Yıldız', icon: Star, tone: 'ready', tile: 'mint', hint: 'Çok satıyor, marjı yüksek. Öne çıkarın.' },
  plowhorse: { label: 'İş atı', icon: Truck, tone: 'new', tile: 'butter', hint: 'Çok satıyor, marjı düşük. Maliyeti veya fiyatı gözden geçirin.' },
  puzzle: { label: 'Bulmaca', icon: HelpCircle, tone: 'preparing', tile: 'peach', hint: 'Marjı yüksek, az satıyor. Daha görünür yapın.' },
  dog: { label: 'Zayıf', icon: TrendingDown, tone: 'late', tile: 'slate', hint: 'Az satıyor, marjı düşük. Menüde kalmalı mı?' },
} as const;

export function Engineering({ categories, onOpen }: { categories: Map<string, string>; onOpen: (id: string) => void }) {
  const [days, setDays] = useState('30');
  const q = useQuery({
    queryKey: qk.menu('engineering', days),
    queryFn: () => api.get<{ data: Item[] }>('/menu/engineering', { days }),
  });
  if (q.isPending) return <PageSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const rows = [...q.data.data].sort((a, b) => b.margin * b.qtySold - a.margin * a.qtySold);
  if (!rows.length) return <EmptyState icon={Star} title="Henüz ürün yok" />;
  return (
    <div className="space-y-4">
      <SegmentedControl label="Dönem" value={days} onValueChange={setDays} options={['30', '90'].map((d) => ({ value: d, label: `${d} gün` }))} />
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Object.entries(CLASSES).map(([key, c]) => (
          <li key={key}>
            <Tile tone={c.tile} className="h-full p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-base font-bold"><c.icon aria-hidden className="size-4.5" />{c.label}</span>
                <span className="num text-3xl font-bold">{rows.filter((r) => r.class === key).length}</span>
              </div>
              <p className="mt-2 text-13 text-muted">{c.hint}</p>
            </Tile>
          </li>
        ))}
      </ul>
      <Card>
        <Table
          caption="Ürün kârlılığı"
          rows={rows}
          rowKey={(r) => r.productId}
          onRowClick={(r) => onOpen(r.productId)}
          columns={[
            { header: 'Ürün', primary: true, cell: (r) => r.name },
            { header: 'Kategori', cell: (r) => categories.get(r.categoryId) ?? '' },
            { header: 'Fiyat', align: 'right', cell: (r) => formatMoney(r.price) },
            { header: 'Gıda maliyeti', align: 'right', cell: (r) => (r.foodCost ? formatMoney(r.foodCost) : 'Reçete yok') },
            { header: 'Birim kâr', align: 'right', cell: (r) => formatMoney(r.margin) },
            { header: 'Satış (adet)', align: 'right', cell: (r) => formatNumber(r.qtySold) },
            { header: 'Sınıf', cell: (r) => <Chip tone={CLASSES[r.class].tone} icon={CLASSES[r.class].icon}>{CLASSES[r.class].label}</Chip> },
          ]}
        />
      </Card>
      <p className="text-13 text-muted">Popülerlik eşiği ortalama satışın %70'i, kârlılık eşiği satışla ağırlıklı ortalama birim kârdır.</p>
    </div>
  );
}

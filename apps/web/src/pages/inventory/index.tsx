import type { Ingredient, PurchaseOrder, Supplier } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Package, TriangleAlert, Truck } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { FeatureGate } from '../../app/gates';
import { useSession } from '../../app/session';
import { PageStats } from '../../app/shell/PageHead';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryKeys';
import { ErrorState, HeadStat, PageSkeleton, Tabs } from '../../ui';
import { money } from '../reports/format';
import { Ingredients } from './Ingredients';
import { Movements } from './Movements';
import { PurchaseOrders } from './PurchaseOrders';
import { Suppliers } from './Suppliers';

const TABS = [
  { value: 'malzemeler', label: 'Malzemeler' },
  { value: 'satin-alma', label: 'Satın alma' },
  { value: 'tedarikciler', label: 'Tedarikçiler' },
  { value: 'hareketler', label: 'Hareketler' },
];

function Inventory() {
  const { can, canWrite } = useSession();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.value === params.get('sekme'))?.value ?? 'malzemeler';
  const ingredients = useQuery({
    queryKey: qk.inventory('ingredients', 'all'),
    queryFn: () => api.get<{ data: Ingredient[] }>('/inventory/ingredients', { includeInactive: true }),
  });
  const suppliers = useQuery({
    queryKey: qk.inventory('suppliers'),
    queryFn: () => api.get<{ data: Supplier[] }>('/inventory/suppliers'),
  });
  const orders = useQuery({ queryKey: qk.purchaseOrders(), queryFn: () => api.get<{ data: PurchaseOrder[] }>('/purchase-orders') });
  if (ingredients.isPending || suppliers.isPending) return <PageSkeleton />;
  if (ingredients.isError) return <ErrorState error={ingredients.error} onRetry={() => void ingredients.refetch()} />;
  if (suppliers.isError) return <ErrorState error={suppliers.error} onRetry={() => void suppliers.refetch()} />;
  const all = ingredients.data.data;
  const sups = suppliers.data.data;
  const active = all.filter((x) => x.isActive);
  const onTheWay = orders.data?.data.filter((o) => o.status === 'ordered').length;
  return (
    <>
      <PageStats>
        {can('inventory.write') && <HeadStat icon={Package} value={money(active.reduce((s, x) => s + Math.max(x.value ?? 0, 0), 0))} label="Raftaki stok" />}
        <HeadStat icon={TriangleAlert} value={active.filter((x) => x.onHand < x.parLevel).length} label="Par altında" />
        <HeadStat icon={Truck} value={onTheWay ?? '—'} label="Yoldaki sipariş" />
      </PageStats>
      {!canWrite('inventory.count') && <p className="mb-3 text-muted">Hesap salt okunur; stok değiştirilemez.</p>}
      <Tabs label="Stok bölümleri" value={tab} onValueChange={(v) => setParams({ sekme: v }, { replace: true })} tabs={TABS}>
        {tab === 'malzemeler' && <Ingredients ingredients={all} suppliers={sups} />}
        {tab === 'satin-alma' && <PurchaseOrders ingredients={all} suppliers={sups} />}
        {tab === 'tedarikciler' && <Suppliers suppliers={sups} />}
        {tab === 'hareketler' && <Movements ingredients={all} />}
      </Tabs>
    </>
  );
}

export default function InventoryPage() {
  return (
    <FeatureGate feature="inventory">
      <Inventory />
    </FeatureGate>
  );
}

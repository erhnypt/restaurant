import type { Ingredient, Supplier } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { FeatureGate } from '../../app/gates';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryKeys';
import { ErrorState, PageSkeleton, Tabs } from '../../ui';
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
  const { canWrite } = useSession();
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
  if (ingredients.isPending || suppliers.isPending) return <PageSkeleton />;
  if (ingredients.isError) return <ErrorState error={ingredients.error} onRetry={() => void ingredients.refetch()} />;
  if (suppliers.isError) return <ErrorState error={suppliers.error} onRetry={() => void suppliers.refetch()} />;
  const all = ingredients.data.data;
  const sups = suppliers.data.data;
  return (
    <>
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

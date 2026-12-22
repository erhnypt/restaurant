import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { FeatureGate } from '../../app/gates';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryKeys';
import { ErrorState, PageSkeleton, Tabs } from '../../ui';
import { People } from './People';
import { Schedule } from './Schedule';
import type { StaffMember } from './types';

function Staff() {
  const { can } = useSession();
  const [params, setParams] = useSearchParams();
  const manager = can('staff.read');
  const staff = useQuery({
    queryKey: qk.staff('list'),
    queryFn: () => api.get<{ data: StaffMember[] }>('/staff'),
    enabled: manager,
  });
  if (!manager) return <Schedule />;
  if (staff.isPending) return <PageSkeleton />;
  if (staff.isError) return <ErrorState error={staff.error} onRetry={() => void staff.refetch()} />;
  const tab = params.get('sekme') === 'personel' ? 'personel' : 'cizelge';
  return (
    <Tabs
      label="Personel bölümleri"
      value={tab}
      onValueChange={(v) => setParams({ sekme: v }, { replace: true })}
      tabs={[{ value: 'cizelge', label: 'Vardiya çizelgesi' }, { value: 'personel', label: 'Personel' }]}
    >
      {tab === 'cizelge' ? <Schedule staff={staff.data.data} /> : <People staff={staff.data.data} />}
    </Tabs>
  );
}

export default function StaffPage() {
  return (
    <FeatureGate feature="staff">
      <Staff />
    </FeatureGate>
  );
}

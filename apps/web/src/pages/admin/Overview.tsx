import type { PlatformStats, PlatformTenant } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Banknote, Building2, CircleCheck, CircleDashed, Clock, Receipt } from 'lucide-react';
import { Link } from 'react-router';
import { api } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { Card, CardTitle, EmptyState, ErrorState, HeadStat, PageSkeleton, StatTile } from '../../ui';
import { StatusChip } from './common';

export function OverviewPage() {
  const stats = useQuery({ queryKey: qk.platform('stats'), queryFn: () => api.get<PlatformStats>('/platform/stats') });
  const recent = useQuery({
    queryKey: qk.platform('tenants', 'recent'),
    queryFn: () => api.get<{ data: PlatformTenant[] }>('/platform/tenants', { limit: 8 }),
  });
  if (stats.isPending) return <PageSkeleton />;
  if (stats.isError) return <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />;
  const s = stats.data;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-[46px]">
        <HeadStat label="Aylık yinelenen gelir · KDV hariç" icon={Banknote} value={formatMoney(s.mrr)} />
        <HeadStat label="Açık fatura · KDV dahil" icon={Receipt} value={formatMoney(s.openInvoiceTotal)} />
        <HeadStat label="İşletme" icon={Building2} value={s.total} badge={`${s.cancelled} iptal`} badgeTone="neutral" />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <StatTile label="Aktif" icon={CircleCheck} value={s.active} />
        <StatTile label="Deneme" icon={CircleDashed} value={s.trialing} />
        <StatTile label="Geciken" icon={Clock} value={s.pastDue} hint={`${s.readOnly} salt okunur · ${s.suspended} askıda`} />
      </div>
      <Card>
        <CardTitle to="/isletmeler" toLabel="Tüm işletmeler">İşletmeler</CardTitle>
        {recent.isError ? (
          <ErrorState error={recent.error} onRetry={() => void recent.refetch()} />
        ) : recent.data?.data.length === 0 ? (
          <EmptyState title="Henüz işletme yok" description="Kayıt olan işletmeler burada listelenir." />
        ) : (
          <ul className="divide-y divide-line">
            {recent.data?.data.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-x-3 py-1">
                <Link to={`/isletmeler/${t.id}`} className="inline-flex min-h-11 items-center font-bold underline-offset-4 hover:underline">{t.name}</Link>
                <span className="text-13 text-muted">{t.planName} · {formatDate(t.paidThrough)}</span>
                <span className="ml-auto"><StatusChip status={t.status} /></span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

import type { CustomersReport } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api } from '../../lib/api';
import { formatDate, formatMoney, formatNumber } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { Card, CardTitle, EmptyState, ErrorState, Skeleton, Table } from '../../ui';

export function Customers({ from, to }: { from: string; to: string }) {
  const q = useQuery({
    queryKey: qk.reports('customers', from, to),
    queryFn: () => api.get<CustomersReport>('/reports/customers', { from, to }),
  });
  if (q.isPending) return <Skeleton className="h-48 w-full" />;
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => void q.refetch()} /></Card>;
  const { data, linkedTotal, unlinkedTotal } = q.data;
  return (
    <Card>
      <CardTitle>Müşteriye göre satış</CardTitle>
      <p className="mb-2 text-13 text-muted">Müşteriye bağlı satış {formatMoney(linkedTotal)} · bağlı olmayan {formatMoney(unlinkedTotal)}</p>
      {data.length ? (
        <Table
          caption="Müşteriye göre satış"
          rows={data}
          rowKey={(r) => r.guestId}
          columns={[
            { header: 'Müşteri', primary: true, cell: (r) => <Link className="font-semibold underline underline-offset-4" to={`/misafirler?misafir=${r.guestId}`}>{r.name}</Link> },
            { header: 'Ziyaret', align: 'right', cell: (r) => formatNumber(r.visits) },
            { header: 'Harcama', align: 'right', cell: (r) => formatMoney(r.total) },
            { header: 'Son ziyaret', cell: (r) => formatDate(`${r.lastDate}T12:00:00Z`) },
            { header: 'En çok aldığı', cell: (r) => r.topProducts.map((p) => `${p.qty}× ${p.name}`).join(', ') },
            { header: 'Puan', align: 'right', cell: (r) => formatNumber(r.points) },
          ]}
        />
      ) : (
        <EmptyState title="Bu aralıkta müşteriye bağlı satış yok." />
      )}
    </Card>
  );
}

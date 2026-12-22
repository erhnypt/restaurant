import type { Invoice } from '@sofra/shared';
import { Receipt } from 'lucide-react';
import { formatDate, formatMoney } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { Card, CardTitle, EmptyState, ErrorState, PageSkeleton, Table } from '../../ui';
import { usePaged } from '../../lib/usePaged';
import { MoreButton } from '../../ui';
import { InvoiceStatus } from '../../ui';
import { BillingPanel } from './BillingPanel';

export function SubscriptionSettings() {
  const list = usePaged<Invoice>(qk.subscription('invoices'), '/subscription/invoices');
  return (
    <div className="space-y-4">
      <BillingPanel />
      <Card>
        <CardTitle>Faturalar</CardTitle>
        {list.isPending ? (
          <PageSkeleton />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.rows.length ? (
          <Table
            caption="Faturalar"
            rows={list.rows}
            rowKey={(i) => i.id}
            columns={[
              { header: 'Fatura', primary: true, cell: (i) => <span className="num font-semibold">{i.number}</span> },
              { header: 'Durum', cell: (i) => <InvoiceStatus status={i.status} /> },
              { header: 'Dönem', cell: (i) => `${formatDate(i.periodStart)} – ${formatDate(i.periodEnd)}` },
              { header: 'Toplam', align: 'right', cell: (i) => formatMoney(i.total) },
            ]}
          />
        ) : (
          <EmptyState icon={Receipt} title="Henüz fatura yok" />
        )}
        <MoreButton q={list} />
        <p className="mt-3 text-13 text-muted">Bu kayıtlar yasal fatura değildir; e-Arşiv faturanız ayrıca iletilir.</p>
      </Card>
    </div>
  );
}

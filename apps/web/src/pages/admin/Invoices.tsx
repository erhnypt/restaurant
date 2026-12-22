import type { PlatformInvoice } from '@sofra/shared';
import { Receipt } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { formatDate, formatMoney } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { Card, EmptyState, ErrorState, PageSkeleton, SegmentedControl, Table } from '../../ui';
import { usePaged } from '../../lib/usePaged';
import { MoreButton } from '../../ui';
import { InvoiceActions } from './InvoiceActions';
import { InvoiceStatus } from '../../ui';

export function InvoicesPage() {
  const [status, setStatus] = useState('open');
  const list = usePaged<PlatformInvoice>(qk.platform('invoices', status), '/platform/invoices', { status: status === 'all' ? undefined : status });
  return (
    <Card>
      <SegmentedControl
        label="Fatura durumu"
        value={status}
        onValueChange={setStatus}
        options={[{ value: 'open', label: 'Açık' }, { value: 'paid', label: 'Ödenen' }, { value: 'void', label: 'İptal' }, { value: 'all', label: 'Tümü' }]}
        className="mb-3"
      />
      {list.isPending ? (
        <PageSkeleton />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : !list.rows.length ? (
        <EmptyState icon={Receipt} title="Fatura yok" />
      ) : (
        <Table
          caption="Faturalar"
          rows={list.rows}
          rowKey={(i) => i.id}
          columns={[
            { header: 'Fatura', primary: true, cell: (i) => <span className="num font-semibold">{i.number}</span> },
            { header: 'İşletme', cell: (i) => <Link className="underline" to={`/isletmeler/${i.tenantId}`}>{i.tenantName}</Link> },
            { header: 'Durum', cell: (i) => <InvoiceStatus status={i.status} /> },
            { header: 'Vade', cell: (i) => formatDate(i.dueAt) },
            { header: 'Toplam', align: 'right', cell: (i) => formatMoney(i.total) },
            { header: 'İşlem', align: 'right', cell: (i) => <InvoiceActions invoice={i} /> },
          ]}
        />
      )}
      <MoreButton q={list} />
    </Card>
  );
}

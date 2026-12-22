import type { Activity } from '@sofra/shared';
import { ScrollText } from 'lucide-react';
import { actionLabel } from '../../lib/actions';
import { formatDateTime } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { Card, EmptyState, ErrorState, PageSkeleton, Table } from '../../ui';
import { usePaged } from '../../lib/usePaged';
import { MoreButton } from '../../ui';

type Entry = Activity & { tenantId: string | null; tenantName: string | null };

export function AuditPage() {
  const list = usePaged<Entry>(qk.platform('audit'), '/platform/audit');
  if (list.isPending) return <PageSkeleton />;
  if (list.isError) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
  return (
    <Card>
      {list.rows.length ? (
        <Table
          caption="Denetim kayıtları"
          rows={list.rows}
          rowKey={(e) => e.id}
          columns={[
            { header: 'Eylem', primary: true, cell: (e) => actionLabel(e.action) },
            { header: 'İşletme', cell: (e) => e.tenantName ?? 'Platform' },
            { header: 'Yapan', cell: (e) => e.actorName ?? (e.actorType === 'system' ? 'Sistem' : '—') },
            { header: 'Zaman', align: 'right', cell: (e) => formatDateTime(e.createdAt) },
          ]}
        />
      ) : (
        <EmptyState icon={ScrollText} title="Kayıt yok" />
      )}
      <MoreButton q={list} />
    </Card>
  );
}

import { SUBSCRIPTION_STATUSES, type PlatformTenant } from '@sofra/shared';
import { Building2, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { formatDate } from '../../lib/format';
import type { HostInfo } from '../../lib/host';
import { SUBSCRIPTION_LABELS } from '../../lib/labels';
import { qk } from '../../lib/queryKeys';
import { Button, Card, Drawer, EmptyState, ErrorState, Input, PageSkeleton, Select, Table } from '../../ui';
import { usePaged } from '../../lib/usePaged';
import { MoreButton } from '../../ui';
import { StatusChip } from './common';
import { NewTenant } from './NewTenant';

export function TenantsPage({ host }: { host: HostInfo }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = params.get('durum') ?? '';
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(id);
  }, [text]);
  const list = usePaged<PlatformTenant>(qk.platform('tenants', q, status), '/platform/tenants', { q, status });

  return (
    <Card>
      <div className="mb-3 flex flex-wrap gap-2">
        <Input aria-label="İşletme ara" placeholder="Ad veya adres ara" className="sm:max-w-xs" value={text} onChange={(e) => setText(e.target.value)} />
        <Select
          aria-label="Durum"
          className="w-full sm:w-48"
          value={status}
          onChange={(e) => setParams(e.target.value ? { durum: e.target.value } : {})}
          placeholder="Tüm durumlar"
          options={SUBSCRIPTION_STATUSES.map((s) => ({ value: s, label: SUBSCRIPTION_LABELS[s] }))}
        />
        <Button variant="primary" className="sm:ml-auto" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Yeni işletme</Button>
      </div>
      {list.isPending ? (
        <PageSkeleton />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : !list.rows.length ? (
        <EmptyState icon={Building2} title="İşletme bulunamadı" />
      ) : (
        <Table
          caption="İşletmeler"
          rows={list.rows}
          rowKey={(t) => t.id}
          onRowClick={(t) => void navigate(`/isletmeler/${t.id}`)}
          columns={[
            { header: 'İşletme', primary: true, cell: (t) => t.name },
            { header: 'Adres', cell: (t) => `${t.slug}.${host.baseDomain}` },
            { header: 'Plan', cell: (t) => t.planName },
            { header: 'Durum', cell: (t) => <StatusChip status={t.status} /> },
            { header: 'Geçerlilik', align: 'right', cell: (t) => formatDate(t.paidThrough) },
          ]}
        />
      )}
      <MoreButton q={list} />
      <Drawer open={creating} onOpenChange={setCreating} title="Yeni işletme">
        <NewTenant host={host} />
      </Drawer>
    </Card>
  );
}

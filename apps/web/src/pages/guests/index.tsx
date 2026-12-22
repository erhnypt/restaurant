import type { Guest } from '@sofra/shared';
import { ContactRound, Plus, Search, Star, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useSession } from '../../app/session';
import { formatDate, formatMoney } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { usePaged } from '../../lib/usePaged';
import { Button, Card, Chip, EmptyState, ErrorState, Input, MoreButton, PageSkeleton, Table } from '../../ui';
import { GuestDrawer } from './GuestDrawer';
import { GuestForm } from './GuestForm';

export default function GuestsPage() {
  const { canWrite } = useSession();
  const write = canWrite('guests.write');
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Guest | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(id);
  }, [text]);
  const list = usePaged<Guest>(qk.guests('list', q), '/guests', { q });
  const selected = params.get('misafir');
  const creating = params.get('yeni') === '1' && write;
  const open = (id: string | null) => setParams(id ? { misafir: id } : {}, { replace: true });
  const add = () => setParams({ yeni: '1' });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-48 flex-1">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input type="search" aria-label="Misafir ara" placeholder="Ad veya telefon…" className="pl-9" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        {write && <Button variant="primary" icon={<Plus className="size-4" />} onClick={add}>Misafir ekle</Button>}
      </div>
      {list.isPending ? <PageSkeleton /> : list.isError ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : (
        <Card>
          {!list.rows.length ? (
            <EmptyState
              icon={ContactRound}
              title={q ? 'Aramaya uyan misafir yok' : 'Misafir defteri boş'}
              description={q ? undefined : 'Misafirleri ekleyin; ziyaret, harcama ve alerji bilgileri burada birikir.'}
              action={write && !q ? <Button onClick={add}>İlk misafiri ekle</Button> : undefined}
            />
          ) : (
            <Table
              caption="Misafirler"
              rows={list.rows}
              rowKey={(g) => g.id}
              onRowClick={(g) => open(g.id)}
              columns={[
                { header: 'Misafir', primary: true, cell: (g) => g.name },
                { header: 'Telefon', cell: (g) => g.phone ?? '—' },
                {
                  header: 'Etiket',
                  cell: (g) => (
                    <span className="inline-flex flex-wrap justify-end gap-1">
                      {g.isVip && <Chip tone="primary" icon={Star}>VIP</Chip>}
                      {!g.isVip && g.visits >= 5 && <Chip>Müdavim</Chip>}
                      {g.visits === 0 && <Chip>Yeni</Chip>}
                      {g.allergies.length > 0 && <Chip tone="late" icon={TriangleAlert}>Alerji</Chip>}
                    </span>
                  ),
                },
                { header: 'Ziyaret', align: 'right', cell: (g) => g.visits },
                { header: 'Harcama', align: 'right', cell: (g) => formatMoney(g.totalSpent) },
                { header: 'Son ziyaret', align: 'right', cell: (g) => (g.lastVisitAt ? formatDate(g.lastVisitAt) : '—') },
              ]}
            />
          )}
          <MoreButton q={list} />
        </Card>
      )}
      {selected && !editing && <GuestDrawer id={selected} onClose={() => open(null)} onEdit={setEditing} />}
      {(creating || editing) && (
        <GuestForm guest={editing ?? undefined} onClose={() => { setEditing(null); if (creating) open(null); }} onSaved={open} />
      )}
    </div>
  );
}

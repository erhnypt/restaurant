import type { Guest } from '@sofra/shared';
import { ContactRound, Plus, TriangleAlert } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { formatDate, formatMoney } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { usePaged } from '../../lib/usePaged';
import {
  Avatar, Button, Chip, EmptyState, ErrorState, FilterChips, MoreButton, PageSkeleton, SearchInput, Table, type AvatarColor,
} from '../../ui';

const SEGMENTS = [
  { value: 'all', label: 'Tümü' }, { value: 'vip', label: 'VIP' }, { value: 'regular', label: 'Müdavim' },
  { value: 'new', label: 'Yeni' }, { value: 'allergy', label: 'Alerji' },
];
const COLORS: AvatarColor[] = ['amber', 'plum', 'blue', 'green', 'teal', 'rose'];
const colorOf = (name: string) => COLORS[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % COLORS.length]!;

/** Aranabilir misafir tablosu: Misafirler sayfası ve Rezervasyon sayfasındaki kart. */
export function GuestList({ limit, onOpen, onAdd, footer }: {
  /** Verilirse yalnızca ilk `limit` kayıt ("daha fazla" düğmesi yok). */
  limit?: number; onOpen: (id: string) => void; onAdd?: () => void; footer?: ReactNode;
}) {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [segment, setSegment] = useState('all');
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(id);
  }, [text]);
  const list = usePaged<Guest>(qk.guests('list', q, segment, limit ?? 0), '/guests', {
    q, segment: segment === 'all' ? undefined : segment, limit,
  });
  const filtered = !!q || segment !== 'all';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchInput className="min-w-56 flex-1 sm:max-w-80" aria-label="Misafir ara" placeholder="Ad, telefon veya e-posta" value={text} onChange={(e) => setText(e.target.value)} />
        <FilterChips label="Misafir süzgeci" value={segment} onValueChange={setSegment} options={SEGMENTS} />
        {onAdd && <Button variant="primary" className="ml-auto" icon={<Plus className="size-4" />} onClick={onAdd}>Misafir ekle</Button>}
      </div>
      {list.isPending ? <PageSkeleton /> : list.isError ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : !list.rows.length ? (
        <EmptyState
          icon={ContactRound}
          title={filtered ? 'Aramaya uyan misafir yok' : 'Misafir defteri boş'}
          description={filtered ? undefined : 'Misafirleri ekleyin; ziyaret, harcama ve alerji bilgileri burada birikir.'}
          action={onAdd && !filtered ? <Button onClick={onAdd}>İlk misafiri ekle</Button> : undefined}
        />
      ) : (
        <>
          <Table
            caption="Misafirler"
            rows={list.rows}
            rowKey={(g) => g.id}
            onRowClick={(g) => onOpen(g.id)}
            columns={[
              {
                header: 'Misafir', primary: true,
                cell: (g) => (
                  <span className="flex items-center gap-3">
                    <Avatar name={g.name} color={colorOf(g.name)} />
                    <span>
                      <span className="block text-base font-semibold">{g.name}</span>
                      <span className="mt-0.5 flex flex-wrap gap-1 empty:hidden">
                        {g.isVip && <Chip tone="new" className="h-5 text-xs">VIP</Chip>}
                        {!g.isVip && g.visits >= 5 && <Chip className="h-5 text-xs">Müdavim</Chip>}
                        {g.visits === 0 && <Chip className="h-5 text-xs">Yeni</Chip>}
                      </span>
                    </span>
                  </span>
                ),
              },
              { header: 'Telefon', className: 'hidden', cell: (g) => g.phone ?? '—' },
              { header: 'Ziyaret', cell: (g) => <span className="num font-bold">{g.visits}</span> },
              { header: 'Harcama', cell: (g) => <span className="num font-bold">{formatMoney(g.totalSpent).replace(/,00$/, '')}</span> },
              { header: 'Son ziyaret', cell: (g) => <span className="text-muted">{g.lastVisitAt ? formatDate(g.lastVisitAt).replace(/ \d{4}$/, '') : '—'}</span> },
              {
                header: 'Alerji',
                cell: (g) => (g.allergies.length
                  ? <span className="inline-flex items-center gap-1.5 text-13 font-semibold text-danger"><TriangleAlert aria-hidden className="size-3.5 shrink-0" />{g.allergies.join(', ')}</span>
                  : <span className="text-13 text-muted">Yok</span>),
              },
            ]}
          />
          {limit === undefined && <MoreButton q={list} />}
          {footer}
        </>
      )}
    </div>
  );
}

import type { CheckSummary, FloorResponse, FloorTable, Section } from '@sofra/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, SquareStack } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useSession } from '../../app/session';
import { CHANNEL_META } from '../../features/order-entry/labels';
import { api } from '../../lib/api';
import { formatMoney, formatTime } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { Button, Card, CardTitle, Drawer, EmptyState, ErrorState, PageSkeleton, SegmentedControl } from '../../ui';
import { CheckView } from './CheckView';
import { SectionDialog, TableDialog } from './EditDialogs';
import { FloorPlan, TableList, type Position } from './FloorPlan';
import { TableDrawer } from './TableDrawer';
import { Waitlist } from './Waitlist';

export default function FloorPage() {
  const { can, canWrite, settings } = useSession();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [sectionId, setSectionId] = useState('');
  const [editing, setEditing] = useState(false);
  const [editTable, setEditTable] = useState<FloorTable | 'new' | null>(null);
  const [editSection, setEditSection] = useState<Section | 'new' | null>(null);
  const floor = useQuery({ queryKey: qk.floor(), queryFn: () => api.get<FloorResponse>('/floor') });

  /** İyimser yerleşim: hata olursa eski konuma döner. */
  const move = useMutation({
    mutationFn: (v: { id: string; w: number; h: number } & Position) => api.put<FloorResponse>('/floor/layout', { tables: [v] }),
    onMutate: async (v) => {
      await client.cancelQueries({ queryKey: qk.floor() });
      const before = client.getQueryData<FloorResponse>(qk.floor());
      client.setQueryData<FloorResponse>(qk.floor(), (d) => d && { ...d, tables: d.tables.map((t) => (t.id === v.id ? { ...t, x: v.x, y: v.y } : t)) });
      return { before };
    },
    onError: (_e, _v, ctx) => client.setQueryData(qk.floor(), ctx?.before),
    onSettled: () => client.invalidateQueries({ queryKey: qk.floor() }),
  });

  const open = (key: 'masa' | 'adisyon', id: string | null) => setParams(id ? { [key]: id } : {}, { replace: true });

  if (floor.isPending) return <PageSkeleton />;
  if (floor.isError) return <ErrorState error={floor.error} onRetry={() => void floor.refetch()} />;
  const { sections, tables } = floor.data;
  const section = sections.find((s) => s.id === sectionId) ?? sections[0];
  const shown = tables.filter((t) => t.sectionId === section?.id);
  const selected = tables.find((t) => t.id === params.get('masa'));
  const checkId = params.get('adisyon');
  const canEdit = canWrite('floor.edit');
  const openTable = (id: string) => (editing ? setEditTable(tables.find((t) => t.id === id)!) : open('masa', id));

  if (!sections.length) {
    return (
      <>
        <EmptyState
          icon={SquareStack}
          title="Salonunuzu kurun"
          description={canEdit ? 'Önce bir bölüm (salon, teras…), sonra masaları ekleyin.' : 'Henüz masa eklenmemiş. Yöneticinizden salonu kurmasını isteyin.'}
          action={canEdit ? <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => { setEditing(true); setEditSection('new'); }}>Bölüm ekle</Button> : undefined}
        />
        {editSection && <SectionDialog section={editSection} onClose={() => setEditSection(null)} onSaved={setSectionId} />}
      </>
    );
  }

  const count = (s: FloorTable['status']) => tables.filter((t) => t.status === s).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl label="Bölüm" value={section!.id} onValueChange={setSectionId} options={sections.map((s) => ({ value: s.id, label: <span className="whitespace-nowrap">{s.name}</span> }))} />
        <div className="flex flex-wrap gap-2">
          {editing && (
            <>
              <Button icon={<Plus className="size-4" />} onClick={() => setEditTable('new')}>Masa ekle</Button>
              <Button icon={<Plus className="size-4" />} onClick={() => setEditSection('new')}>Bölüm ekle</Button>
              <Button onClick={() => setEditSection(section!)}>Bölümü düzenle</Button>
            </>
          )}
          {canEdit && (
            <Button variant={editing ? 'primary' : 'secondary'} aria-pressed={editing} icon={<Pencil className="size-4" />} onClick={() => setEditing(!editing)}>
              {editing ? 'Düzenlemeyi bitir' : 'Düzenle'}
            </Button>
          )}
        </div>
      </div>
      <p className="text-13 text-muted" data-testid="floor-summary">
        {tables.filter((t) => t.check).length}/{tables.length} masa dolu · {count('bill')} hesap bekliyor · {count('cleaning')} temizlenecek
        {editing && ' · Masayı sürükleyin ya da dokunup konumunu girin.'}
      </p>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          {!shown.length ? (
            <div className="rounded-card border border-dashed border-line-strong">
              <EmptyState
                icon={SquareStack}
                title="Bu bölümde masa yok"
                description={canEdit ? 'Masa ekleyerek yerleşimi oluşturun.' : 'Yöneticinizden masa eklemesini isteyin.'}
                action={canEdit ? <Button variant="primary" onClick={() => { setEditing(true); setEditTable('new'); }}>Masa ekle</Button> : undefined}
              />
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <FloorPlan tables={shown} turnMin={settings.tableTurnMin} editing={editing} onOpen={openTable}
                  onMove={(id, p) => { const t = shown.find((x) => x.id === id)!; move.mutate({ id, w: t.w, h: t.h, ...p }); }} />
              </div>
              <div className="md:hidden"><TableList tables={shown} turnMin={settings.tableTurnMin} onOpen={openTable} /></div>
            </>
          )}
        </div>
        <div className="space-y-4">
          <Waitlist tables={tables} onSeated={(id) => open('masa', id)} />
          <OtherChecks onOpen={(id) => open('adisyon', id)} />
        </div>
      </div>

      {selected && <TableDrawer key={selected.id} table={selected} onClose={() => open('masa', null)} onMoved={(id) => open('masa', id)} />}
      {checkId && can('floor.read') && (
        <Drawer wide open onOpenChange={(o) => !o && open('adisyon', null)} title="Adisyon">
          <CheckView checkId={checkId} />
        </Drawer>
      )}
      {editTable && <TableDialog table={editTable} sections={sections} sectionId={section!.id} tables={tables} onClose={() => setEditTable(null)} />}
      {editSection && <SectionDialog section={editSection} onClose={() => setEditSection(null)} onSaved={setSectionId} />}
    </div>
  );
}

/** Masasız açık adisyonlar (paket, kurye). */
function OtherChecks({ onOpen }: { onOpen: (id: string) => void }) {
  const list = useQuery({
    queryKey: qk.checks('open'),
    queryFn: () => api.get<{ data: CheckSummary[] }>('/checks', { status: 'open', limit: 200 }),
  });
  const rows = list.data?.data.filter((c) => c.channel !== 'dine_in') ?? [];
  if (!rows.length) return null;
  return (
    <Card aria-label="Paket ve kurye">
      <CardTitle>Paket ve kurye</CardTitle>
      <ul className="divide-y divide-line">
        {rows.map((c) => {
          const Icon = CHANNEL_META[c.channel].icon;
          return (
            <li key={c.id}>
              <button type="button" onClick={() => onOpen(c.id)} className="flex min-h-12 w-full items-center gap-2 py-1 text-left hover:bg-surface-2">
                <Icon aria-hidden className="size-4 shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">#{c.number} · {c.customerName ?? CHANNEL_META[c.channel].label}</span>
                  <span className="text-13 text-muted">{CHANNEL_META[c.channel].label} · {formatTime(c.openedAt)}</span>
                </span>
                <span className="num font-semibold">{formatMoney(c.total)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

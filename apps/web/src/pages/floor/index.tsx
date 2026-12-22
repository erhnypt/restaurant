import { DndContext, DragOverlay, PointerSensor, pointerWithin, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import type { Check, FloorResponse, FloorTable, Section, WaitlistEntry } from '@sofra/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlarmClock, Armchair, Hourglass, Pencil, Plus, SquareStack, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { PageStats } from '../../app/shell/PageHead';
import { useSession } from '../../app/session';
import { TABLE_META } from '../../features/order-entry/labels';
import { useSeat } from '../../features/order-entry/useSeat';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { qk } from '../../lib/queryKeys';
import {
  Button, Card, CardTitle, Drawer, EmptyState, ErrorState, HeadStat, PageSkeleton, SegmentedControl, TILE_CLASS,
} from '../../ui';
import { useNow } from '../kitchen/Ticket';
import { CheckView } from './CheckView';
import { SectionDialog, TableDialog } from './EditDialogs';
import { FloorPlan, TableList, type Position } from './FloorPlan';
import { Arriving, OtherChecks, Servers } from './Panels';
import { TableDrawer } from './TableDrawer';
import { waitedMin, Waitlist, waitlistQuery } from './Waitlist';
export default function FloorPage() {
  const { can, canWrite, settings } = useSession();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [sectionId, setSectionId] = useState('');
  const [editing, setEditing] = useState(false);
  const [editTable, setEditTable] = useState<FloorTable | 'new' | null>(null);
  const [editSection, setEditSection] = useState<Section | 'new' | null>(null);
  const [server, setServer] = useState<string | null>(null);
  const [dragged, setDragged] = useState<WaitlistEntry | null>(null);
  const waiting = useQuery(waitlistQuery);
  const now = useNow();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const seatWaiting = useSeat(
    (v: { entryId: string; tableId: string; force?: boolean }, idempotencyKey) =>
      api.post<Check>(`/waitlist/${v.entryId}/seat`, { tableId: v.tableId, force: v.force }, { idempotencyKey }),
    (c) => { if (c.tableId) setParams({ masa: c.tableId }, { replace: true }); },
  );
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
        <Card>
          <EmptyState
            icon={SquareStack}
            title="Salonunuzu kurun"
            description={canEdit ? 'Önce bir bölüm (salon, teras…), sonra masaları ekleyin.' : 'Henüz masa eklenmemiş. Yöneticinizden salonu kurmasını isteyin.'}
            action={canEdit ? <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => { setEditing(true); setEditSection('new'); }}>Bölüm ekle</Button> : undefined}
          />
        </Card>
        {editSection && <SectionDialog section={editSection} onClose={() => setEditSection(null)} onSaved={setSectionId} />}
      </>
    );
  }

  const seats = tables.reduce((s, t) => s + t.seats, 0);
  const guests = tables.reduce((s, t) => s + (t.check?.partySize ?? 0), 0);
  const free = tables.filter((t) => t.status === 'free');
  const queue = waiting.data?.data ?? [];
  const longest = queue.length ? Math.max(...queue.map((w) => waitedMin(w, now))) : 0;
  const sectionSeats = shown.reduce((s, t) => s + t.seats, 0);
  const sectionGuests = shown.reduce((s, t) => s + (t.check?.partySize ?? 0), 0);
  const seatedTable = (id: string) => open('masa', id);
  const drop = ({ active, over, delta }: DragEndEvent) => {
    setDragged(null);
    const data = active.data.current as { type: 'table'; unit: number } | { type: 'wait'; entry: WaitlistEntry };
    if (data.type === 'wait') {
      const tableId = over?.data.current?.tableId as string | undefined;
      if (tableId) seatWaiting.seat({ entryId: data.entry.id, tableId });
      return;
    }
    const t = shown.find((x) => x.id === active.id);
    if (!t) return;
    const at: Position = {
      x: Math.max(0, Math.min(200, t.x + Math.round(delta.x / data.unit))),
      y: Math.max(0, Math.min(200, t.y + Math.round(delta.y / data.unit))),
    };
    if (at.x !== t.x || at.y !== t.y) move.mutate({ id: t.id, w: t.w, h: t.h, ...at });
  };

  return (
    <div className="space-y-4">
      <PageStats>
        <HeadStat icon={UsersRound} value={`%${seats ? Math.round((guests / seats) * 100) : 0}`} label="Koltuk doluluğu" badge={`${guests} misafir`} badgeTone="neutral" />
        <HeadStat icon={Armchair} value={free.length} label={`Boş masa · ${free.reduce((s, t) => s + t.seats, 0)} koltuk`} />
        <HeadStat icon={Hourglass} value={queue.length} label="Bekleyen grup" badge={queue.length ? `en uzun ${longest} dk` : undefined} badgeTone="new" />
      </PageStats>

      <DndContext sensors={sensors} collisionDetection={pointerWithin}
        onDragStart={({ active }) => setDragged((active.data.current as { entry?: WaitlistEntry }).entry ?? null)}
        onDragCancel={() => setDragged(null)} onDragEnd={drop}>
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,897fr)_minmax(0,389fr)]">
          <div className="min-w-0 space-y-4">
            <Card aria-label="Salon planı">
              <CardTitle
                meta={
                  <span data-testid="floor-summary" className="max-lg:hidden">
                    {shown.length} masa · {sectionGuests}/{sectionSeats} koltuk dolu · {shown.filter((t) => t.status === 'free').length} boş{editing && ' · sürükleyin ya da dokunun'}
                  </span>
                }
                action={
                  <>
                    <SegmentedControl label="Bölüm" value={section!.id} onValueChange={setSectionId} options={sections.map((s) => ({ value: s.id, label: s.name }))} />
                    {canEdit && (
                      <Button variant={editing ? 'primary' : 'secondary'} aria-pressed={editing} icon={<Pencil className="size-4" />} onClick={() => setEditing(!editing)}>
                        {editing ? 'Düzenlemeyi bitir' : 'Düzenle'}
                      </Button>
                    )}
                  </>
                }
              >
                {section!.name}
              </CardTitle>
              {editing && (
                <div className="mb-3 flex flex-wrap gap-2">
                  <Button icon={<Plus className="size-4" />} onClick={() => setEditTable('new')}>Masa ekle</Button>
                  <Button icon={<Plus className="size-4" />} onClick={() => setEditSection('new')}>Bölüm ekle</Button>
                  <Button onClick={() => setEditSection(section!)}>Bölümü düzenle</Button>
                </div>
              )}
              {!shown.length ? (
                <div className="rounded-inner border border-dashed border-line-strong">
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
                    <FloorPlan tables={shown} turnMin={settings.tableTurnMin} editing={editing} seating={!editing && canWrite('floor.operate')}
                      dimmed={(t) => !!server && t.assignedStaffId !== server} onOpen={openTable} />
                  </div>
                  <div className="md:hidden"><TableList tables={shown} turnMin={settings.tableTurnMin} onOpen={openTable} /></div>
                </>
              )}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-13 text-muted">
                <ul aria-label="Masa durumları" className="flex flex-wrap gap-x-4 gap-y-1">
                  {(['free', 'seated', 'dining', 'bill', 'reserved', 'cleaning'] as const).map((s) => (
                    <li key={s} className="flex items-center gap-2">
                      <span aria-hidden className={cn('size-3.5 rounded-[5px]', TILE_CLASS[TABLE_META[s].tile])} />{TABLE_META[s].label}
                    </li>
                  ))}
                </ul>
                <p className="flex items-center gap-1.5"><AlarmClock aria-hidden className="size-4" />{settings.tableTurnMin} dk devir süresini aşan</p>
              </div>
            </Card>
            <Servers tables={tables} selected={server} onSelect={setServer} />
          </div>
          <div className="min-w-0 space-y-4">
            <Waitlist tables={tables} onSeated={seatedTable} />
            {can('reservations.read') && <Arriving onSeated={seatedTable} />}
            <OtherChecks onOpen={(id) => open('adisyon', id)} />
          </div>
        </div>
        <DragOverlay dropAnimation={null}>
          {dragged && <div className="rounded-inner border border-accent-text bg-surface px-4 py-3 font-semibold shadow-pop">{dragged.guestName} · {dragged.partySize} kişi</div>}
        </DragOverlay>
      </DndContext>
      {seatWaiting.dialog}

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

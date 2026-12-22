import { useDraggable } from '@dnd-kit/core';
import type { Check, FloorTable, WaitlistEntry } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, UserRoundPlus, UtensilsCrossed, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useSession } from '../../app/session';
import { useSeat } from '../../features/order-entry/useSeat';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Card, CardTitle, CircleButton, Dialog, ErrorState, Field, Input, NumberStepper, ProgressBar, Select, Skeleton } from '../../ui';
import { useNow } from '../kitchen/Ticket';

export const waitlistQuery = { queryKey: qk.waitlist(), queryFn: () => api.get<{ data: WaitlistEntry[] }>('/waitlist') };
export const waitedMin = (w: WaitlistEntry, now: number) => Math.max(0, Math.floor((now - Date.parse(w.createdAt)) / 60_000));

export function Waitlist({ tables, onSeated }: { tables: FloorTable[]; onSeated: (tableId: string) => void }) {
  const { canWrite } = useSession();
  const write = canWrite('floor.operate');
  const [adding, setAdding] = useState(false);
  const [seating, setSeating] = useState<WaitlistEntry | null>(null);
  const list = useQuery(waitlistQuery);
  const [params] = useSearchParams();
  const focus = params.get('bekleme') === '1';
  const card = useRef<HTMLElement>(null);
  // Dock'taki "Bekleme listesi" bağlantısı bu karta götürür.
  useEffect(() => {
    if (focus) card.current?.focus();
  }, [focus]);
  const rows = list.data?.data ?? [];
  return (
    <Card ref={card} tabIndex={-1} aria-label="Bekleme listesi" className="scroll-mt-20">
      <CardTitle
        meta={rows.length ? `${rows.length} grup · ${rows.reduce((s, w) => s + w.partySize, 0)} kişi` : undefined}
        action={write && <Button variant="primary" icon={<UserRoundPlus className="size-4" />} onClick={() => setAdding(true)}>Ekle</Button>}
      >
        Bekleme listesi
      </CardTitle>
      {list.isPending ? <Skeleton className="h-16" /> : list.isError ? <ErrorState error={list.error} /> : !rows.length ? (
        <p className="text-muted">Bekleyen yok. Boş masa kalmadığında misafiri buraya ekleyin.</p>
      ) : (
        <>
          {write && <p className="mb-2.5 flex items-center gap-2 text-13 text-muted max-md:hidden"><ArrowLeft aria-hidden className="size-4" />Grubu boş bir masaya sürükleyin</p>}
          <ul className="space-y-2">
            {rows.map((w) => <Party key={w.id} w={w} write={write} onSeat={() => setSeating(w)} />)}
          </ul>
        </>
      )}
      {adding && <AddDialog onClose={() => setAdding(false)} />}
      {seating && <SeatDialog entry={seating} tables={tables} onClose={() => setSeating(null)} onSeated={onSeated} />}
    </Card>
  );
}

function Party({ w, write, onSeat }: { w: WaitlistEntry; write: boolean; onSeat: () => void }) {
  const now = useNow();
  const waited = waitedMin(w, now);
  const leave = useApiMutation({
    mutationFn: () => api.patch(`/waitlist/${w.id}`, { status: 'left' }),
    invalidate: [qk.waitlist()],
    successMessage: 'Listeden çıkarıldı.',
  });
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: `wait:${w.id}`, disabled: !write, data: { type: 'wait', entry: w } });
  const over = w.quotedMin != null && waited >= w.quotedMin;
  return (
    <li ref={setNodeRef} {...listeners} className={cn('flex gap-3 rounded-inner border border-line bg-surface-2 p-2.5', write && 'md:cursor-grab', isDragging && 'opacity-40')}>
      <span className="grid size-[52px] shrink-0 place-content-center justify-items-center rounded-inner border border-line bg-surface-2">
        <span className="num text-xl font-bold">{w.partySize}</span>
        <span className="text-xs text-muted">kişi</span>
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="truncate text-base font-semibold">{w.guestName}</p>
        <p className={cn('num text-13', over ? 'font-semibold text-status-late' : 'text-muted')}>
          {waited} dk{w.quotedMin != null && ` / ${w.quotedMin} dk`}{over && ' · süre aşıldı'}{w.note && ` · ${w.note}`}
        </p>
        {w.quotedMin != null && <ProgressBar value={waited} max={w.quotedMin || 1} tone={over ? 'peach' : 'butter'} label={`${w.guestName} bekleme süresi`} />}
        {write && (
          <div className="flex items-center justify-between gap-2" onPointerDown={(e) => e.stopPropagation()}>
            <Button icon={<UtensilsCrossed className="size-4" />} onClick={onSeat}>Masa seç</Button>
            <CircleButton label={`${w.guestName} listeden çıkar`} disabled={leave.isPending} onClick={() => leave.mutate()}><X aria-hidden className="size-4" /></CircleButton>
          </div>
        )}
      </div>
    </li>
  );
}
function AddDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [partySize, setPartySize] = useState(2);
  const [quoted, setQuoted] = useState(15);
  const add = useApiMutation({
    idempotent: true,
    mutationFn: (body: unknown, { idempotencyKey }) => api.post('/waitlist', body, { idempotencyKey }),
    invalidate: [qk.waitlist()],
    successMessage: 'Listeye eklendi.',
    onSuccess: onClose,
  });
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="Bekleme listesine ekle"
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button variant="primary" disabled={!name.trim()} loading={add.isPending} onClick={() => add.mutate({ guestName: name.trim(), partySize, quotedMin: quoted })}>Listeye ekle</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Misafir adı"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus /></Field>
        <div className="flex items-center justify-between gap-3"><span className="font-semibold">Kişi</span><NumberStepper label="Kişi sayısı" value={partySize} min={1} max={100} onChange={setPartySize} /></div>
        <div className="flex items-center justify-between gap-3"><span className="font-semibold">Tahmini süre (dk)</span><NumberStepper label="Tahmini süre" value={quoted} min={0} max={600} step={5} onChange={setQuoted} /></div>
      </div>
    </Dialog>
  );
}

function SeatDialog({ entry, tables, onClose, onSeated }: { entry: WaitlistEntry; tables: FloorTable[]; onClose: () => void; onSeated: (tableId: string) => void }) {
  const [tableId, setTableId] = useState('');
  const seat = useSeat(
    (v: { tableId: string; force?: boolean }, idempotencyKey) => api.post<Check>(`/waitlist/${entry.id}/seat`, v, { idempotencyKey }),
    (c) => { onClose(); if (c.tableId) onSeated(c.tableId); },
  );
  const free = tables.filter((t) => !t.check);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={`${entry.guestName} · ${entry.partySize} kişi`}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button variant="primary" disabled={!tableId} loading={seat.loading} onClick={() => seat.seat({ tableId })}>Masaya oturt</Button>
        </>
      }
    >
      <Field label="Masa">
        <Select placeholder={free.length ? 'Masa seçin' : 'Boş masa yok'} value={tableId} onChange={(e) => setTableId(e.target.value)}
          options={free.map((t) => ({ value: t.id, label: `${t.label} · ${t.seats} kişilik${t.needsCleaning ? ' · temizlenecek' : ''}` }))} />
      </Field>
      {seat.dialog}
    </Dialog>
  );
}

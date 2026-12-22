import type { Check, FloorTable, WaitlistEntry } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '../../app/session';
import { useSeat } from '../../features/order-entry/useSeat';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Card, CardTitle, Dialog, ErrorState, Field, Input, NumberStepper, Select, Skeleton, Timer } from '../../ui';

export function Waitlist({ tables, onSeated }: { tables: FloorTable[]; onSeated: (tableId: string) => void }) {
  const { canWrite } = useSession();
  const write = canWrite('floor.operate');
  const [adding, setAdding] = useState(false);
  const [seating, setSeating] = useState<WaitlistEntry | null>(null);
  const list = useQuery({ queryKey: qk.waitlist(), queryFn: () => api.get<{ data: WaitlistEntry[] }>('/waitlist') });
  const leave = useApiMutation({
    mutationFn: (id: string) => api.patch(`/waitlist/${id}`, { status: 'left' }),
    invalidate: [qk.waitlist()],
    successMessage: 'Listeden çıkarıldı.',
  });
  return (
    <Card aria-label="Bekleme listesi">
      <CardTitle action={write && <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Ekle</Button>}>Bekleme listesi</CardTitle>
      {list.isPending ? <Skeleton className="h-16" /> : list.isError ? <ErrorState error={list.error} /> : !list.data.data.length ? (
        <p className="text-muted">Bekleyen yok. Boş masa kalmadığında misafiri buraya ekleyin.</p>
      ) : (
        <ul className="divide-y divide-line">
          {list.data.data.map((w) => (
            <li key={w.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-32 flex-1">
                <span className="block font-semibold">{w.guestName} · {w.partySize} kişi</span>
                <span className="flex items-center gap-2 text-13 text-muted">
                  <Timer since={w.createdAt} targetMin={w.quotedMin ?? undefined} />
                  {w.quotedMin != null && <span>söylenen {w.quotedMin} dk</span>}
                </span>
              </span>
              {write && (
                <>
                  <Button variant="ghost" onClick={() => leave.mutate(w.id)}>Ayrıldı</Button>
                  <Button onClick={() => setSeating(w)}>Oturt</Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding && <AddDialog onClose={() => setAdding(false)} />}
      {seating && <SeatDialog entry={seating} tables={tables} onClose={() => setSeating(null)} onSeated={onSeated} />}
    </Card>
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

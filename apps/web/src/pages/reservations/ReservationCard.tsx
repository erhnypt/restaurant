import { type Check, type FloorResponse, type Reservation } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '../../app/session';
import { RESERVATION_META, StatusChip } from '../../features/order-entry/labels';
import { useSeat } from '../../features/order-entry/useSeat';
import { api } from '../../lib/api';
import { formatTime } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Chip, Dialog, Field, Select } from '../../ui';

export const seatable = (r: Reservation) => r.status === 'pending' || r.status === 'confirmed';

/** "Oturt": masa atanmışsa doğrudan, değilse masa sorar. */
export function SeatButton({ r, onSeated, variant }: { r: Reservation; onSeated: (tableId: string) => void; variant?: 'primary' | 'secondary' }) {
  const [picking, setPicking] = useState(false);
  const seat = useSeat(
    (v: { tableId?: string; force?: boolean }, idempotencyKey) => api.post<Check>(`/reservations/${r.id}/seat`, v, { idempotencyKey }),
    (c) => { setPicking(false); if (c.tableId) onSeated(c.tableId); },
  );
  return (
    <>
      <Button variant={variant} loading={seat.loading} onClick={() => (r.tableId ? seat.seat({}) : setPicking(true))}>Oturt</Button>
      {picking && <PickTable r={r} loading={seat.loading} onClose={() => setPicking(false)} onPick={(tableId) => seat.seat({ tableId })} />}
      {seat.dialog}
    </>
  );
}

/** Saat | ad, kişi · masa · not, alerji | Oturt. Genel Bakış ve Salon kartlarında kullanılır. */
export function ArrivalRow({ r, onSeated }: { r: Reservation; onSeated: (tableId: string) => void }) {
  const { canWrite } = useSession();
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="num w-14 shrink-0 font-bold">{formatTime(r.startsAt)}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-semibold">{r.guestName}</p>
        <p className="truncate text-13 text-muted">
          {r.partySize} kişi · {r.tableLabel ? `Masa ${r.tableLabel}` : 'Masa atanmadı'}{r.note ? ` · ${r.note}` : ''}
        </p>
        {r.allergies.length > 0 && <Chip tone="late" icon={TriangleAlert} className="mt-1">{r.allergies.join(', ')}</Chip>}
      </div>
      {canWrite('reservations.write') && seatable(r) && <SeatButton r={r} onSeated={onSeated} />}
    </li>
  );
}

export function ReservationCard({ r, onEdit, onSeated }: {
  r: Reservation; onEdit?: () => void; onSeated: (tableId: string) => void;
}) {
  const { canWrite } = useSession();
  const write = canWrite('reservations.write');
  const status = useApiMutation({
    mutationFn: (to: Reservation['status']) => api.post(`/reservations/${r.id}/status`, { to }),
    invalidate: [qk.reservations(), qk.floor()],
    successMessage: 'Rezervasyon güncellendi.',
  });
  return (
    <article aria-label={`${r.guestName} rezervasyonu`} className="space-y-2 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="num text-xl font-bold">{formatTime(r.startsAt)}</span>
        <div className="min-w-40 flex-1">
          <p className="text-base font-semibold">{r.guestName} · {r.partySize} kişi</p>
          <p className="text-13 text-muted">
            {r.tableLabel ? `Masa ${r.tableLabel}` : 'Masa atanmadı'} · {formatTime(r.startsAt)}–{formatTime(r.endsAt)}
            {r.phone && ` · ${r.phone}`}
          </p>
        </div>
        <StatusChip meta={RESERVATION_META[r.status]} />
      </div>
      {r.allergies.length > 0 && <Chip tone="late" icon={TriangleAlert}>Alerji: {r.allergies.join(', ')}</Chip>}
      {r.note && <p className="text-13">{r.note}</p>}
      {write && (seatable(r) || r.status === 'no_show' || r.status === 'seated') && (
        <div className="flex flex-wrap justify-end gap-2 max-sm:gap-1 max-sm:[&>button]:px-2.5">
          {seatable(r) && (
            <>
              <Button variant="ghost" onClick={() => status.mutate('cancelled')}>İptal et</Button>
              {r.status === 'confirmed' && <Button variant="ghost" onClick={() => status.mutate('no_show')}>Gelmedi</Button>}
              {onEdit && <Button onClick={onEdit}>Düzenle</Button>}
              {r.status === 'pending' && <Button onClick={() => status.mutate('confirmed')}>Onayla</Button>}
            </>
          )}
          {r.status === 'no_show' && <Button onClick={() => status.mutate('confirmed')}>Geri al</Button>}
          {r.status === 'seated' && <Button onClick={() => status.mutate('completed')}>Tamamlandı</Button>}
          {seatable(r) && <SeatButton r={r} onSeated={onSeated} variant="primary" />}
        </div>
      )}
    </article>
  );
}

function PickTable({ r, loading, onClose, onPick }: { r: Reservation; loading: boolean; onClose: () => void; onPick: (id: string) => void }) {
  const [tableId, setTableId] = useState('');
  const floor = useQuery({ queryKey: qk.floor(), queryFn: () => api.get<FloorResponse>('/floor') });
  const free = (floor.data?.tables ?? []).filter((t) => t.isActive && !t.check);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={`${r.guestName} için masa`}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button variant="primary" disabled={!tableId} loading={loading} onClick={() => onPick(tableId)}>Masaya oturt</Button>
        </>
      }
    >
      <Field label="Masa">
        <Select placeholder="Masa seçin" value={tableId} onChange={(e) => setTableId(e.target.value)}
          options={free.map((t) => ({ value: t.id, label: `${t.label} · ${t.seats} kişilik` }))} />
      </Field>
    </Dialog>
  );
}

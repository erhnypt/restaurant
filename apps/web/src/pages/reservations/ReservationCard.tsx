import type { Check, DiningTable, Reservation } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '../../app/session';
import { RESERVATION_META, StatusChip } from '../../features/order-entry/labels';
import { useSeat } from '../../features/order-entry/useSeat';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatTime } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Chip, Dialog, Field, Select } from '../../ui';

export function ReservationCard({ r, onEdit, onSeated, compact }: {
  r: Reservation; onEdit?: () => void; onSeated: (tableId: string) => void; compact?: boolean;
}) {
  const { canWrite } = useSession();
  const write = canWrite('reservations.write');
  const [picking, setPicking] = useState(false);
  const status = useApiMutation({
    mutationFn: (to: Reservation['status']) => api.post(`/reservations/${r.id}/status`, { to }),
    invalidate: [qk.reservations(), qk.floor()],
    successMessage: 'Rezervasyon güncellendi.',
  });
  const seat = useSeat(
    (v: { tableId?: string; force?: boolean }, idempotencyKey) => api.post<Check>(`/reservations/${r.id}/seat`, v, { idempotencyKey }),
    (c) => { setPicking(false); if (c.tableId) onSeated(c.tableId); },
  );
  const seatable = r.status === 'pending' || r.status === 'confirmed';
  return (
    <article aria-label={`${r.guestName} rezervasyonu`} className={compact ? 'flex flex-wrap items-center gap-2 py-2' : 'space-y-2 py-3'}>
      <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', compact && 'min-w-0 flex-1')}>
        <span className="num font-display text-xl font-bold">{formatTime(r.startsAt)}</span>
        <div className="min-w-40 flex-1">
          <p className="font-semibold">{r.guestName} · {r.partySize} kişi</p>
          <p className="text-13 text-muted">
            {r.tableLabel ? `Masa ${r.tableLabel}` : 'Masa atanmadı'} · {formatTime(r.startsAt)}–{formatTime(r.endsAt)}
            {!compact && r.phone && ` · ${r.phone}`}
          </p>
        </div>
        <StatusChip meta={RESERVATION_META[r.status]} />
      </div>
      {r.allergies.length > 0 && <Chip tone="late" icon={TriangleAlert}>Alerji: {r.allergies.join(', ')}</Chip>}
      {r.note && !compact && <p className="text-13">{r.note}</p>}
      {write && (seatable || r.status === 'no_show' || r.status === 'seated') && (
        <div className={cn('flex flex-wrap justify-end gap-2', compact ? 'ml-auto' : 'max-sm:gap-1 max-sm:[&>button]:px-2.5')}>
          {!compact && seatable && (
            <>
              <Button variant="ghost" onClick={() => status.mutate('cancelled')}>İptal et</Button>
              {r.status === 'confirmed' && <Button variant="ghost" onClick={() => status.mutate('no_show')}>Gelmedi</Button>}
              {onEdit && <Button onClick={onEdit}>Düzenle</Button>}
              {r.status === 'pending' && <Button onClick={() => status.mutate('confirmed')}>Onayla</Button>}
            </>
          )}
          {!compact && r.status === 'no_show' && <Button onClick={() => status.mutate('confirmed')}>Geri al</Button>}
          {!compact && r.status === 'seated' && <Button onClick={() => status.mutate('completed')}>Tamamlandı</Button>}
          {seatable && (
            <Button variant="primary" loading={seat.loading} onClick={() => (r.tableId ? seat.seat({}) : setPicking(true))}>Oturt</Button>
          )}
        </div>
      )}
      {picking && <PickTable r={r} loading={seat.loading} onClose={() => setPicking(false)} onPick={(tableId) => seat.seat({ tableId })} />}
      {seat.dialog}
    </article>
  );
}

function PickTable({ r, loading, onClose, onPick }: { r: Reservation; loading: boolean; onClose: () => void; onPick: (id: string) => void }) {
  const [tableId, setTableId] = useState('');
  const tables = useQuery({ queryKey: qk.tables(), queryFn: () => api.get<{ data: DiningTable[] }>('/tables') });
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
          options={(tables.data?.data ?? []).map((t) => ({ value: t.id, label: `${t.label} · ${t.seats} kişilik` }))} />
      </Field>
    </Dialog>
  );
}

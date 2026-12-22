import type { Check, FloorTable } from '@sofra/shared';
import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useSession } from '../../app/session';
import { StatusChip, TABLE_META } from '../../features/order-entry/labels';
import { useSeat } from '../../features/order-entry/useSeat';
import { api } from '../../lib/api';
import { formatTime } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Drawer, NumberStepper } from '../../ui';
import { CheckView } from './CheckView';

export function TableDrawer({ table, onClose, onMoved }: { table: FloorTable; onClose: () => void; onMoved: (tableId: string) => void }) {
  const { canWrite, can } = useSession();
  const [partySize, setPartySize] = useState(Math.min(2, table.seats));
  /** Açılan/görüntülenen adisyon: ödeme kapatsa da ekranda kalır. */
  const [checkId, setCheckId] = useState(table.check?.id ?? null);
  if (table.check && table.check.id !== checkId) setCheckId(table.check.id);

  const open = useSeat(
    (v: { partySize: number; force?: boolean }, idempotencyKey) =>
      api.post<Check>('/checks', { channel: 'dine_in', tableId: table.id, ...v }, { idempotencyKey }),
    (c) => setCheckId(c.id),
  );
  const clean = useApiMutation({
    mutationFn: () => api.post(`/tables/${table.id}/clean`),
    invalidate: [qk.floor()],
    successMessage: 'Masa hazır.',
    onSuccess: onClose,
  });

  return (
    <Drawer wide open onOpenChange={(o) => !o && onClose()} title={`Masa ${table.label}`}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip meta={TABLE_META[table.status]} />
          <span className="text-13 text-muted">{table.seats} kişilik{table.assignedStaffName && ` · ${table.assignedStaffName}`}</span>
        </div>
        {table.reservation && (
          <p className="rounded-control border border-line p-3">
            Sıradaki rezervasyon: <strong>{table.reservation.guestName}</strong>, {formatTime(table.reservation.startsAt)}, {table.reservation.partySize} kişi.{' '}
            {can('reservations.read') && <Link className="font-semibold underline" to="/rezervasyonlar">Rezervasyonlar</Link>}
          </p>
        )}
        {table.needsCleaning && !table.check && canWrite('floor.operate') && (
          <Button variant="primary" className="w-full" icon={<Sparkles className="size-4" />} loading={clean.isPending} onClick={() => clean.mutate()}>
            Temizlendi
          </Button>
        )}
        {checkId && <CheckView checkId={checkId} onMoved={onMoved} />}
        {!table.check && canWrite('floor.operate') && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line p-3">
            <div className="flex items-center gap-2">
              <span className="font-semibold">Kişi</span>
              <NumberStepper label="Kişi sayısı" value={partySize} min={1} max={100} onChange={setPartySize} />
            </div>
            <Button variant={checkId || table.needsCleaning ? 'secondary' : 'primary'} loading={open.loading} onClick={() => open.seat({ partySize })}>
              Masaya oturt
            </Button>
          </div>
        )}
        {open.dialog}
      </div>
    </Drawer>
  );
}

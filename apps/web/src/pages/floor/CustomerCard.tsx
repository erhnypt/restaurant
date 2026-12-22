import type { Check, GuestDetail } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSession } from '../../app/session';
import { GuestPicker } from '../../features/order-entry/GuestPicker';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, NumberStepper } from '../../ui';

/** Açık adisyonda müşteri seçimi ve puan kullanımı. */
export function CustomerCard({ check }: { check: Check }) {
  const { can, canWrite } = useSession();
  const invalidate = [qk.checks(), qk.orders(), qk.floor(), qk.guests()];
  const [points, setPoints] = useState(check.pointsRedeemed);
  const guest = useQuery({
    queryKey: qk.guests('detail', check.guestId),
    queryFn: () => api.get<GuestDetail>(`/guests/${check.guestId}`),
    enabled: !!check.guestId && can('guests.read'),
  });
  const assign = useApiMutation({
    mutationFn: (guestId: string | null) => api.patch(`/checks/${check.id}`, { guestId }),
    invalidate,
    successMessage: 'Müşteri güncellendi.',
  });
  const redeem = useApiMutation({
    mutationFn: (value: number) => api.put(`/checks/${check.id}/points`, { points: value }),
    invalidate,
    successMessage: 'Puan güncellendi.',
  });
  if (!can('guests.read')) return null;
  const g = guest.data;
  const available = (g?.points ?? 0) + check.pointsRedeemed;

  if (!check.guestId) return canWrite('orders.create') ? <GuestPicker value={null} onChange={(v) => v && assign.mutate(v.id)} /> : null;
  if (!g) return null;
  return (
    <section aria-label="Müşteri" className="space-y-2">
      <GuestPicker value={g} onChange={() => canWrite('orders.create') && assign.mutate(null)} />
      {canWrite('checks.pay') && available > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-13 font-semibold">Kullanılacak puan</span>
          <NumberStepper label="Kullanılacak puan" value={points} min={0} max={available} onChange={setPoints} />
          <Button loading={redeem.isPending} disabled={points === check.pointsRedeemed} onClick={() => redeem.mutate(points)}>Puanı kullan</Button>
        </div>
      )}
    </section>
  );
}

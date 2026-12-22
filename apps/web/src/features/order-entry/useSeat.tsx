import type { Check } from '@sofra/shared';
import { useState } from 'react';
import { toast } from 'sonner';
import { ApiError } from '../../lib/api';
import { formatTime } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { errorMessage } from '../../lib/queryClient';
import { useApiMutation } from '../../lib/useApiMutation';
import { ConfirmDialog } from '../../ui';

/**
 * Oturtma / taşıma eylemi: yakın rezervasyon uyarısında onay ister ve `force: true` ile yineler
 * (yük değiştiği için yeni Idempotency-Key üretilir).
 */
export function useSeat<V extends { force?: boolean }>(
  run: (vars: V, idempotencyKey: string) => Promise<Check>,
  onSeated: (check: Check) => void,
) {
  const [pending, setPending] = useState<{ vars: V; startsAt: string } | null>(null);
  const mutation = useApiMutation<V, Check>({
    idempotent: true,
    silent: true,
    mutationFn: (vars, { idempotencyKey }) => run(vars, idempotencyKey),
    invalidate: [qk.floor(), qk.checks(), qk.reservations(), qk.waitlist()],
    // mutate() düzeyinde değil: liste yenilenip satır ekrandan kalksa da yönlendirme çalışmalı.
    onSuccess: onSeated,
  });
  const seat = (vars: V) =>
    mutation.mutate(vars, {
      onError: (err) => {
        if (err instanceof ApiError && err.code === 'TABLE_RESERVED_SOON') {
          setPending({ vars, startsAt: (err.details as { startsAt: string }).startsAt });
        } else toast.error(errorMessage(err));
      },
    });
  const dialog = (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={(o) => !o && setPending(null)}
      title="Masa rezerve"
      description={pending ? `Bu masanın saat ${formatTime(pending.startsAt)} rezervasyonu var. Yine de devam edilsin mi?` : ''}
      confirmLabel="Yine de oturt"
      onConfirm={() => {
        const vars = pending!.vars;
        setPending(null);
        seat({ ...vars, force: true });
      }}
    />
  );
  return { seat, dialog, loading: mutation.isPending };
}

import type { Guest, GuestDetail } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Star, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '../../app/session';
import { CHANNEL_META, RESERVATION_META, StatusChip } from '../../features/order-entry/labels';
import { api } from '../../lib/api';
import { formatDate, formatDateTime, formatMoney } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Chip, ConfirmDialog, Drawer, ErrorState, PageSkeleton, StatTile } from '../../ui';

export function GuestDrawer({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: (g: Guest) => void }) {
  const { canWrite } = useSession();
  const [erasing, setErasing] = useState(false);
  const guest = useQuery({ queryKey: qk.guests('detail', id), queryFn: () => api.get<GuestDetail>(`/guests/${id}`) });
  const erase = useApiMutation({
    mutationFn: () => api.post(`/guests/${id}/anonymize`),
    invalidate: [qk.guests(), qk.reservations()],
    successMessage: 'Kişisel veriler silindi.',
    onSuccess: () => setErasing(false),
  });
  const g = guest.data;
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title={g?.name ?? 'Misafir'}>
      {guest.isPending ? <PageSkeleton /> : guest.isError ? <ErrorState error={guest.error} onRetry={() => void guest.refetch()} /> : g && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {g.isVip && <Chip tone="primary" icon={Star}>VIP</Chip>}
            {g.tags.map((t) => <Chip key={t}>{t}</Chip>)}
            {g.allergies.length > 0 && <Chip tone="late" icon={TriangleAlert}>Alerji: {g.allergies.join(', ')}</Chip>}
            {g.anonymizedAt && <Chip>Anonimleştirildi</Chip>}
          </div>
          {(g.phone || g.email) && <p className="text-muted">{[g.phone, g.email].filter(Boolean).join(' · ')}</p>}
          {g.notes && <p>{g.notes}</p>}
          <div className="grid grid-cols-2 gap-2">
            <StatTile label="Ziyaret" value={g.visits} hint={g.lastVisitAt ? `Son: ${formatDate(g.lastVisitAt)}` : 'Henüz gelmedi'} />
            <StatTile label="Harcama" value={formatMoney(g.totalSpent)} />
          </div>
          <section>
            <h3 className="mb-1 font-bold">Rezervasyonlar</h3>
            {!g.reservations.length ? <p className="text-muted">Kayıt yok.</p> : (
              <ul className="divide-y divide-line">
                {g.reservations.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>{formatDateTime(r.startsAt)} · {r.partySize} kişi</span>
                    <StatusChip meta={RESERVATION_META[r.status]} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h3 className="mb-1 font-bold">Adisyonlar</h3>
            {!g.checks.length ? <p className="text-muted">Kayıt yok.</p> : (
              <ul className="divide-y divide-line">
                {g.checks.map((c) => (
                  <li key={c.id} className="flex justify-between gap-2 py-2">
                    <span>#{c.number} · {formatDate(`${c.businessDate}T12:00:00Z`)} · {CHANNEL_META[c.channel].label}</span>
                    <span className="num font-semibold">{formatMoney(c.total)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {!g.anonymizedAt && (
            <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-3">
              {canWrite('guests.erase') ? <Button variant="dangerOutline" onClick={() => setErasing(true)}>Verilerini sil (KVKK)</Button> : <span />}
              {canWrite('guests.write') && <Button onClick={() => onEdit(g)}>Düzenle</Button>}
            </div>
          )}
        </div>
      )}
      <ConfirmDialog open={erasing} onOpenChange={setErasing} title="Kişisel veriler silinsin mi?" danger confirmLabel="Kalıcı olarak sil" loading={erase.isPending}
        description="Ad, telefon, e-posta, not ve alerji bilgileri geri getirilemez. Tutarlar raporlarda kalır." onConfirm={() => erase.mutate()} />
    </Drawer>
  );
}

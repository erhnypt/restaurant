import { addDays, type Reservation, type ReservationStats } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { AtSign, DoorOpen, Link2, Phone, Sparkles, type LucideIcon } from 'lucide-react';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryKeys';
import { BarTrack, Card, CardTitle, ProgressBar, Skeleton } from '../../ui';
import { SOURCE_LABELS } from './ReservationForm';

export const statsQuery = (from: string, to: string) => ({
  queryKey: qk.reservations('stats', from, to),
  queryFn: () => api.get<ReservationStats>('/reservations/stats', { from, to }),
});

const ICONS: Record<Reservation['source'], LucideIcon> = { phone: Phone, walk_in: DoorOpen, web: Link2, instagram: AtSign, other: Sparkles };

/** Önümüzdeki iki hafta: güne göre kişi ve kaynak dağılımı. */
export function Outlook({ today, onPick }: { today: string; onPick: (day: string) => void }) {
  const stats = useQuery(statsQuery(today, addDays(today, 13)));
  const days = stats.data?.days ?? [];
  const max = Math.max(1, ...days.map((d) => d.covers));
  const total = days.reduce((s, d) => s + d.covers, 0);
  const sources = [...(stats.data?.sources ?? [])].sort((a, b) => b.count - a.count);
  const bookings = sources.reduce((s, x) => s + x.count, 0);
  return (
    <Card aria-label="Önümüzdeki iki hafta" className="flex flex-col">
      <CardTitle meta={`${total} kişi`}>Önümüzdeki iki hafta</CardTitle>
      {stats.isPending ? <Skeleton className="h-64" /> : (
        <>
          <div className="flex min-h-60 flex-1 gap-1">
            {days.map((d) => (
              <button key={d.date} type="button" onClick={() => onPick(d.date)} aria-label={`${Number(d.date.slice(8))}. gün, ${d.covers} kişi`} title={`${d.covers} kişi`} className="flex min-w-0 flex-1 flex-col gap-1.5">
                <BarTrack value={d.covers} max={max} highlight={d.date === today} className="h-auto min-h-48 flex-1" />
                <span className="num text-center text-xs text-muted">{Number(d.date.slice(8))}</span>
              </button>
            ))}
          </div>
          {sources.length > 0 && (
            <>
              <h3 className="mt-4 mb-2 text-13 font-bold text-muted">Nereden geldiler</h3>
              <ul className="space-y-2.5">
                {sources.slice(0, 3).map((s, i) => {
                  const Icon = ICONS[s.source];
                  return (
                    <li key={s.source} className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-surface-2"><Icon aria-hidden className="size-4" /></span>
                      <div className="min-w-0 flex-1">
                        <div className="mb-1.5 flex justify-between gap-2 text-13">
                          <span className="font-bold">{SOURCE_LABELS[s.source]}</span>
                          <span className="num text-muted">{s.count} · %{Math.round((s.count / bookings) * 100)}</span>
                        </div>
                        <ProgressBar value={s.count} max={sources[0]!.count} tone={i ? 'butter' : 'peach'} label={SOURCE_LABELS[s.source]} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </>
      )}
    </Card>
  );
}

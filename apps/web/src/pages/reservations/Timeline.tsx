import { zonedParts, type DiningTable, type Reservation } from '@sofra/shared';
import { RESERVATION_META } from '../../features/order-entry/labels';
import { cn } from '../../lib/cn';
import { formatTime } from '../../lib/format';

const HOUR_PX = 88;

/** Masa × saat çizelgesi (geniş ekran). İptal ve gelmeyenler gösterilmez. */
export function Timeline({ tables, rows, timeZone, dayStartHour, onOpen }: {
  tables: DiningTable[]; rows: Reservation[]; timeZone: string; dayStartHour: number; onOpen: (r: Reservation) => void;
}) {
  /** İş günü içindeki saat (gece yarısından sonrası 24+). */
  const hourOf = (iso: string) => {
    const p = zonedParts(new Date(iso), timeZone);
    return (p.hour < dayStartHour ? p.hour + 24 : p.hour) + p.minute / 60;
  };
  const live = rows.filter((r) => r.status !== 'cancelled' && r.status !== 'no_show');
  const from = Math.floor(Math.min(12, ...live.map((r) => hourOf(r.startsAt))));
  const to = Math.ceil(Math.max(23, ...live.map((r) => hourOf(r.startsAt) + (Date.parse(r.endsAt) - Date.parse(r.startsAt)) / 3_600_000)));
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const lines: { id: string | null; label: string }[] = [
    ...(live.some((r) => !r.tableId) ? [{ id: null, label: 'Atanmamış' }] : []),
    ...tables.map((t) => ({ id: t.id, label: t.label })),
  ];
  return (
    <div className="overflow-auto rounded-card border border-line bg-surface" role="group" aria-label="Zaman çizelgesi">
      <div style={{ width: 96 + hours.length * HOUR_PX }}>
        <div className="flex border-b border-line text-13 text-muted">
          <span className="sticky left-0 z-10 w-24 shrink-0 bg-surface px-3 py-2 font-semibold">Masa</span>
          {hours.map((h) => <span key={h} className="num shrink-0 border-l border-line px-1 py-2" style={{ width: HOUR_PX }}>{String(h % 24).padStart(2, '0')}:00</span>)}
        </div>
        {lines.map((line) => (
          <div key={line.id ?? 'none'} className="flex border-b border-line last:border-0">
            <span className="sticky left-0 z-10 flex w-24 shrink-0 items-center bg-surface px-3 font-semibold">{line.label}</span>
            <div className="relative h-12" style={{ width: hours.length * HOUR_PX }}>
              {hours.map((h, i) => <span key={h} aria-hidden className="absolute inset-y-0 border-l border-line" style={{ left: i * HOUR_PX }} />)}
              {live.filter((r) => r.tableId === line.id).map((r) => {
                const meta = RESERVATION_META[r.status];
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onOpen(r)}
                    aria-label={`${r.guestName}, ${formatTime(r.startsAt)}, ${meta.label}`}
                    title={meta.label}
                    className={cn('absolute inset-y-1 flex items-center gap-1 overflow-hidden rounded-control border bg-primary-soft px-2 text-left text-xs font-semibold',
                      r.status === 'pending' ? 'border-dashed border-line-strong' : 'border-accent-text')}
                    style={{
                      left: (hourOf(r.startsAt) - from) * HOUR_PX,
                      width: Math.max(48, ((Date.parse(r.endsAt) - Date.parse(r.startsAt)) / 3_600_000) * HOUR_PX - 2),
                    }}
                  >
                    <meta.icon aria-hidden className="size-3.5 shrink-0" />
                    <span className="truncate">{formatTime(r.startsAt)} {r.guestName} ({r.partySize})</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

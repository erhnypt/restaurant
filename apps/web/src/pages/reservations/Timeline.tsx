import { zonedParts, type DiningTable, type Reservation, type Section } from '@sofra/shared';
import { NotebookPen, Plus, TriangleAlert, Users } from 'lucide-react';
import { useEffect, useRef, type MouseEvent } from 'react';
import { RESERVATION_META } from '../../features/order-entry/labels';
import { cn } from '../../lib/cn';
import { formatTime } from '../../lib/format';
import { TILE_CLASS } from '../../ui';

const LABEL_W = 120;
const HOUR_MIN = 80;
const LANE = 48;
const pad = (n: number) => String(n).padStart(2, '0');

/** Masa × saat çizelgesi. İptaller gizli; gelmeyenler çizgili ve üstü çizili. */
export function Timeline({ sections, tables, rows, timeZone, dayStartHour, today, onOpen, onSlot }: {
  sections: Section[]; tables: DiningTable[]; rows: Reservation[]; timeZone: string; dayStartHour: number; today: boolean;
  onOpen: (r: Reservation) => void; onSlot?: (slot: { tableId?: string; time: string }) => void;
}) {
  /** İş günü içindeki saat (gece yarısından sonrası 24+). */
  const hourOf = (iso: string) => {
    const p = zonedParts(new Date(iso), timeZone);
    return (p.hour < dayStartHour ? p.hour + 24 : p.hour) + p.minute / 60;
  };
  const length = (r: Reservation) => (Date.parse(r.endsAt) - Date.parse(r.startsAt)) / 3_600_000;
  const shown = rows.filter((r) => r.status !== 'cancelled');
  const nowHour = hourOf(new Date().toISOString());
  const from = Math.floor(Math.min(12, ...shown.map((r) => hourOf(r.startsAt))));
  const to = Math.ceil(Math.max(23, ...shown.map((r) => hourOf(r.startsAt) + length(r))));
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const pct = (h: number) => `${((h - from) / hours.length) * 100}%`;
  const nowShown = today && nowHour >= from && nowHour <= to;

  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (el && nowShown) el.scrollLeft = ((nowHour - from) / hours.length) * (el.scrollWidth - LABEL_W) - (el.clientWidth - LABEL_W) / 2;
    // Yalnızca açılışta ve gün değişince kaydırılır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nowShown]);

  const sorted = [...sections].sort((a, b) => a.sort - b.sort);
  const groups = sorted.length
    ? sorted.map((s) => ({ key: s.id, name: s.name, tables: tables.filter((t) => t.sectionId === s.id) }))
    : [{ key: 'all', name: 'Masalar', tables }];
  const unassigned = shown.filter((r) => !r.tableId);

  const click = (tableId?: string) => (e: MouseEvent<HTMLDivElement>) => {
    if (!onSlot || e.target !== e.currentTarget) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const raw = from + ((e.clientX - rect.left) / rect.width) * hours.length;
    const quarter = Math.floor(raw * 4) / 4;
    onSlot({ tableId, time: `${pad(Math.floor(quarter) % 24)}:${pad((quarter % 1) * 60)}` });
  };

  const line = (key: string, label: React.ReactNode, mine: Reservation[], tableId?: string) => {
    // Çakışanlar alt şeride iner (masasızlar).
    const ends: number[] = [];
    const placed = [...mine].sort((a, b) => a.startsAt.localeCompare(b.startsAt)).map((r) => {
      const start = hourOf(r.startsAt);
      let lane = ends.findIndex((e) => e <= start);
      if (lane < 0) lane = ends.length;
      ends[lane] = start + length(r);
      return { r, lane };
    });
    const height = Math.max(52, Math.max(1, ends.length) * LANE + 8);
    return (
      <div key={key} className="flex border-b border-line">
        <div className="sticky left-0 z-10 flex shrink-0 items-center gap-3 bg-surface pr-2 pl-1" style={{ width: LABEL_W, height }}>{label}</div>
        <div role="presentation" className={cn('relative flex-1', onSlot && 'cursor-copy')} style={{ height }} onClick={click(tableId)}>
          {hours.map((h) => <span key={h} aria-hidden className="pointer-events-none absolute inset-y-0 border-l border-line" style={{ left: pct(h) }} />)}
          {placed.map(({ r, lane }) => {
            const meta = RESERVATION_META[r.status];
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onOpen(r)}
                aria-label={`${r.guestName}, ${formatTime(r.startsAt)}, ${r.partySize} kişi, ${meta.label}`}
                title={`${r.guestName} · ${meta.label}`}
                className={cn('absolute flex h-11 min-w-0 flex-col justify-center overflow-hidden rounded-[9px] px-2 text-left leading-4 shadow-tile', TILE_CLASS[meta.tile], r.status === 'no_show' && 'bg-surface line-through')}
                style={{ left: pct(hourOf(r.startsAt)), width: `calc(${(length(r) / hours.length) * 100}% - 3px)`, top: (height - ends.length * LANE) / 2 + lane * LANE + 2 }}
              >
                <span className="block truncate text-13 font-bold">{r.guestName}</span>
                <span className="num flex items-center gap-1 text-xs whitespace-nowrap">
                  {r.partySize}<Users aria-hidden className="size-3" /><span className="ml-1">{formatTime(r.startsAt)}</span>
                  {r.allergies.length > 0 && <TriangleAlert aria-hidden className="size-3" />}
                  {r.note && <NotebookPen aria-hidden className="size-3" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div role="group" aria-label="Zaman çizelgesi">
      <div ref={box} className="overflow-x-auto">
        <div className="relative" style={{ minWidth: LABEL_W + hours.length * HOUR_MIN }}>
          <div className="flex h-9 text-13 text-muted">
            <span className="sticky left-0 z-10 shrink-0 bg-surface" style={{ width: LABEL_W }} />
            <div className="relative flex-1">
              {hours.map((h) => <span key={h} className="num absolute top-2 pl-0.5" style={{ left: pct(h) }}>{pad(h % 24)}:00</span>)}
              {nowShown && (
                <span className="num absolute top-1 z-[5] -translate-x-1/2 rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-on-primary" style={{ left: pct(nowHour) }}>
                  {formatTime(new Date())}
                </span>
              )}
            </div>
          </div>
          {unassigned.length > 0 && line('none',
            <span><span className="block font-semibold">Masasız</span><span className="block text-xs text-muted">{unassigned.length} atanacak</span></span>,
            unassigned)}
          {groups.filter((g) => g.tables.length).map((g) => (
            <div key={g.key}>
              <p className="sticky left-0 w-fit px-1 pt-3 pb-1.5 text-13 font-bold tracking-wide text-muted uppercase">{g.name}</p>
              <div className="border-t border-line">
                {g.tables.map((t) => line(t.id,
                  <><span className="w-7 shrink-0 font-bold">{t.label}</span><span className="text-xs text-muted">{t.seats} kişilik</span></>,
                  shown.filter((r) => r.tableId === t.id), t.id))}
              </div>
            </div>
          ))}
          {nowShown && (
            <div aria-hidden className="pointer-events-none absolute top-7 right-0 bottom-0" style={{ left: LABEL_W }}>
              <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-primary" style={{ left: pct(nowHour) }} />
            </div>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-13 text-muted">
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {(['pending', 'confirmed', 'seated', 'completed', 'no_show'] as const).map((s) => (
            <li key={s} className="flex items-center gap-2">
              <span aria-hidden className={cn('size-3.5 rounded-[5px]', TILE_CLASS[RESERVATION_META[s].tile])} />{RESERVATION_META[s].label}
            </li>
          ))}
        </ul>
        {onSlot && <p className="flex items-center gap-1.5"><Plus aria-hidden className="size-4" />Kaydetmek için boş saate basın</p>}
      </div>
    </div>
  );
}

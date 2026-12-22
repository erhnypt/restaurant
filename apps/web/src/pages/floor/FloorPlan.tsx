import { useDraggable, useDroppable } from '@dnd-kit/core';
import type { FloorTable, TableStatus } from '@sofra/shared';
import { AlarmClock } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { TABLE_META } from '../../features/order-entry/labels';
import { cn } from '../../lib/cn';
import { formatDuration, formatTime } from '../../lib/format';
import { TILE_CLASS } from '../../ui';
import { useNow } from '../kitchen/Ticket';

export interface Position { x: number; y: number }

/** Dolu sandalyenin rengi; boş masada sandalyeler içi boş halkadır. */
const CHAIR: Partial<Record<TableStatus, string>> = {
  seated: 'var(--butter-b)', dining: 'var(--peach-b)', bill: 'var(--mint-b)',
};

function useTableTime(table: FloorTable, turnMin: number) {
  const now = useNow(30_000);
  const min = table.check ? Math.max(0, Math.floor((now - Date.parse(table.check.openedAt)) / 60_000)) : 0;
  return { min, over: !!table.check && min >= turnMin };
}

/** Masanın içeriği: plan ve dar ekran listesi ortak kullanır. */
function TableInfo({ table, turnMin }: { table: FloorTable; turnMin: number }) {
  const meta = TABLE_META[table.status];
  const { min, over } = useTableTime(table, turnMin);
  return (
    <>
      <span className="flex max-w-full items-center gap-1">
        <meta.icon aria-hidden className="size-3 shrink-0" />
        <span className="truncate text-base font-bold">{table.label}</span>
      </span>
      <span className="sr-only">{meta.label}</span>
      <span className="num flex max-w-full items-center justify-center gap-1 text-13 font-semibold">
        {table.check ? (
          <>
            <span className="sr-only">kişi </span>{table.check.partySize}/{table.seats}
            <span aria-hidden>·</span>
            {formatDuration(min)}
            {over && <><AlarmClock aria-hidden className="size-3.5 shrink-0" /><span className="sr-only">devir süresini aştı</span></>}
          </>
        ) : table.status === 'reserved' && table.reservation ? formatTime(table.reservation.startsAt)
          : table.status === 'cleaning' ? <span className="truncate text-xs">{meta.label}</span> : `${table.seats} kişilik`}
      </span>
    </>
  );
}

const tableClass = 'flex flex-col items-center justify-center gap-0.5 p-1 text-center';

export function TableList({ tables, turnMin, onOpen }: { tables: FloorTable[]; turnMin: number; onOpen: (id: string) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {tables.map((t) => (
        <li key={t.id}>
          <button type="button" data-testid={`table-${t.label}`} data-status={t.status} onClick={() => onOpen(t.id)}
            className={cn(tableClass, 'min-h-24 w-full rounded-tile', TILE_CLASS[TABLE_META[t.status].tile])}>
            <TableInfo table={t} turnMin={turnMin} />
            {!!t.check?.readyCount && <span className="text-xs font-bold">{t.check.readyCount} hazır</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

const UNIT = 48;
const MAX_UNIT = 60;
/** Sandalyeler gövdenin dışına taşar: planın iç boşluğu. */
const PAD = 28;
const CHAIR_GAP = 12;

/** Sandalye merkezleri, masa gövdesinin sol üst köşesine göre. */
function chairs(seats: number, shape: FloorTable['shape'], w: number, h: number): [number, number][] {
  if (shape === 'round') {
    const r = Math.min(w, h) / 2 + CHAIR_GAP;
    return Array.from({ length: seats }, (_, i) => {
      const a = Math.PI + (i * 2 * Math.PI) / seats;
      return [w / 2 + r * Math.cos(a), h / 2 + r * Math.sin(a)];
    });
  }
  const sides: number[] = [0, 0, 0, 0]; // sol, sağ, üst, alt
  const order = shape === 'rect' ? [2, 3] : [0, 1, 2, 3];
  for (let i = 0; i < seats; i++) sides[order[i % order.length]!]!++;
  return sides.flatMap((count, side) => Array.from({ length: count }, (_, i): [number, number] => {
    const f = (i + 1) / (count + 1);
    if (side === 0) return [-CHAIR_GAP, h * f];
    if (side === 1) return [w + CHAIR_GAP, h * f];
    return [w * f, side === 2 ? -CHAIR_GAP : h + CHAIR_GAP];
  }));
}

function geometry(t: FloorTable, unit: number) {
  let width = Math.max(t.w * unit - 16, 84);
  let height = Math.max(t.h * unit - 16, 84);
  if (t.shape === 'round') width = height = Math.min(width, height);
  return { left: PAD + t.x * unit + (t.w * unit - width) / 2, top: PAD + t.y * unit + (t.h * unit - height) / 2, width, height };
}

export function FloorPlan({ tables, turnMin, editing, seating, dimmed, onOpen }: {
  tables: FloorTable[]; turnMin: number; editing: boolean; seating: boolean;
  /** Vurgu dışındaki masalar soluklaşır. */
  dimmed: (t: FloorTable) => boolean; onOpen: (id: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const cols = Math.max(12, ...tables.map((t) => t.x + t.w + (editing ? 2 : 0)));
  const rows = Math.max(6, ...tables.map((t) => t.y + t.h + (editing ? 3 : 0)));
  const unit = width ? Math.max(44, Math.min(MAX_UNIT, (width - PAD * 2) / cols)) : UNIT;
  return (
    <div ref={box} className="overflow-auto rounded-[20px] border border-line bg-[radial-gradient(var(--line-strong)_1.2px,transparent_1.6px)] [background-size:32px_32px]">
      <div className="relative mx-auto" style={{ width: cols * unit + PAD * 2, height: rows * unit + PAD * 2 }}>
        <span aria-hidden className="pointer-events-none absolute inset-2.5 rounded-[6px] border-[6px] border-(--chart-context) opacity-55" />
        {tables.map((t) => {
          const g = geometry(t, unit);
          const taken = t.check?.partySize ?? 0;
          return (
            <span key={t.id} aria-hidden className={cn('pointer-events-none absolute', dimmed(t) && 'opacity-30')} style={g}>
              {chairs(t.seats, t.shape, g.width, g.height).map(([x, y], i) => (
                <span key={i} className={cn('absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full', !(i < taken && CHAIR[t.status]) && 'border-2 border-line-strong')}
                  style={{ left: x, top: y, background: i < taken ? CHAIR[t.status] : undefined }} />
              ))}
            </span>
          );
        })}
        {tables.map((t) => (
          <PlanTable key={t.id} table={t} unit={unit} turnMin={turnMin} editing={editing} seating={seating} dim={dimmed(t)} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

function PlanTable({ table: t, unit, turnMin, editing, seating, dim, onOpen }: {
  table: FloorTable; unit: number; turnMin: number; editing: boolean; seating: boolean; dim: boolean; onOpen: (id: string) => void;
}) {
  const { setNodeRef: setDrag, listeners, attributes, transform, isDragging } = useDraggable({ id: t.id, disabled: !editing, data: { type: 'table', unit } });
  const { setNodeRef: setDrop, isOver } = useDroppable({ id: `drop:${t.id}`, disabled: !seating || !!t.check, data: { tableId: t.id } });
  const style: CSSProperties = {
    ...geometry(t, unit),
    transform: transform ? `translate(${transform.x}px, ${transform.y}px)` : undefined,
    zIndex: isDragging ? 10 : undefined,
  };
  return (
    <button
      ref={(el) => { setDrag(el); setDrop(el); }}
      type="button"
      data-testid={`table-${t.label}`}
      data-status={t.status}
      onClick={() => onOpen(t.id)}
      style={style}
      className={cn('absolute shadow-tile', tableClass, TILE_CLASS[TABLE_META[t.status].tile], t.shape === 'round' ? 'rounded-full' : 'rounded-[16px]',
        editing && 'cursor-move touch-none outline-2 outline-offset-2 outline-accent-text outline-dashed', isOver && 'outline-3 outline-offset-4 outline-accent-text', dim && 'opacity-30')}
      {...(editing ? { ...listeners, ...attributes } : {})}
    >
      <TableInfo table={t} turnMin={turnMin} />
      {!!t.check?.readyCount && (
        <span className="num absolute -top-1.5 -right-1.5 grid size-[22px] place-items-center rounded-full bg-mint text-xs font-bold text-on-mint shadow-tile">
          {t.check.readyCount}<span className="sr-only"> hazır</span>
        </span>
      )}
    </button>
  );
}

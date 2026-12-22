import { DndContext, PointerSensor, useDraggable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import type { FloorTable } from '@sofra/shared';
import { CircleCheck } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { TABLE_META, TONE_TEXT } from '../../features/order-entry/labels';
import { cn } from '../../lib/cn';
import { formatMoney, formatTime } from '../../lib/format';
import { Timer } from '../../ui';

export interface Position { x: number; y: number }

/** Masanın içeriği: plan ve dar ekran listesi ortak kullanır. */
function TableInfo({ table, turnMin }: { table: FloorTable; turnMin: number }) {
  const meta = TABLE_META[table.status];
  return (
    <>
      <span className="flex items-baseline gap-1">
        <span className="font-display text-base font-bold">{table.label}</span>
        <span className="num text-xs text-muted">{table.check ? `${table.check.partySize}/${table.seats}` : table.seats} kişi</span>
      </span>
      <span className={cn('flex max-w-full items-center gap-1 text-xs font-semibold', TONE_TEXT[meta.tone])}>
        <meta.icon aria-hidden className="size-3.5 shrink-0" />
        <span className="truncate">{meta.label}</span>
      </span>
      {table.check ? (
        <span className="flex flex-wrap items-center justify-center gap-x-2 text-xs">
          <Timer since={table.check.openedAt} targetMin={turnMin} />
          <span className="num text-muted">{formatMoney(table.check.total)}</span>
        </span>
      ) : table.status === 'reserved' && table.reservation ? (
        <span className="num text-xs text-muted">{formatTime(table.reservation.startsAt)}</span>
      ) : null}
      {!!table.check?.readyCount && (
        <span className="flex items-center gap-1 text-xs font-bold text-status-ready"><CircleCheck aria-hidden className="size-3.5" />{table.check.readyCount} hazır</span>
      )}
    </>
  );
}

const tableClass = 'flex flex-col items-center justify-center gap-0.5 overflow-hidden border bg-surface p-1 text-center';

export function TableList({ tables, turnMin, onOpen }: { tables: FloorTable[]; turnMin: number; onOpen: (id: string) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {tables.map((t) => (
        <li key={t.id}>
          <button type="button" data-testid={`table-${t.label}`} data-status={t.status} onClick={() => onOpen(t.id)} className={cn(tableClass, 'min-h-28 w-full rounded-card border-line')}>
            <TableInfo table={t} turnMin={turnMin} />
          </button>
        </li>
      ))}
    </ul>
  );
}

const UNIT = 48;

export function FloorPlan({ tables, turnMin, editing, onOpen, onMove }: {
  tables: FloorTable[]; turnMin: number; editing: boolean; onOpen: (id: string) => void; onMove: (id: string, p: Position) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const cols = Math.max(14, ...tables.map((t) => t.x + t.w + (editing ? 2 : 0)));
  const rows = Math.max(8, ...tables.map((t) => t.y + t.h + (editing ? 3 : 0)));
  const unit = Math.max(36, Math.min(UNIT, width / cols || UNIT));
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const end = ({ active, delta }: DragEndEvent) => {
    const t = tables.find((x) => x.id === active.id);
    if (!t) return;
    const x = Math.max(0, Math.min(200, t.x + Math.round(delta.x / unit)));
    const y = Math.max(0, Math.min(200, t.y + Math.round(delta.y / unit)));
    if (x !== t.x || y !== t.y) onMove(t.id, { x, y });
  };
  return (
    <div ref={box} className="overflow-auto rounded-card border border-line bg-surface-2 p-2">
      <DndContext sensors={sensors} onDragEnd={end}>
        <div className="relative" style={{ width: cols * unit, height: rows * unit }}>
          {tables.map((t) => (
            <PlanTable key={t.id} table={t} unit={unit} turnMin={turnMin} editing={editing} onOpen={onOpen} />
          ))}
        </div>
      </DndContext>
    </div>
  );
}

function PlanTable({ table: t, unit, turnMin, editing, onOpen }: {
  table: FloorTable; unit: number; turnMin: number; editing: boolean; onOpen: (id: string) => void;
}) {
  const { setNodeRef, listeners, attributes, transform, isDragging } = useDraggable({ id: t.id, disabled: !editing });
  const style: CSSProperties = {
    left: t.x * unit + 3,
    top: t.y * unit + 3,
    width: Math.max(t.w * unit - 6, 96),
    height: Math.max(t.h * unit - 6, 96),
    transform: transform ? `translate(${transform.x}px, ${transform.y}px)` : undefined,
    zIndex: isDragging ? 10 : undefined,
  };
  return (
    <button
      ref={setNodeRef}
      type="button"
      data-testid={`table-${t.label}`}
      data-status={t.status}
      onClick={() => onOpen(t.id)}
      style={style}
      className={cn('absolute', tableClass, t.shape === 'round' ? 'rounded-full' : 'rounded-card', t.status === 'free' ? 'border-line' : 'border-line-strong', editing && 'touch-none cursor-move border-dashed border-accent-text')}
      {...(editing ? { ...listeners, ...attributes } : {})}
    >
      <TableInfo table={t} turnMin={turnMin} />
    </button>
  );
}

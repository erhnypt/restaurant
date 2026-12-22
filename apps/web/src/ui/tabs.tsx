import type { LucideIcon } from 'lucide-react';
import { Tabs as RTabs, ToggleGroup } from 'radix-ui';
import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { scrollToActive } from '../lib/scrollToActive';

export type TabItem = { value: string; label: ReactNode; icon?: LucideIcon };

export function Tabs({ value, onValueChange, tabs, children, label }: {
  value: string; onValueChange: (v: string) => void; tabs: TabItem[]; children?: ReactNode; label: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  // Dar ekranda etkin sekme görünür alana kaydırılır.
  useEffect(() => scrollToActive(list.current, '[data-state=active]'), [value]);
  return (
    <RTabs.Root value={value} onValueChange={onValueChange}>
      <RTabs.List ref={list} aria-label={label} className="tabs-surface flex h-12 w-fit max-w-full gap-0.5 overflow-x-auto rounded-full p-px">
        {tabs.map((t) => (
          <RTabs.Trigger
            key={t.value}
            value={t.value}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 font-semibold -outline-offset-2 data-[state=active]:bg-primary data-[state=active]:text-on-primary data-[state=active]:[--focus:var(--on-primary)]"
          >
            {t.icon && <t.icon aria-hidden className="size-4" />}
            {t.label}
          </RTabs.Trigger>
        ))}
      </RTabs.List>
      {children !== undefined && (
        <RTabs.Content value={value} className="pt-4">
          {children}
        </RTabs.Content>
      )}
    </RTabs.Root>
  );
}

export function SegmentedControl({ value, onValueChange, options, label, className }: {
  value: string; onValueChange: (v: string) => void; options: TabItem[]; label: string; className?: string;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={(v) => v && onValueChange(v)}
      aria-label={label}
      className={cn('inline-flex h-11 max-w-full items-center gap-0.5 overflow-x-auto rounded-full bg-surface-2 px-1', className)}
    >
      {options.map((o) => (
        <ToggleGroup.Item
          key={o.value}
          value={o.value}
          className="hit inline-flex h-9 shrink-0 flex-1 items-center justify-center gap-1.5 rounded-full px-3.5 text-13 font-semibold whitespace-nowrap text-muted -outline-offset-2 after:!inset-x-0 data-[state=on]:bg-(--segment-on) data-[state=on]:text-text"
        >
          {o.icon && <o.icon aria-hidden className="size-4" />}
          {o.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
  /** CSS renk değeri, ör. "var(--peach-b)". */
  dot?: string;
  icon?: LucideIcon;
}

/** Süzgeç hapları (tek seçim, `radio` rolü). Dar ekranda tek satır yatay kayar. */
export function FilterChips({ label, value, onValueChange, options, className }: {
  label: string; value: string; onValueChange: (v: string) => void; options: FilterOption[]; className?: string;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={(v) => v && onValueChange(v)}
      aria-label={label}
      className={cn('flex max-w-full gap-2 overflow-x-auto p-0.5 sm:flex-wrap', className)}
    >
      {options.map((o) => (
        <ToggleGroup.Item
          key={o.value}
          value={o.value}
          className="group hit inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-surface-2 px-3.5 font-semibold whitespace-nowrap after:!inset-x-0 data-[state=on]:border-transparent data-[state=on]:bg-primary data-[state=on]:text-on-primary"
        >
          {o.dot && <span aria-hidden className="size-2 rounded-full group-data-[state=on]:hidden" style={{ background: o.dot }} />}
          {o.icon && <o.icon aria-hidden className="size-4" />}
          {o.label}
          {o.count !== undefined && (
            <span className="num -mr-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-surface-2 px-1.5 text-xs font-bold">{o.count}</span>
          )}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

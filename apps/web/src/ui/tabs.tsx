import { Tabs as RTabs, ToggleGroup } from 'radix-ui';
import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '../lib/cn';

export type TabItem = { value: string; label: ReactNode };

export function Tabs({ value, onValueChange, tabs, children, label }: {
  value: string; onValueChange: (v: string) => void; tabs: TabItem[]; children?: ReactNode; label: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  // Dar ekranda etkin sekme görünür alana kaydırılır.
  useEffect(() => {
    list.current?.querySelector('[data-state=active]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [value]);
  return (
    <RTabs.Root value={value} onValueChange={onValueChange}>
      <RTabs.List ref={list} aria-label={label} className="flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((t) => (
          <RTabs.Trigger
            key={t.value}
            value={t.value}
            className="-mb-px min-h-11 shrink-0 -outline-offset-2 border-b-2 border-transparent px-3 font-semibold text-muted data-[state=active]:border-primary data-[state=active]:text-text"
          >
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
      className={cn('inline-flex max-w-full gap-1 overflow-x-auto rounded-control border border-line bg-surface-2 p-1', className)}
    >
      {options.map((o) => (
        <ToggleGroup.Item
          key={o.value}
          value={o.value}
          className="min-h-9 shrink-0 flex-1 rounded-md px-3 text-13 font-semibold whitespace-nowrap text-muted data-[state=on]:bg-surface data-[state=on]:text-text data-[state=on]:ring-1 data-[state=on]:ring-line-strong"
        >
          {o.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

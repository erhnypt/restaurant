import { Lock } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router';
import { cn } from '../../lib/cn';
import { scrollToActive } from '../../lib/scrollToActive';

export interface TabLink {
  to: string;
  label: string;
  active: boolean;
  locked?: boolean;
}

/** Üst sekme hapı; <1024'te yapışkan, yatay kayan şerit. */
export function TabNav({ label, items, className }: { label: string; items: TabLink[]; className?: string }) {
  const list = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useEffect(() => scrollToActive(list.current, '[aria-current=page]'), [pathname, items.length]);
  return (
    <nav aria-label={label} className={cn('max-lg:sticky max-lg:top-0 max-lg:z-30 max-lg:-mx-3.5 max-lg:w-[calc(100%+28px)] max-lg:border-y max-lg:border-(--tabs-line) max-lg:bg-(--tabs-bg) max-lg:backdrop-blur-[18px]', className)}>
      <div
        ref={list}
        className="flex h-12 items-center gap-0.5 overflow-x-auto px-3.5 [scrollbar-width:none] max-lg:[mask-image:linear-gradient(to_right,transparent,black_16px,black_calc(100%-16px),transparent)] lg:tabs-surface lg:h-[50px] lg:overflow-visible lg:rounded-full lg:p-[3px]"
      >
        {items.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            aria-current={t.active ? 'page' : undefined}
            className={cn(
              'hit inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 font-semibold whitespace-nowrap -outline-offset-2 after:!inset-x-0 lg:h-[42px] lg:px-2 lg:text-[0.875rem] xl:px-[11px] xl:text-sm min-[1360px]:px-[14px] min-[1440px]:px-[17px]',
              t.active ? 'bg-primary text-on-primary [--focus:var(--on-primary)]' : 'hover:bg-surface-2',
            )}
          >
            {t.label}
            {t.locked && <Lock aria-label="planda yok" className="size-3" />}
          </Link>
        ))}
      </div>
    </nav>
  );
}

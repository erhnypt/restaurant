import { cn } from '../lib/cn';

/** Sofra imi: tabak + iki çizgi (özgün, kod ile çizilir). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('grid size-[38px] shrink-0 place-items-center rounded-[12px] bg-primary bg-linear-to-br from-peach to-peach-strong shadow-accent', className)}>
      <svg viewBox="0 0 32 32" className="size-full">
        <circle cx="16" cy="14" r="7" fill="none" strokeWidth="2.5" className="stroke-on-primary" />
        <path d="M7 25.5h18" strokeWidth="2.5" strokeLinecap="round" className="stroke-on-primary" />
      </svg>
    </span>
  );
}

export const Brand = ({ name, nameClassName }: { name?: string; nameClassName?: string }) => (
  <span className="flex min-w-0 items-center gap-2.5">
    <BrandMark />
    <span className={cn('max-w-[200px] truncate text-[1.25rem] font-semibold', nameClassName)}>{name ?? 'Sofra'}</span>
  </span>
);

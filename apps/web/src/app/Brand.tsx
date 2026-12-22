import { cn } from '../lib/cn';

/** Sofra imi: tabak + iki çizgi (özgün, kod ile çizilir). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-8 shrink-0', className)}>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <circle cx="16" cy="14" r="7" fill="none" strokeWidth="2.5" className="stroke-on-primary" />
      <path d="M7 25.5h18" strokeWidth="2.5" strokeLinecap="round" className="stroke-on-primary" />
    </svg>
  );
}

export const Brand = ({ name }: { name?: string }) => (
  <span className="flex min-w-0 items-center gap-2">
    <BrandMark />
    <span className="truncate font-display text-xl font-bold">{name ?? 'Sofra'}</span>
  </span>
);

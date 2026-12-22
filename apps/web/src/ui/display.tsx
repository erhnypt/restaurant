import { TriangleAlert, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { errorMessage } from '../lib/queryClient';
import { Button } from './Button';

export const Card = ({ className, ...rest }: ComponentProps<'section'>) => (
  <section className={cn('rounded-card border border-line bg-surface p-4', className)} {...rest} />
);
export const CardTitle = ({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) => (
  <header className={cn('mb-3 flex items-center justify-between gap-3', className)}>
    <h2 className="text-base font-bold">{children}</h2>
    {action}
  </header>
);

export function StatTile({ label, value, hint, icon: Icon }: { label: string; value: ReactNode; hint?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="@container min-w-0 rounded-card border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2 text-13 font-semibold text-muted">
        {label}
        {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
      </div>
      <div className="num mt-2 font-display text-[clamp(1rem,11.5cqi,1.75rem)] leading-tight font-bold [overflow-wrap:anywhere]">{value}</div>
      {hint && <div className="mt-1 text-13 text-muted">{hint}</div>}
    </div>
  );
}

export type Tone = 'neutral' | 'primary' | 'new' | 'preparing' | 'ready' | 'late';
const TONES: Record<Tone, string> = {
  neutral: 'text-muted',
  primary: 'text-primary',
  new: 'text-status-new',
  preparing: 'text-status-preparing',
  ready: 'text-status-ready',
  late: 'text-status-late',
};

/** Durum çipi: renk tek başına anlam taşımaz; metin zorunlu, ikon önerilir. */
export function Chip({ tone = 'neutral', icon: Icon, children, className }: { tone?: Tone; icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border border-current px-2 py-0.5 text-xs font-semibold whitespace-nowrap', TONES[tone], className)}>
      {Icon && <Icon aria-hidden className="size-3.5" />}
      {children}
    </span>
  );
}

export const Badge = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span className={cn('num inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-on-primary', className)}>
    {children}
  </span>
);

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toLocaleUpperCase('tr-TR')).join('');
  return (
    <span aria-hidden className={cn('grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary', className)}>
      {initials || '?'}
    </span>
  );
}

export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden className={cn('animate-pulse rounded-control bg-surface-2', className)} />
);
export const PageSkeleton = () => (
  <div className="space-y-4" role="status" aria-label="Yükleniyor">
    <Skeleton className="h-24" />
    <Skeleton className="h-64" />
  </div>
);

export function EmptyState({ icon: Icon, title, description, action, className }: {
  icon?: LucideIcon; title: string; description?: ReactNode; action?: ReactNode; className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center gap-2 px-4 py-10 text-center', className)}>
      {Icon && (
        <span className="mb-1 grid size-12 place-items-center rounded-card border border-line bg-surface-2">
          <Icon aria-hidden className="size-5 text-muted" />
        </span>
      )}
      <h3 className="text-base font-bold">{title}</h3>
      {description && <p className="max-w-md text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={cn('flex flex-col items-center gap-2 px-4 py-10 text-center', className)}>
      <TriangleAlert aria-hidden className="size-6 text-danger" />
      <p className="max-w-md font-semibold">{errorMessage(error)}</p>
      {onRetry && <Button onClick={onRetry}>Tekrar dene</Button>}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title?: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {title && <h2 className="text-xl font-bold">{title}</h2>}
        {description && <p className="text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Geçen süre; hedefi aşınca gecikme tonu + "gecikti" metni (ekran okuyucu). */
export function Timer({ since, targetMin, className }: { since: string; targetMin?: number; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const sec = Math.max(0, Math.floor((now - Date.parse(since)) / 1000));
  const late = targetMin !== undefined && sec >= targetMin * 60;
  const h = Math.floor(sec / 3600);
  const mm = String(Math.floor(sec / 60) % 60).padStart(2, '0');
  return (
    <time className={cn('num inline-flex items-center gap-1 font-semibold', late && 'text-status-late', className)} dateTime={`PT${sec}S`}>
      {late && <TriangleAlert aria-hidden className="size-3.5" />}
      {h > 0 ? `${h}:${mm}` : mm}:{String(sec % 60).padStart(2, '0')}
      {late && <span className="sr-only">gecikti</span>}
    </time>
  );
}

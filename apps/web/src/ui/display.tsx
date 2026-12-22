import { ArrowUpRight, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { cn } from '../lib/cn';
import { errorMessage } from '../lib/queryClient';
import { Button } from './Button';

export const Card = ({ className, ...rest }: ComponentProps<'section'>) => (
  <section className={cn('glass min-w-0 rounded-card p-4 sm:p-4.5', className)} {...rest} />
);

const CIRCLE = 'hit inline-grid size-10 shrink-0 place-items-center rounded-full border border-line bg-transparent text-text transition-colors hover:bg-surface-2 disabled:opacity-50';

/** 40px görünür daire düğme (dokunma alanı 44). `label` zorunlu. */
export function CircleButton({ label, className, type = 'button', ...rest }: Omit<ComponentProps<'button'>, 'aria-label'> & { label: string }) {
  return <button type={type} aria-label={label} title={label} className={cn(CIRCLE, className)} {...rest} />;
}
export function CircleLink({ label, className, ...rest }: Omit<LinkProps, 'aria-label'> & { label: string }) {
  return <Link aria-label={label} title={label} className={cn(CIRCLE, className)} {...rest} />;
}

type CardTitleProps = {
  children: ReactNode;
  /** Sağdaki düğmeler (CircleButton vb.). */
  action?: ReactNode;
  /** Sağda soluk kısa bilgi. */
  meta?: ReactNode;
  className?: string;
} & ({ to: string; toLabel: string } | { to?: never; toLabel?: never });

export const CardTitle = ({ children, action, meta, to, toLabel, className }: CardTitleProps) => (
  <header className={cn('mb-3 flex min-h-10 flex-wrap items-center justify-between gap-x-3 gap-y-2', className)}>
    <h2 className="text-base font-semibold">{children}</h2>
    {(meta || action || to) && (
      <div className="ml-auto flex items-center gap-2.5">
        {meta && <span className="text-sm text-muted">{meta}</span>}
        {action}
        {to && (
          <CircleLink to={to} label={toLabel}>
            <ArrowUpRight aria-hidden className="size-4.5" />
          </CircleLink>
        )}
      </div>
    )}
  </header>
);

/** Kart içi ikincil panel / kart altı özet şeridi. */
export const InnerPanel = ({ className, ...rest }: ComponentProps<'div'>) => (
  <div className={cn('rounded-inner bg-surface-2 px-3.5 py-2.5', className)} {...rest} />
);

export type TileTone = 'butter' | 'peach' | 'mint' | 'slate' | 'hatched' | 'outline';
export const TILE_CLASS: Record<TileTone, string> = {
  butter: 'tile-butter', peach: 'tile-peach', mint: 'tile-mint', slate: 'tile-slate', hatched: 'tile-hatched', outline: 'tile-outline',
};
export const Tile = ({ tone, className, ...rest }: ComponentProps<'div'> & { tone: TileTone }) => (
  <div className={cn('min-w-0 rounded-tile p-3.5 shadow-tile', TILE_CLASS[tone], className)} {...rest} />
);

/** Sayfa başlığı yanındaki istatistik. `PageStats` içine konur (sayfa başına en çok 3). */
export function HeadStat({ icon: Icon, value, label, badge, badgeTone = 'ready' }: {
  icon: LucideIcon; value: ReactNode; label: ReactNode; badge?: ReactNode; badgeTone?: Tone;
}) {
  return (
    <div className="flex min-w-0 items-center gap-4">
      <span className="hidden size-[46px] shrink-0 place-items-center rounded-full border border-line bg-surface-2 sm:grid">
        <Icon aria-hidden className="size-4.5" />
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="num text-[1.125rem] leading-[1.625rem] font-bold sm:text-xl">{value}</span>
          {badge && <Chip tone={badgeTone}>{badge}</Chip>}
        </div>
        <div className="text-13 text-muted sm:text-sm">{label}</div>
      </div>
    </div>
  );
}

export function StatTile({ label, value, hint, icon: Icon }: { label: string; value: ReactNode; hint?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="@container min-w-0 rounded-inner bg-surface-2 p-3.5">
      <div className="flex items-center justify-between gap-2 text-13 font-semibold text-muted">
        {label}
        {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
      </div>
      <div className="num mt-2 text-[clamp(1rem,12cqi,1.75rem)] leading-tight font-bold [overflow-wrap:anywhere]">{value}</div>
      {hint && <div className="mt-1 text-13 text-muted">{hint}</div>}
    </div>
  );
}

export type Tone = 'neutral' | 'primary' | 'new' | 'preparing' | 'ready' | 'slate' | 'late';
const TONES: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-text',
  primary: 'bg-peach text-on-peach',
  new: 'bg-butter text-on-butter',
  preparing: 'bg-peach text-on-peach',
  ready: 'bg-mint text-on-mint',
  slate: 'bg-slate text-on-slate',
  late: 'bg-(--chip-late-bg) text-(--chip-late-fg)',
};

/** Durum çipi: renk tek başına anlam taşımaz; metin zorunlu, ikon önerilir. */
export function Chip({ tone = 'neutral', icon: Icon, children, className }: { tone?: Tone; icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-[26px] items-center gap-1 rounded-full px-2.5 text-13 font-semibold whitespace-nowrap', TONES[tone], className)}>
      {Icon && <Icon aria-hidden className="size-3.5" />}
      {children}
    </span>
  );
}

export const Badge = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span className={cn('num inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-on-primary', className)}>
    {children}
  </span>
);

export type AvatarColor = 'plum' | 'blue' | 'green' | 'amber' | 'red' | 'teal' | 'slate' | 'rose';

export function Avatar({ name, color, online, className }: { name: string; color?: AvatarColor; online?: boolean; className?: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toLocaleUpperCase('tr-TR')).join('');
  return (
    <span
      aria-hidden
      className={cn('relative grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold', color ? 'text-avatar-ink' : 'bg-primary-soft text-accent-text', className)}
      style={color && { background: `var(--avatar-${color})` }}
    >
      {initials || '?'}
      {online && <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-surface bg-mint-strong" />}
    </span>
  );
}

export type BarTone = 'peach' | 'butter' | 'mint' | 'slate' | 'neutral';
const BAR: Record<BarTone, string> = {
  peach: 'bg-linear-to-r from-peach to-peach-strong',
  butter: 'bg-linear-to-r from-butter to-butter-strong',
  mint: 'bg-linear-to-r from-mint to-mint-strong',
  slate: 'bg-(--chart-4)',
  neutral: 'bg-text',
};

export function ProgressBar({ value, max = 100, tone = 'peach', marker, label, className }: {
  value: number; max?: number; tone?: BarTone; marker?: number; label: string; className?: string;
}) {
  const pct = (n: number) => `${max > 0 ? Math.min(100, Math.max(0, (n / max) * 100)) : 0}%`;
  return (
    <div role="meter" aria-label={label} aria-valuenow={Math.min(value, max)} aria-valuemin={0} aria-valuemax={max} className={cn('relative h-[7px] w-full rounded-full bg-chart-track', className)}>
      <div className={cn('h-full rounded-full', BAR[tone])} style={{ width: pct(value) }} />
      {marker !== undefined && <span aria-hidden className="absolute -top-[3px] h-[13px] w-0.5 -translate-x-1/2 rounded-full bg-text" style={{ left: pct(marker) }} />}
    </div>
  );
}

/** Sıralı liste satırı (çok satanlar). İlk sıra panel zeminli. */
export function RankRow({ rank, title, value, amount, max, sub, tone, highlight = rank === 1 }: {
  rank: number; title: string; value: ReactNode; amount: number; max: number; sub?: ReactNode; tone?: BarTone; highlight?: boolean;
}) {
  return (
    <div className={cn('flex items-center gap-3 rounded-inner px-2.5 py-2', highlight && 'bg-surface-2')}>
      <span className="num w-4 shrink-0 text-center text-13 font-bold text-muted">{rank}</span>
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-surface-2 text-base font-bold text-muted">
        {title.charAt(0).toLocaleUpperCase('tr-TR')}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate font-semibold">{title}</span>
          <span className="num shrink-0 font-bold">{value}</span>
        </div>
        <ProgressBar className="my-1" value={amount} max={max} tone={tone ?? (highlight ? 'peach' : 'neutral')} label={title} />
        {sub && <div className="truncate text-13 text-muted">{sub}</div>}
      </div>
    </div>
  );
}

export interface DonutSegment { value: number; color: string; label: string }

/** Halka: tek değer (`value`/`max`) veya dilimler; ortada değer + etiket. */
export function Donut({ value, max = 100, segments, center, caption, label, className }: {
  value?: number; max?: number; segments?: DonutSegment[]; center: ReactNode; caption?: ReactNode; label: string; className?: string;
}) {
  const r = 70;
  const c = 2 * Math.PI * r;
  const parts: DonutSegment[] = segments ?? [{ value: value ?? 0, color: 'var(--chart-1)', label }];
  const total = segments ? segments.reduce((s, p) => s + p.value, 0) : max;
  const arcs = parts.reduce<(DonutSegment & { start: number; len: number })[]>((out, p) => {
    const prev = out.at(-1);
    out.push({ ...p, start: prev ? prev.start + prev.len : 0, len: total > 0 ? (Math.min(p.value, total) / total) * c : 0 });
    return out;
  }, []);
  // Yuvarlak uçlar dilimleri taşırmasın diye dilimler arasında boşluk bırakılır.
  const gap = arcs.filter((a) => a.len > 0).length > 1 ? 18 : 0;
  return (
    <div role="img" aria-label={label} className={cn('relative size-[154px] shrink-0', className)}>
      <svg viewBox="0 0 154 154" className="size-full -rotate-90" aria-hidden>
        <circle cx="77" cy="77" r={r} fill="none" strokeWidth="14" stroke="var(--chart-track)" />
        {arcs.filter((a) => a.len > 0).map((a) => (
          <circle key={a.label} cx="77" cy="77" r={r} fill="none" strokeWidth="14" strokeLinecap="round" stroke={a.color}
            strokeDasharray={`${Math.max(0.01, a.len - gap)} ${c}`} strokeDashoffset={-(a.start + gap / 2)} />
        ))}
      </svg>
      <div className="absolute inset-0 grid content-center justify-items-center text-center">
        <span className="num text-3xl font-bold">{center}</span>
        {caption && <span className="text-13 text-muted">{caption}</span>}
      </div>
    </div>
  );
}

/** Tam boy yatak + dolgu sütunu. Yüksekliği `className` verir. */
export function BarTrack({ value, max, highlight, className }: { value: number; max: number; highlight?: boolean; className?: string }) {
  return (
    <div aria-hidden className={cn('relative h-48 w-full overflow-hidden rounded-[12px] bg-chart-track', className)}>
      <div
        className={cn('absolute inset-x-0 bottom-0 rounded-[12px]', highlight ? 'bg-linear-to-b from-peach to-peach-strong' : 'bg-(--bar-idle)')}
        style={{ height: `${max > 0 ? Math.min(100, (value / max) * 100) : 0}%` }}
      />
    </div>
  );
}

export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden className={cn('animate-pulse rounded-tile bg-surface-2', className)} />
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
        <span className="mb-1 grid size-14 place-items-center rounded-full border border-line bg-surface-2">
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
        {title && <h2 className="text-xl font-semibold">{title}</h2>}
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
    <time className={cn('num inline-flex min-w-[5ch] items-center gap-1 font-semibold', late && 'text-status-late', className)} dateTime={`PT${sec}S`}>
      {late && <TriangleAlert aria-hidden className="size-3.5" />}
      {h > 0 ? `${h}:${mm}` : mm}:{String(sec % 60).padStart(2, '0')}
      {late && <span className="sr-only">gecikti</span>}
    </time>
  );
}

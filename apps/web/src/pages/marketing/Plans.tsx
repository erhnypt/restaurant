import { PLAN_FEATURES, type publicPlansResponse } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Check, Minus } from 'lucide-react';
import { Link } from 'react-router';
import type { z } from 'zod';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatMoney } from '../../lib/format';
import { FEATURE_LABELS } from '../../lib/labels';
import { qk } from '../../lib/queryKeys';
import type { HostInfo } from '../../lib/host';
import { buttonStyles, EmptyState, ErrorState, Skeleton } from '../../ui';
import { CONTACT_TEXT } from './SignupClosed';

type Plans = z.infer<typeof publicPlansResponse>;

export function PlanCards({ host: { trialDays, publicSignup } }: { host: HostInfo }) {
  const q = useQuery({ queryKey: qk.public('plans'), queryFn: () => api.get<Plans>('/public/plans') });
  if (q.isPending) return <Skeleton className="h-72" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const plans = [...q.data.data].sort((a, b) => a.sort - b.sort);
  if (!plans.length) return <EmptyState title="Planlar yakında yayınlanacak" />;
  return (
    <ul className="grid gap-4 md:grid-cols-3">
      {plans.map((p, i) => (
        <li key={p.id} className={cn('glass flex flex-col rounded-card p-5', i === 1 && 'border-accent-text')}>
          <h3 className="text-xl font-semibold">{p.name}</h3>
          <p className="mt-3">
            <span className="num font-display text-3xl font-bold">{formatMoney(p.priceMonthly).replace(',00', '')}</span>
            <span className="text-muted"> / ay + KDV</span>
          </p>
          <ul className="mt-4 mb-5 space-y-2">
            <Line on>{p.maxUsers === null ? 'Sınırsız kullanıcı' : `${p.maxUsers} kullanıcı`}</Line>
            <Line on>{p.maxTables === null ? 'Sınırsız masa' : `${p.maxTables} masa`}</Line>
            <Line on>Sipariş, mutfak, salon, rezervasyon</Line>
            {PLAN_FEATURES.map((f) => <Line key={f} on={p.features.includes(f)}>{FEATURE_LABELS[f]}</Line>)}
          </ul>
          {publicSignup ? (
            <Link to="/kayit" className={buttonStyles({ variant: i === 1 ? 'primary' : 'secondary', className: 'mt-auto' })}>
              {trialDays > 0 ? `${trialDays} gün ücretsiz dene` : 'Hesap aç'}
            </Link>
          ) : (
            <p className="mt-auto text-13 font-semibold">{CONTACT_TEXT}</p>
          )}
        </li>
      ))}
    </ul>
  );
}

function Line({ on, children }: { on: boolean; children: string }) {
  return (
    <li className={on ? 'flex gap-2' : 'flex gap-2 text-muted'}>
      {on ? <Check aria-label="Dahil:" className="mt-0.5 size-4 shrink-0 text-accent-text" /> : <Minus aria-label="Dahil değil:" className="mt-0.5 size-4 shrink-0" />}
      {children}
    </li>
  );
}

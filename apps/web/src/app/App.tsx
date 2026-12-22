import type { MetaResponse } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { Toaster } from 'sonner';
import { api } from '../lib/api';
import { parseHost, type HostInfo } from '../lib/host';
import { qk } from '../lib/queryKeys';
import { useIsDark } from '../lib/theme';
import { ErrorState, PageSkeleton } from '../ui';

const Tenant = lazy(() => import('../surfaces/TenantApp'));
const Marketing = lazy(() => import('../surfaces/MarketingApp'));
const Admin = lazy(() => import('../surfaces/AdminApp'));

const Splash = () => (
  <div className="mx-auto max-w-xl p-6">
    <PageSkeleton />
  </div>
);

/** Kök alan adı çalışma anında /meta'dan okunur: tek web derlemesi her alan adında çalışır. */
export function App() {
  const dark = useIsDark();
  const meta = useQuery({ queryKey: qk.public('meta'), queryFn: () => api.get<MetaResponse>('/meta'), staleTime: Infinity });

  let body = <Splash />;
  if (meta.isError) body = <ErrorState error={meta.error} onRetry={() => void meta.refetch()} />;
  else if (meta.data) {
    const host: HostInfo = {
      ...parseHost(window.location.hostname, meta.data.baseDomain),
      baseDomain: meta.data.baseDomain,
      trialDays: meta.data.trialDays,
      publicSignup: meta.data.publicSignup,
    };
    const Surface = host.surface === 'tenant' ? Tenant : host.surface === 'admin' ? Admin : Marketing;
    body = <Surface host={host} />;
  }
  return (
    <>
      <Suspense fallback={<Splash />}>{body}</Suspense>
      <Toaster position="top-center" theme={dark ? 'dark' : 'light'} closeButton toastOptions={{ className: 'font-sans' }} />
    </>
  );
}

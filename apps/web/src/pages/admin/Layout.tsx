import { useQuery } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { useEffect } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { Brand } from '../../app/Brand';
import { TabNav } from '../../app/shell/TabNav';
import { ThemeButton } from '../../app/ThemeButton';
import { api, ApiError, onApiEvent } from '../../lib/api';
import type { HostInfo } from '../../lib/host';
import { queryClient } from '../../lib/queryClient';
import { useApiMutation } from '../../lib/useApiMutation';
import { ErrorState, IconButton, PageSkeleton } from '../../ui';
import { adminMeQuery } from './common';

const NAV = [
  { to: '/', label: 'Özet' },
  { to: '/isletmeler', label: 'İşletmeler' },
  { to: '/faturalar', label: 'Faturalar' },
  { to: '/planlar', label: 'Planlar' },
  { to: '/denetim', label: 'Denetim' },
];

export function AdminLayout(_: { host: HostInfo }) {
  const me = useQuery(adminMeQuery);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(
    () => onApiEvent('platform-expired', () => {
      if (window.location.pathname !== '/giris') window.location.assign('/giris');
    }),
    [],
  );
  const logout = useApiMutation({
    mutationFn: () => api.post('/platform/auth/logout'),
    onSuccess: () => {
      queryClient.clear();
      void navigate('/giris');
    },
  });

  if (me.isError && !me.data) {
    if (me.error instanceof ApiError && me.error.status === 401) return <Navigate to="/giris" replace />;
    return <ErrorState error={me.error} onRetry={() => void me.refetch()} />;
  }
  if (!me.data) return <div className="p-6"><PageSkeleton /></div>;

  const active = (to: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to));
  const title = NAV.find((n) => active(n.to))?.label ?? 'Platform';
  return (
    <div className="mx-auto min-h-dvh max-w-[1760px]">
      <div className="flex flex-wrap content-start items-center gap-x-2.5 px-3.5 lg:px-6 lg:pt-[22px]">
        <div className="flex h-16 min-w-0 flex-1 items-center lg:h-[50px] lg:flex-none">
          <Brand name="Sofra Platform" />
        </div>
        <TabNav label="Platform menüsü" className="max-lg:order-1 lg:mx-auto" items={NAV.map((n) => ({ to: n.to, label: n.label, active: active(n.to) }))} />
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden text-sm text-muted md:inline">{me.data.name}</span>
          <ThemeButton />
          <IconButton variant="secondary" label="Çıkış yap" onClick={() => logout.mutate()}><LogOut className="size-5" /></IconButton>
        </div>
        <h1 className="order-1 w-full pt-5 text-2xl font-medium tracking-[-0.02em] lg:pt-[26px] lg:text-3xl">{title}</h1>
        <main className="order-1 w-full min-w-0 pt-6 pb-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

import { useQuery } from '@tanstack/react-query';
import { Building2, Gauge, Layers, LogOut, Receipt, ScrollText } from 'lucide-react';
import { useEffect } from 'react';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { Brand } from '../../app/Brand';
import { ThemeButton } from '../../app/ThemeButton';
import { api, ApiError, onApiEvent } from '../../lib/api';
import { cn } from '../../lib/cn';
import type { HostInfo } from '../../lib/host';
import { queryClient } from '../../lib/queryClient';
import { useApiMutation } from '../../lib/useApiMutation';
import { ErrorState, IconButton, PageSkeleton } from '../../ui';
import { adminMeQuery } from './common';

const NAV = [
  { to: '/', label: 'Özet', icon: Gauge },
  { to: '/isletmeler', label: 'İşletmeler', icon: Building2 },
  { to: '/faturalar', label: 'Faturalar', icon: Receipt },
  { to: '/planlar', label: 'Planlar', icon: Layers },
  { to: '/denetim', label: 'Denetim', icon: ScrollText },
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

  const title = [...NAV].reverse().find((n) => (n.to === '/' ? pathname === '/' : pathname.startsWith(n.to)))?.label ?? 'Platform';
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="border-b border-line bg-surface md:sticky md:top-0 md:h-dvh md:w-56 md:shrink-0 md:border-r md:border-b-0">
        <div className="flex h-16 items-center px-3">
          <Brand name="Sofra Platform" />
          <span className="ml-auto flex md:hidden">
            <ThemeButton />
            <IconButton label="Çıkış yap" onClick={() => logout.mutate()}><LogOut className="size-5" /></IconButton>
          </span>
        </div>
        <nav aria-label="Platform menüsü" className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cn('flex min-h-11 shrink-0 items-center gap-2 rounded-control px-3 font-semibold', isActive ? 'bg-primary-soft text-primary' : 'text-muted hover:bg-surface-2')}>
              <n.icon aria-hidden className="hidden size-5 md:block" />
              {n.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="hidden h-16 items-center gap-3 border-b border-line bg-surface px-6 md:flex">
          <h1 className="flex-1 text-xl font-bold">{title}</h1>
          <span className="text-13 text-muted">{me.data.name}</span>
          <ThemeButton />
          <IconButton label="Çıkış yap" onClick={() => logout.mutate()}><LogOut className="size-5" /></IconButton>
        </header>
        <main className="mx-auto max-w-6xl p-3 md:p-6">
          <h1 className="mb-3 text-xl font-bold md:hidden">{title}</h1>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

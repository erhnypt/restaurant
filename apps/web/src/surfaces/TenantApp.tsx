import type { MeResponse, Permission } from '@sofra/shared';
import { useQueryClient } from '@tanstack/react-query';
import { lazy, useEffect, useState, type ComponentType } from 'react';
import { createBrowserRouter, Navigate, Outlet, useLocation, type RouteObject } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { RequirePermission } from '../app/gates';
import { NAV } from '../app/nav';
import { NotFound, RouteError } from '../app/RouteError';
import { SessionContext, useMe, useSession, useSessionValue } from '../app/session';
import { setSessionHint } from '../app/sessionHint';
import { Shell } from '../app/shell/Shell';
import { SuspendedScreen } from '../app/shell/SuspendedScreen';
import { ApiError, onApiEvent } from '../lib/api';
import type { HostInfo } from '../lib/host';
import { qk } from '../lib/queryKeys';
import { ChangePasswordPage } from '../pages/auth/ChangePassword';
import { LoginPage } from '../pages/auth/Login';
import { ResetPasswordPage } from '../pages/auth/ResetPassword';
import { ErrorState, PageSkeleton } from '../ui';

function toLogin() {
  setSessionHint(false);
  const { pathname, search } = window.location;
  if (pathname === '/giris' || pathname === '/sifre-belirle') return;
  const next = pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + search)}`;
  window.location.assign(`/giris${next}`);
}

function Authenticated({ me }: { me: MeResponse }) {
  const session = useSessionValue(me);
  const { pathname } = useLocation();
  let body = <Shell />;
  if (me.user.mustChangePassword) {
    body = pathname === '/sifre-degistir' ? <ChangePasswordPage /> : <Navigate to="/sifre-degistir" replace />;
  } else if (pathname === '/sifre-degistir') body = <Navigate to="/" replace />;
  else if (me.subscription.access === 'none') body = <SuspendedScreen />;
  return <SessionContext.Provider value={session}>{body}</SessionContext.Provider>;
}

function TenantRoot() {
  const me = useMe();
  const client = useQueryClient();
  useEffect(() => {
    const refetchMe = () => void client.invalidateQueries({ queryKey: qk.me });
    const offs = [
      onApiEvent('session-expired', toLogin),
      onApiEvent('password-change-required', refetchMe),
      onApiEvent('subscription-blocked', refetchMe),
    ];
    return () => offs.forEach((off) => off());
  }, [client]);
  useEffect(() => {
    if (me.data) setSessionHint(true);
  }, [me.data]);

  // Arka plan yoklaması hata verse de eldeki oturum gösterilmeye devam eder.
  if (me.data) return <Authenticated me={me.data} />;
  if (me.isError) {
    if (me.error instanceof ApiError && me.error.status === 401) return <Navigate to="/giris" replace />;
    return <ErrorState error={me.error} onRetry={() => void me.refetch()} />;
  }
  return (
    <div className="p-6">
      <PageSkeleton />
    </div>
  );
}

/** Ana sayfa izni olmayan rol (mutfak) ilk izinli ekrana gider. */
function Home({ Page }: { Page: ComponentType }) {
  const { can } = useSession();
  if (can('overview.read')) return <Page />;
  const first = NAV.find((n) => n.permission && can(n.permission));
  return <Navigate to={first?.path ?? '/ayarlar'} replace />;
}

const Overview = lazy(() => import('../pages/overview'));
const Settings = lazy(() => import('../pages/settings'));

/** P5/P6: yalnızca `pages/<klasör>/index.tsx` dosyasını değiştirin; router'a dokunmayın. */
const PAGES: [path: string, Page: ComponentType, permission: Permission][] = [
  ['mutfak', lazy(() => import('../pages/kitchen')), 'orders.read'],
  ['salon', lazy(() => import('../pages/floor')), 'floor.read'],
  ['rezervasyonlar', lazy(() => import('../pages/reservations')), 'reservations.read'],
  ['misafirler', lazy(() => import('../pages/guests')), 'guests.read'],
  ['menu', lazy(() => import('../pages/menu')), 'menu.read'],
  ['stok', lazy(() => import('../pages/inventory')), 'inventory.read'],
  ['personel', lazy(() => import('../pages/staff')), 'shifts.read'],
  ['raporlar', lazy(() => import('../pages/reports')), 'reports.read'],
];

const routes = (host: HostInfo): RouteObject[] => [
  { path: '/giris', element: <LoginPage host={host} />, errorElement: <RouteError /> },
  { path: '/sifre-belirle', element: <ResetPasswordPage host={host} />, errorElement: <RouteError /> },
  {
    element: <TenantRoot />,
    errorElement: <RouteError />,
    children: [
      { path: '/sifre-degistir', element: <Outlet /> },
      { index: true, path: '/', element: <Home Page={Overview} /> },
      ...PAGES.map(([path, Page, permission]) => ({
        path: `/${path}/*`,
        element: (
          <RequirePermission permission={permission}>
            <Page />
          </RequirePermission>
        ),
      })),
      { path: '/ayarlar/:tab?', element: <Settings /> },
      { path: '*', element: <NotFound /> },
    ],
  },
];

export default function TenantApp({ host }: { host: HostInfo }) {
  const [router] = useState(() => createBrowserRouter(routes(host)));
  return <RouterProvider router={router} />;
}

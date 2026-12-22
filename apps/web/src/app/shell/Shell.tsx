import { KeyRound, LogOut, Settings } from 'lucide-react';
import { Suspense, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { NewOrderDrawer } from '../../features/order-entry';
import { ROLE_LABELS } from '../../lib/labels';
import { useServerEvents } from '../../lib/sse';
import { Avatar, Menu, PageSkeleton } from '../../ui';
import { BrandMark } from '../Brand';
import { matchesPath, NAV } from '../nav';
import { useSession } from '../session';
import { useLogout } from '../useLogout';
import { ActivityFeed } from './ActivityFeed';
import { Clock } from './Clock';
import { CommandPalette } from './CommandPalette';
import { Dock } from './Dock';
import { Notifications } from './Notifications';
import { PageHeadContext } from './PageHead';
import { SoldOutDialog } from './SoldOutDialog';
import { SubscriptionBanner } from './SubscriptionBanner';
import { TabNav } from './TabNav';
import { useQuickActions } from './useActions';

export function Shell() {
  const { can, hasFeature, tenant, user, subscription } = useSession();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const logout = useLogout();
  const [palette, setPalette] = useState(false);
  const [order, setOrder] = useState(false);
  const [soldOut, setSoldOut] = useState(false);
  const [stats, setStats] = useState<HTMLElement | null>(null);
  const [actionSlot, setActionSlot] = useState<HTMLElement | null>(null);
  const actions = useQuickActions(() => setOrder(true));
  useServerEvents(subscription.access !== 'none');

  const current = NAV.find((n) => matchesPath(n.path, pathname));
  // Misafirler ayrı sekme değildir: o yolda Rezervasyon etkin görünür.
  const activeTab = current?.path === '/misafirler' ? '/rezervasyonlar' : current?.path;
  const tabs = NAV.filter((n) => n.tab && (!n.permission || can(n.permission))).map((n) => ({
    to: n.path,
    label: n.label,
    active: n.path === activeTab,
    locked: !!n.feature && !hasFeature(n.feature),
  }));

  return (
    <div className="relative mx-auto min-h-dvh max-w-[1760px]">
      <a href="#icerik" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-3 focus:font-semibold focus:text-on-primary">
        İçeriğe geç
      </a>
      <div className="flex flex-wrap content-start items-center gap-x-2.5 px-3.5 lg:pt-[22px] lg:pr-[23px] lg:pl-[116px]">
        <div className="flex h-16 min-w-0 flex-1 items-center gap-2.5 lg:h-[50px] lg:flex-none">
          <BrandMark />
          <span className="truncate text-[1.25rem] font-semibold lg:hidden xl:block xl:max-w-[200px]">{tenant.name}</span>
          <span className="sr-only hidden lg:block xl:hidden">{tenant.name}</span>
        </div>
        <TabNav label="Ana menü" items={tabs} className="max-lg:order-1 lg:mx-auto" />
        <div className="flex shrink-0 items-center gap-1.5 xl:gap-2.5">
          <Clock />
          <ActivityFeed />
          <Notifications />
          <Menu
            trigger={
              <button type="button" aria-label="Hesap" className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-line-strong">
                <Avatar name={user.name} className="size-9 text-13" />
              </button>
            }
            header={
              <>
                <p className="font-bold">{user.name}</p>
                <p className="text-xs text-muted">{ROLE_LABELS[user.role]} · {tenant.name}</p>
              </>
            }
            items={[
              { label: 'Ayarlar', icon: <Settings className="size-4" />, onSelect: () => void navigate('/ayarlar') },
              { label: 'Şifre değiştir', icon: <KeyRound className="size-4" />, onSelect: () => void navigate('/ayarlar/hesap') },
              'separator',
              { label: 'Çıkış yap', icon: <LogOut className="size-4" />, onSelect: () => logout.mutate() },
            ]}
          />
        </div>
        <Dock onSearch={() => setPalette(true)} onNewOrder={() => setOrder(true)} onSoldOut={() => setSoldOut(true)} />
        <SubscriptionBanner className="order-1 mt-4 w-full" />
        <div className="order-1 flex w-full flex-wrap items-center gap-x-[46px] gap-y-4 pt-5 lg:pt-[26px]">
          <h1 className="max-w-[230px] text-2xl font-medium tracking-[-0.02em] lg:text-3xl">{current?.title ?? 'Sofra'}</h1>
          <div ref={setStats} className="grid w-full grid-cols-2 gap-x-4 gap-y-3 empty:hidden sm:flex sm:w-auto sm:flex-wrap sm:gap-x-[46px]" />
          <div ref={setActionSlot} className="ml-auto flex flex-wrap items-center gap-2.5 empty:hidden" />
        </div>
        <main id="icerik" tabIndex={-1} className="order-1 w-full min-w-0 pt-6 pb-[calc(110px+env(safe-area-inset-bottom))] outline-none lg:pb-10">
          <PageHeadContext.Provider value={{ stats, actions: actionSlot }}>
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </PageHeadContext.Provider>
        </main>
      </div>
      <CommandPalette open={palette} onOpenChange={setPalette} actions={actions} />
      {order && <NewOrderDrawer open={order} onOpenChange={setOrder} />}
      {soldOut && <SoldOutDialog open={soldOut} onOpenChange={setSoldOut} />}
    </div>
  );
}

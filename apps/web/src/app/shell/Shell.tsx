import { Ellipsis, KeyRound, Lock, LogOut, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings } from 'lucide-react';
import { Suspense, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { NewOrderDrawer } from '../../features/order-entry';
import { cn } from '../../lib/cn';
import { ROLE_LABELS } from '../../lib/labels';
import { useServerEvents } from '../../lib/sse';
import { Avatar, Button, Drawer, IconButton, Menu, PageSkeleton, Tooltip } from '../../ui';
import { Brand, BrandMark } from '../Brand';
import { BOTTOM_PATHS, NAV, NAV_GROUPS, type NavItem } from '../nav';
import { useSession } from '../session';
import { ThemeButton } from '../ThemeButton';
import { useLogout } from '../useLogout';
import { CommandPalette } from './CommandPalette';
import { Notifications } from './Notifications';
import { SubscriptionBanner } from './SubscriptionBanner';
import { useQuickActions } from './useActions';

const COLLAPSE_KEY = 'sofra.sidebar';

function NavLinkItem({ item, rail, locked, onClick }: { item: NavItem; rail?: boolean; locked: boolean; onClick?: () => void }) {
  const link = (
    <NavLink
      to={item.path}
      end={item.path === '/'}
      onClick={onClick}
      aria-label={rail ? item.label : undefined}
      className={({ isActive }) =>
        cn('flex min-h-11 items-center gap-3 rounded-control px-3 font-semibold', rail && 'justify-center px-0',
          isActive ? 'bg-primary-soft text-primary' : 'text-muted hover:bg-surface-2 hover:text-text')
      }
    >
      <item.icon aria-hidden className="size-5 shrink-0" />
      <span className={cn(rail && 'hidden')}>{item.label}</span>
      {locked && !rail && <Lock aria-label="planda yok" className="ml-auto size-3.5" />}
    </NavLink>
  );
  return rail ? <Tooltip content={item.label} side="right">{link}</Tooltip> : link;
}

function NavGroups({ items, rail, onClick }: { items: NavItem[]; rail?: boolean; onClick?: () => void }) {
  const { hasFeature } = useSession();
  return NAV_GROUPS.map((group) => {
    const list = items.filter((n) => n.group === group);
    if (!list.length) return null;
    return (
      <div key={group} role="group" aria-label={group} className="space-y-1">
        {rail ? <div className="mx-3 border-t border-line" /> : <p className="px-3 pt-1 text-xs font-bold text-muted">{group}</p>}
        {list.map((n) => (
          <NavLinkItem key={n.path} item={n} rail={rail} onClick={onClick} locked={!!n.feature && !hasFeature(n.feature)} />
        ))}
      </div>
    );
  });
}

export function Shell() {
  const session = useSession();
  const { can, tenant, user, subscription } = session;
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const logout = useLogout();
  const [palette, setPalette] = useState(false);
  const [more, setMore] = useState(false);
  const [order, setOrder] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const actions = useQuickActions(() => setOrder(true));
  useServerEvents(subscription.access !== 'none');

  const items = NAV.filter((n) => !n.permission || can(n.permission));
  const bottom = items.filter((n) => BOTTOM_PATHS.includes(n.path));
  const rest = items.filter((n) => !BOTTOM_PATHS.includes(n.path));
  const title = NAV.find((n) => (n.path === '/' ? pathname === '/' : pathname.startsWith(n.path)))?.label ?? 'Sofra';
  const toggle = () => {
    localStorage.setItem(COLLAPSE_KEY, collapsed ? '0' : '1');
    setCollapsed(!collapsed);
  };

  return (
    <div className="flex min-h-dvh">
      <a href="#icerik" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-primary focus:px-4 focus:py-3 focus:font-semibold focus:text-on-primary">
        İçeriğe geç
      </a>
      {/* 768–1023px: her zaman dar şerit; ≥1024px: kullanıcı tercihi */}
      {[true, false].map((rail) => (
        <aside
          key={String(rail)}
          aria-label="Kenar çubuğu"
          className={cn('sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface',
            rail ? cn('w-16 md:flex', !collapsed && 'lg:hidden') : cn('w-60', !collapsed && 'lg:flex'))}
        >
          <div className={cn('flex h-16 items-center px-3', rail && 'justify-center px-0')}>
            {rail ? <BrandMark /> : <Brand name={tenant.name} />}
          </div>
          <nav aria-label="Ana menü" className="flex-1 space-y-3 overflow-y-auto px-2 pb-3">
            <NavGroups items={items} rail={rail} />
          </nav>
          <div className="hidden border-t border-line p-2 lg:block">
            <Button variant="ghost" className={cn('w-full', !rail && 'justify-start')} onClick={toggle} aria-label={collapsed ? 'Menüyü genişlet' : 'Menüyü daralt'} icon={collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}>
              {rail ? null : 'Daralt'}
            </Button>
          </div>
        </aside>
      ))}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-1 border-b border-line bg-surface px-3 md:gap-2 md:px-4">
          <BrandMark className="md:hidden" />
          <h1 className="min-w-0 flex-1 truncate pl-1 text-xl font-bold">{title}</h1>
          <Button className="hidden w-56 justify-start font-normal text-muted xl:inline-flex" onClick={() => setPalette(true)} icon={<Search className="size-4" />}>
            Ara…
            <kbd className="ml-auto rounded border border-line px-1.5 font-sans text-xs">⌘K</kbd>
          </Button>
          <IconButton label="Ara" className="xl:hidden" onClick={() => setPalette(true)}>
            <Search className="size-5" />
          </IconButton>
          {actions.length > 0 && (
            <Menu
              trigger={
                <Button variant="primary" aria-label="Yeni" className="max-sm:size-11 max-sm:px-0" icon={<Plus className="size-4" />}>
                  <span className="max-sm:hidden">Yeni</span>
                </Button>
              }
              items={actions.map((a) => ({ label: a.label, icon: <a.icon className="size-4" />, onSelect: a.run }))}
            />
          )}
          <Notifications />
          <span className="max-sm:hidden"><ThemeButton /></span>
          <Menu
            trigger={
              <button type="button" aria-label="Hesap" className="grid size-11 shrink-0 place-items-center rounded-control hover:bg-surface-2">
                <Avatar name={user.name} />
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
        </header>
        <SubscriptionBanner />
        <main id="icerik" tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 p-3 pb-24 outline-none md:p-6">
          <Suspense fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <nav aria-label="Alt menü" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        {bottom.map((n) => (
          <NavLink key={n.path} to={n.path} end={n.path === '/'} className={({ isActive }) => cn('flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold', isActive ? 'text-primary' : 'text-muted')}>
            <n.icon aria-hidden className="size-5" />
            <span className="truncate">{n.short ?? n.label}</span>
          </NavLink>
        ))}
        <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog" className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted">
          <Ellipsis aria-hidden className="size-5" />
          Diğer
        </button>
      </nav>

      <Drawer open={more} onOpenChange={setMore} title={tenant.name}>
        <nav aria-label="Diğer sayfalar" className="space-y-3">
          <NavGroups items={rest} onClick={() => setMore(false)} />
        </nav>
        <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
          <Button variant="ghost" onClick={() => logout.mutate()} icon={<LogOut className="size-4" />}>Çıkış yap</Button>
          <ThemeButton />
        </div>
      </Drawer>
      <CommandPalette open={palette} onOpenChange={setPalette} actions={actions} />
      {order && <NewOrderDrawer open={order} onOpenChange={setOrder} />}
    </div>
  );
}

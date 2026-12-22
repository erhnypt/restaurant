import { addDays, businessDate, type WaitlistEntry } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Ban, CalendarPlus, ContactRound, Ellipsis, Hourglass, LogOut, Plus, Search, Settings, Upload } from 'lucide-react';
import { useState, type CSSProperties, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { toast } from 'sonner';
import { api, download } from '../../lib/api';
import { cn } from '../../lib/cn';
import { errorMessage } from '../../lib/queryClient';
import { qk } from '../../lib/queryKeys';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { Badge, Dialog, Menu, Tooltip, type MenuItem } from '../../ui';
import { matchesPath } from '../nav';
import { useSession } from '../session';
import { ThemeButton } from '../ThemeButton';
import { useLogout } from '../useLogout';

const ITEM = 'relative grid size-12 shrink-0 place-items-center rounded-full transition-colors hover:bg-surface-2 lg:[@media(max-height:719px)]:size-11';
const ROW = 'flex min-h-12 w-full items-center gap-3 rounded-inner px-2 font-semibold hover:bg-surface-2';

interface DockProps {
  onSearch: () => void;
  onNewOrder: () => void;
  onSoldOut: () => void;
}

function useExports(): { label: string; run: () => void }[] {
  const { can, tenant, settings } = useSession();
  if (!can('exports.read')) return [];
  const save = (name: 'sales' | 'guests', query?: { from: string; to: string }) => () =>
    void download(`/exports/${name}.csv`, `${tenant.slug}-${name}.csv`, query).catch((e) => toast.error(errorMessage(e)));
  const today = businessDate(new Date(), settings.dayStartHour, tenant.timezone);
  return [
    { label: 'Satışlar (30 gün)', run: save('sales', { from: addDays(today, -29), to: today }) },
    { label: 'Misafirler', run: save('guests') },
  ];
}

function useWaiting() {
  const { can } = useSession();
  const q = useQuery({ queryKey: qk.waitlist(), queryFn: () => api.get<{ data: WaitlistEntry[] }>('/waitlist'), enabled: can('floor.read') });
  return q.data?.data.length ?? 0;
}

/** Ok tuşlarıyla araç çubuğunda dolaşma. */
function arrows(e: KeyboardEvent<HTMLDivElement>) {
  const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
  if (!step) return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('a, button')];
  const at = items.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  e.preventDefault();
  items[(at + step + items.length) % items.length]!.focus();
}

const tip = (label: string, child: ReactElement) => <Tooltip key={label} content={label} side="right">{child}</Tooltip>;

export function Dock(props: DockProps) {
  const desktop = useMediaQuery('(min-width: 1024px)');
  return desktop ? <SideDock {...props} /> : <BottomDock {...props} />;
}

function SideDock({ onSearch, onNewOrder, onSoldOut }: DockProps) {
  const { can, canWrite } = useSession();
  const { pathname } = useLocation();
  const waiting = useWaiting();
  const exports = useExports();
  const button = (label: string, icon: ReactNode, onClick: () => void) =>
    tip(label, <button type="button" aria-label={label} className={ITEM} onClick={onClick}>{icon}</button>);
  const link = (label: string, to: string, icon: ReactNode, active?: boolean, badge?: number) =>
    tip(label, (
      <Link to={to} aria-label={label} aria-current={active ? 'page' : undefined} className={cn(ITEM, active && 'bg-surface-2')}>
        {icon}
        {!!badge && <Badge className="absolute -top-0.5 -right-0.5">{badge > 99 ? '99+' : badge}</Badge>}
      </Link>
    ));
  const actions = [
    button('Ara', <Search aria-hidden className="size-5" />, onSearch),
    canWrite('orders.create') && button('Yeni sipariş', <Plus aria-hidden className="size-5" />, onNewOrder),
    canWrite('reservations.write') && link('Yeni rezervasyon', '/rezervasyonlar?yeni=1', <CalendarPlus aria-hidden className="size-5" />),
    can('floor.read') && link(waiting ? `Bekleme listesi (${waiting})` : 'Bekleme listesi', '/salon?bekleme=1', <Hourglass aria-hidden className="size-5" />, false, waiting),
    canWrite('menu.soldout') && button('Tükendi işaretle', <Ban aria-hidden className="size-5" />, onSoldOut),
    can('guests.read') && link('Misafirler', '/misafirler', <ContactRound aria-hidden className="size-5" />, matchesPath('/misafirler', pathname)),
    exports.length > 0 && (
      <Menu
        key="export"
        side="right"
        align="start"
        trigger={<button type="button" aria-label="Dışa aktar" title="Dışa aktar" className={ITEM}><Upload aria-hidden className="size-5" /></button>}
        items={exports.map((x): MenuItem => ({ label: x.label, onSelect: x.run }))}
      />
    ),
  ].filter(Boolean);
  const count = actions.length + 2;
  return (
    <div className="pointer-events-none absolute top-0 bottom-0 left-5 z-20 pt-[176px] pb-6">
      <div
        role="toolbar"
        aria-label="Hızlı eylemler"
        aria-orientation="vertical"
        onKeyDown={arrows}
        // Pencerede ortalanır; kaydırmada yerinde kalır.
        style={{ '--dock-h': `${44 + count * 58}px` } as CSSProperties}
        className="dock-surface pointer-events-auto sticky top-[max(24px,calc((100dvh-var(--dock-h))/2))] flex w-[72px] flex-col items-center gap-2.5 rounded-[36px] py-3 [@media(max-height:719px)]:gap-0"
      >
        {actions}
        <span aria-hidden className="h-px w-8 shrink-0 bg-(--dock-line)" />
        {link('Ayarlar', '/ayarlar', <Settings aria-hidden className="size-5" />, matchesPath('/ayarlar', pathname))}
        <ThemeButton className="size-12 rounded-full [@media(max-height:719px)]:size-11" />
      </div>
    </div>
  );
}

function BottomDock({ onSearch, onNewOrder, onSoldOut }: DockProps) {
  const { can, canWrite, tenant } = useSession();
  const { pathname } = useLocation();
  const [more, setMore] = useState(false);
  const waiting = useWaiting();
  const exports = useExports();
  const logout = useLogout();
  const close = () => setMore(false);
  return (
    <>
      <div
        role="toolbar"
        aria-label="Hızlı eylemler"
        onKeyDown={arrows}
        className="dock-surface fixed inset-x-[18px] bottom-[calc(12px+env(safe-area-inset-bottom))] z-30 mx-auto flex h-16 max-w-md items-center justify-around rounded-[32px] px-2 shadow-pop"
      >
        <button type="button" aria-label="Ara" className={ITEM} onClick={onSearch}><Search aria-hidden className="size-5" /></button>
        {canWrite('orders.create') && (
          <button type="button" aria-label="Yeni sipariş" className={ITEM} onClick={onNewOrder}><Plus aria-hidden className="size-5" /></button>
        )}
        {canWrite('reservations.write') && (
          <Link to="/rezervasyonlar?yeni=1" aria-label="Yeni rezervasyon" className={ITEM}><CalendarPlus aria-hidden className="size-5" /></Link>
        )}
        <button type="button" aria-label="Diğer" aria-haspopup="dialog" className={ITEM} onClick={() => setMore(true)}><Ellipsis aria-hidden className="size-5" /></button>
        <Link to="/ayarlar" aria-label="Ayarlar" aria-current={matchesPath('/ayarlar', pathname) ? 'page' : undefined} className={cn(ITEM, matchesPath('/ayarlar', pathname) && 'bg-surface-2')}>
          <Settings aria-hidden className="size-5" />
        </Link>
        <ThemeButton className="size-12 rounded-full" />
      </div>
      <Dialog open={more} onOpenChange={setMore} title={tenant.name}>
        <ul className="space-y-1">
          {can('floor.read') && (
            <li>
              <Link to="/salon?bekleme=1" onClick={close} className={ROW}>
                <Hourglass aria-hidden className="size-5" />Bekleme listesi{waiting > 0 && <Badge className="ml-auto">{waiting}</Badge>}
              </Link>
            </li>
          )}
          {canWrite('menu.soldout') && (
            <li><button type="button" className={ROW} onClick={() => { close(); onSoldOut(); }}><Ban aria-hidden className="size-5" />Tükendi işaretle</button></li>
          )}
          {can('guests.read') && (
            <li><Link to="/misafirler" onClick={close} className={ROW}><ContactRound aria-hidden className="size-5" />Misafirler</Link></li>
          )}
          {exports.map((x) => (
            <li key={x.label}><button type="button" className={ROW} onClick={() => { close(); x.run(); }}><Upload aria-hidden className="size-5" />Dışa aktar: {x.label}</button></li>
          ))}
          <li><button type="button" className={ROW} onClick={() => logout.mutate()}><LogOut aria-hidden className="size-5" />Çıkış yap</button></li>
        </ul>
      </Dialog>
    </>
  );
}

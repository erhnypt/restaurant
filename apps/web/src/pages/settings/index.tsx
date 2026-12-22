import type { Permission, Settings } from '@sofra/shared';
import { Bell, Building2, ChefHat, Clock, CreditCard, Database, Sun, UserRound, Users, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useSession } from '../../app/session';
import { Tabs } from '../../ui';
import { BusinessForm, HoursForm, NotificationsForm, TargetsForm, WithSettings } from './BusinessForms';
import { DataSettings } from './Data';
import { Account, Appearance } from './Personal';
import { SubscriptionSettings } from './Subscription';
import { UsersSettings } from './Users';

interface SettingsTab {
  id: string;
  label: string;
  icon: LucideIcon;
  permission?: Permission;
  /** Verilirse sekme ayrı görünümdür; yoksa ortak iki sütunlu sayfadaki bir karttır. */
  view?: () => ReactNode;
}

const TABS: SettingsTab[] = [
  { id: 'isletme', label: 'İşletme', icon: Building2, permission: 'settings.write' },
  { id: 'hedefler', label: 'Hedefler', icon: ChefHat, permission: 'settings.write' },
  { id: 'saatler', label: 'Saatler', icon: Clock, permission: 'settings.write' },
  { id: 'bildirimler', label: 'Bildirimler', icon: Bell, permission: 'settings.write' },
  { id: 'gorunum', label: 'Görünüm', icon: Sun },
  { id: 'veri', label: 'Veri', icon: Database, permission: 'exports.read' },
  { id: 'kullanicilar', label: 'Kullanıcılar', icon: Users, permission: 'users.manage', view: () => <UsersSettings /> },
  { id: 'abonelik', label: 'Abonelik', icon: CreditCard, permission: 'billing.read', view: () => <SubscriptionSettings /> },
  { id: 'hesap', label: 'Hesabım', icon: UserRound, view: () => <Account /> },
];

/** Kart sayfası: sekme yolu değiştirir ve ilgili karta kaydırır. */
function Cards({ tab, first, settings, exports }: { tab: string; first: string; settings?: Settings; exports: boolean }) {
  // İlk açılışta ilk sekme için sayfa başı korunur.
  const shown = useRef(first);
  useEffect(() => {
    if (shown.current !== tab) document.getElementById(`ayar-${tab}`)?.scrollIntoView({ block: 'start' });
    shown.current = tab;
  }, [tab]);
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <div className="grid min-w-0 gap-4">
        {settings && <BusinessForm settings={settings} />}
        {settings && <TargetsForm settings={settings} />}
        <Appearance />
      </div>
      <div className="grid min-w-0 gap-4">
        {settings && <HoursForm settings={settings} />}
        {settings && <NotificationsForm settings={settings} />}
        {exports && <DataSettings />}
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { tab } = useParams();
  const navigate = useNavigate();
  const { can } = useSession();
  const tabs = TABS.filter((t) => !t.permission || can(t.permission));
  const current = tabs.find((t) => t.id === tab);
  if (!current) return <Navigate to={`/ayarlar/${tabs[0]!.id}`} replace />;
  const cards = (settings?: Settings) => <Cards tab={current.id} first={tabs[0]!.id} settings={settings} exports={can('exports.read')} />;
  return (
    <Tabs
      label="Ayar bölümleri"
      value={current.id}
      onValueChange={(v) => void navigate(`/ayarlar/${v}`)}
      tabs={tabs.map((t) => ({ value: t.id, label: t.label, icon: t.icon }))}
    >
      {current.view ? current.view() : can('settings.write') ? <WithSettings>{(s) => cards(s)}</WithSettings> : cards()}
    </Tabs>
  );
}

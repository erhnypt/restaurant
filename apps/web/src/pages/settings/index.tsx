import type { Permission } from '@sofra/shared';
import { Navigate, useNavigate, useParams } from 'react-router';
import type { ReactNode } from 'react';
import { useSession } from '../../app/session';
import { Tabs } from '../../ui';
import { BusinessForm, HoursForm, NotificationsForm, TargetsForm, WithSettings } from './BusinessForms';
import { DataSettings } from './Data';
import { Account, Appearance } from './Personal';
import { SubscriptionSettings } from './Subscription';
import { UsersSettings } from './Users';

const TABS: { id: string; label: string; permission?: Permission; render: () => ReactNode }[] = [
  { id: 'isletme', label: 'İşletme', permission: 'settings.write', render: () => <WithSettings>{(s) => <BusinessForm settings={s} />}</WithSettings> },
  { id: 'hedefler', label: 'Hedefler', permission: 'settings.write', render: () => <WithSettings>{(s) => <TargetsForm settings={s} />}</WithSettings> },
  { id: 'saatler', label: 'Saatler', permission: 'settings.write', render: () => <WithSettings>{(s) => <HoursForm settings={s} />}</WithSettings> },
  { id: 'bildirimler', label: 'Bildirimler', permission: 'settings.write', render: () => <WithSettings>{(s) => <NotificationsForm settings={s} />}</WithSettings> },
  { id: 'kullanicilar', label: 'Kullanıcılar', permission: 'users.manage', render: () => <UsersSettings /> },
  { id: 'abonelik', label: 'Abonelik', permission: 'billing.read', render: () => <SubscriptionSettings /> },
  { id: 'veri', label: 'Veri', permission: 'exports.read', render: () => <DataSettings /> },
  { id: 'gorunum', label: 'Görünüm', render: () => <Appearance /> },
  { id: 'hesap', label: 'Hesabım', render: () => <Account /> },
];

export default function SettingsPage() {
  const { tab } = useParams();
  const navigate = useNavigate();
  const { can } = useSession();
  const tabs = TABS.filter((t) => !t.permission || can(t.permission));
  const current = tabs.find((t) => t.id === tab);
  if (!current) return <Navigate to={`/ayarlar/${tabs[0]!.id}`} replace />;
  return (
    <Tabs label="Ayar bölümleri" value={current.id} onValueChange={(v) => void navigate(`/ayarlar/${v}`)} tabs={tabs.map((t) => ({ value: t.id, label: t.label }))}>
      {current.render()}
    </Tabs>
  );
}

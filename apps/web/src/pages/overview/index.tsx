import type { FloorResponse, Overview } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Banknote, UserRound, UsersRound } from 'lucide-react';
import { Link } from 'react-router';
import { PageStats } from '../../app/shell/PageHead';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { buttonStyles, Card, ErrorState, HeadStat, PageSkeleton } from '../../ui';
import { ActivityCard, BestSellers, RunningLow } from './Bottom';
import { delta, LiveService, money } from './LiveService';
import { Pass } from './Pass';
import { Room, StillToCome } from './Room';

export default function OverviewPage() {
  const { can } = useSession();
  const overview = useQuery({ queryKey: qk.overview(), queryFn: () => api.get<Overview>('/overview') });
  const floor = useQuery({ queryKey: qk.floor(), queryFn: () => api.get<FloorResponse>('/floor'), enabled: can('floor.read') });
  if (overview.isPending) return <PageSkeleton />;
  if (overview.isError) return <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />;
  const data = overview.data;
  const change = delta(data.revenue, data.revenueLastWeek);
  return (
    <div className="space-y-4">
      <PageStats>
        <HeadStat icon={Banknote} value={<span title={formatMoney(data.revenue)}>{money(data.revenue)}</span>} label="Günlük ciro"
          badge={change && <>{change.text}<span className="sr-only"> geçen haftaya göre</span></>} badgeTone={change?.up ? 'ready' : 'preparing'} />
        <HeadStat icon={UsersRound} value={data.covers} label={`Misafir (açık masalar dahil) · hedef ${data.coversGoal}`} />
        <HeadStat icon={UserRound} value={<span title={formatMoney(data.avgPerCover)}>{money(data.avgPerCover)}</span>} label="Kişi başı" />
      </PageStats>
      {floor.data && !floor.data.tables.length && <Onboarding />}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,753fr)_minmax(0,533fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <LiveService data={data} />
          <div className="grid flex-1 gap-4 md:grid-cols-[minmax(0,313fr)_minmax(0,423fr)]">
            <Room data={data} />
            <StillToCome data={data} />
          </div>
        </div>
        <Pass data={data} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <BestSellers data={data} />
        <RunningLow />
        <ActivityCard />
      </div>
    </div>
  );
}

function Onboarding() {
  const { can } = useSession();
  const steps = [
    can('floor.edit') && { to: '/salon', label: 'Masalarınızı ekleyin' },
    can('menu.write') && { to: '/menu?yeni=1', label: 'Menünüzü oluşturun' },
    can('users.manage') && { to: '/ayarlar/kullanicilar', label: 'Ekibinizi davet edin' },
  ].filter((s): s is { to: string; label: string } => !!s);
  return (
    <Card aria-label="Başlangıç">
      <h2 className="text-xl font-bold">İşletmenizi birkaç adımda hazırlayın</h2>
      <p className="text-muted">{steps.length ? 'Masalar ve menü hazır olunca ilk siparişi alabilirsiniz.' : 'Yöneticiniz salonu kurduğunda canlı servis burada görünür.'}</p>
      {!!steps.length && (
        <ol className="mt-3 flex flex-wrap gap-2">
          {steps.map((s, i) => <li key={s.to}><Link to={s.to} className={buttonStyles({ variant: i ? 'secondary' : 'primary' })}>{i + 1}. {s.label}</Link></li>)}
        </ol>
      )}
    </Card>
  );
}

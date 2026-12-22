import type { Activity } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Inbox } from 'lucide-react';
import { actionLabel } from '../../lib/actions';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { Avatar, EmptyState, ErrorState, IconButton, Popover, Skeleton } from '../../ui';

function Feed() {
  const q = useQuery({ queryKey: qk.activity(), queryFn: () => api.get<{ data: Activity[] }>('/activity', { limit: 8 }) });
  if (q.isPending) return <Skeleton className="m-4 h-20" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data.data.length) return <EmptyState icon={Inbox} title="Henüz etkinlik yok" description="Ekibin yaptıkları burada listelenir." />;
  return (
    <ul className="divide-y divide-line px-4">
      {q.data.data.map((a) => {
        const who = a.actorName ?? (a.actorType === 'platform' ? 'Sofra' : 'Sistem');
        return (
          <li key={a.id} className="flex gap-3 py-3">
            <Avatar name={who} />
            <div className="min-w-0">
              <p><span className="font-bold">{who}</span> · {actionLabel(a.action)}</p>
              <p className="text-13 text-muted">{formatDateTime(a.createdAt)}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function ActivityFeed() {
  return (
    <Popover
      label="Son etkinlik"
      trigger={
        <IconButton label="Son etkinlik" variant="secondary">
          <Inbox className="size-5" />
        </IconButton>
      }
    >
      <h2 className="border-b border-line px-4 py-3 text-base font-bold">Son etkinlik</h2>
      <Feed />
    </Popover>
  );
}

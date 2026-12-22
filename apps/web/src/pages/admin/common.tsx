import type { PlatformAdmin, SubscriptionStatus } from '@sofra/shared';
import { Ban, CircleCheck, CircleDashed, Clock, Lock, TriangleAlert } from 'lucide-react';
import { api } from '../../lib/api';
import { SUBSCRIPTION_LABELS } from '../../lib/labels';
import { qk } from '../../lib/queryKeys';
import { Chip, type Tone } from '../../ui';

export const adminMeQuery = {
  queryKey: qk.platform('me'),
  queryFn: () => api.get<PlatformAdmin>('/platform/me'),
  retry: false,
  staleTime: 60_000,
};

const STATUS: Record<SubscriptionStatus, [Tone, typeof Clock]> = {
  trialing: ['new', CircleDashed], active: ['ready', CircleCheck], past_due: ['preparing', Clock],
  read_only: ['preparing', Lock], suspended: ['late', TriangleAlert], cancelled: ['neutral', Ban],
};
export function StatusChip({ status }: { status: SubscriptionStatus }) {
  const [tone, Icon] = STATUS[status];
  return <Chip tone={tone} icon={Icon}>{SUBSCRIPTION_LABELS[status]}</Chip>;
}


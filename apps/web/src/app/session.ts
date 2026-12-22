import { can as roleCan, type MeResponse, type Permission, type PlanFeature } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, useMemo } from 'react';
import { api } from '../lib/api';
import { qk } from '../lib/queryKeys';

export const meQuery = {
  queryKey: qk.me,
  queryFn: ({ signal }: { signal: AbortSignal }) => api.get<MeResponse>('/me', undefined, signal),
};

/** Tam erişim yoksa (bant/askı) aralıklı yoklanır: askıda SSE kapalıdır. */
export const useMe = () =>
  useQuery({
    ...meQuery,
    refetchInterval: (q) => {
      const access = q.state.data?.subscription.access;
      return access === 'none' ? 15_000 : access === 'read_only' ? 60_000 : false;
    },
  });

export interface Session extends MeResponse {
  /** Rol izni. */
  can: (permission: Permission) => boolean;
  /** Rol izni VE abonelik yazmaya açık. Yazma düğmeleri bunu kullanır. */
  canWrite: (permission: Permission) => boolean;
  hasFeature: (feature: PlanFeature) => boolean;
}

export const SessionContext = createContext<Session | null>(null);

export function toSession(me: MeResponse): Session {
  const can = (p: Permission) => roleCan(me.user.role, p);
  return {
    ...me,
    can,
    canWrite: (p) => me.subscription.access === 'full' && can(p),
    hasFeature: (f) => me.subscription.features.includes(f),
  };
}

export const useSessionValue = (me: MeResponse) => useMemo(() => toSession(me), [me]);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession yalnızca kiracı kabuğunda kullanılır.');
  return session;
}

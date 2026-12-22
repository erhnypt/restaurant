import type { SalesReport } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryKeys';
import type { Shift } from './types';

export const useShiftWeek = (from: string, to: string) =>
  useQuery({ queryKey: qk.shifts(from), queryFn: () => api.get<{ data: Shift[] }>('/shifts', { from, to }) });

export function useSales(from: string, to: string) {
  const { can } = useSession();
  return useQuery({
    queryKey: qk.reports('sales', from, to),
    queryFn: () => api.get<SalesReport>('/reports/sales', { from, to }),
    enabled: can('reports.read'),
  });
}

/** Kalan süreler ve "şu ana dek" tutarları için 30 sn'de bir yenilenen an. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

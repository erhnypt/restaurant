import type { OrderBoardResponse, OrderStatus } from '@sofra/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryKeys';

export const boardKey = qk.orders('board');

/** Durum değiştirme: pano hemen güncellenir, sunucu reddederse eski haline döner (hata bildirimi otomatik). */
export function useStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; to: OrderStatus; restock?: boolean; reason?: string }) => {
      const { id, ...body } = v;
      return api.post(`/orders/${id}/status`, body);
    },
    onMutate: async (v) => {
      await client.cancelQueries({ queryKey: boardKey });
      const before = client.getQueryData<OrderBoardResponse>(boardKey);
      client.setQueryData<OrderBoardResponse>(boardKey, (d) => d && {
        ...d,
        data: v.to === 'cancelled' ? d.data.filter((o) => o.id !== v.id) : d.data.map((o) => (o.id === v.id ? { ...o, status: v.to } : o)),
      });
      // Yalnızca bu fişin eski hali saklanır: eşzamanlı başka taşımalar geri alınmaz.
      return { previous: before?.data.find((o) => o.id === v.id) };
    },
    onError: (_err, v, ctx) => {
      const previous = ctx?.previous;
      if (!previous) return;
      client.setQueryData<OrderBoardResponse>(boardKey, (d) => d && {
        ...d,
        data: d.data.some((o) => o.id === v.id) ? d.data.map((o) => (o.id === v.id ? previous : o)) : [...d.data, previous],
      });
    },
    onSettled: () => Promise.all([qk.orders(), qk.checks(), qk.floor()].map((queryKey) => client.invalidateQueries({ queryKey }))),
  });
}

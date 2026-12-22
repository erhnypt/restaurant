import { useMutation, useQueryClient, type QueryKey, type UseMutationResult } from '@tanstack/react-query';
import { useRef } from 'react';
import { toast } from 'sonner';
import { ApiError } from './api';
import { isTransient } from './queryClient';
import { uuid } from './uuid';

export interface ApiMutationOptions<V, R> {
  mutationFn: (vars: V, ctx: { idempotencyKey: string }) => Promise<R>;
  /** Idempotency-Key isteyen uçlar: ağ/5xx hatasında aynı anahtarla yeniden dener. */
  idempotent?: boolean;
  invalidate?: QueryKey[];
  successMessage?: string;
  /** true: hata bildirimi gösterilmez (form kendi gösterir). */
  silent?: boolean;
  onSuccess?: (data: R, vars: V) => void;
}

export function useApiMutation<V = void, R = unknown>(o: ApiMutationOptions<V, R>): UseMutationResult<R, Error, V> {
  const client = useQueryClient();
  // Aynı yük için sonucu bilinmeyen (ağ/5xx) deneme varsa anahtar korunur.
  const keys = useRef(new Map<string, string>());
  return useMutation<R, Error, V>({
    meta: { silent: o.silent },
    retry: (count, err) => !!o.idempotent && isTransient(err) && count < 2,
    mutationFn: async (vars) => {
      const signature = JSON.stringify(vars ?? null);
      const idempotencyKey = keys.current.get(signature) ?? uuid();
      keys.current.set(signature, idempotencyKey);
      try {
        const result = await o.mutationFn(vars, { idempotencyKey });
        keys.current.delete(signature);
        return result;
      } catch (err) {
        if (err instanceof ApiError && !isTransient(err)) keys.current.delete(signature);
        throw err;
      }
    },
    onSuccess: async (data, vars) => {
      if (o.successMessage) toast.success(o.successMessage);
      o.onSuccess?.(data, vars);
      await Promise.all((o.invalidate ?? []).map((queryKey) => client.invalidateQueries({ queryKey })));
    },
  });
}

import { MutationCache, QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from './api';

export const isTransient = (err: unknown) => err instanceof ApiError && (err.status === 0 || err.status >= 500);

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const first = Array.isArray(err.details) ? (err.details[0] as { message?: string } | undefined)?.message : undefined;
    return err.code === 'VALIDATION_ERROR' && first ? `${err.message} ${first}` : err.message;
  }
  return 'Beklenmeyen bir hata oluştu.';
}

export const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onError: (err, _vars, _ctx, mutation) => {
      if (!mutation.meta?.silent) toast.error(errorMessage(err));
    },
  }),
  defaultOptions: {
    // Çevrimdışıyken istek beklemeye alınmasın: hemen denensin ve kullanıcı hatayı görsün.
    mutations: { networkMode: 'always' },
    queries: {
      staleTime: 15_000,
      retry: (count, err) => isTransient(err) && count < 2,
    },
  },
});

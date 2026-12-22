import { useInfiniteQuery, type QueryKey } from '@tanstack/react-query';
import { api, type QueryParams } from './api';

/** Keyset sayfalı liste (limit/cursor). */
export function usePaged<T>(key: QueryKey, path: string, query: QueryParams = {}) {
  const q = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => api.get<{ data: T[]; nextCursor?: string }>(path, { ...query, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor,
  });
  return { ...q, rows: q.data?.pages.flatMap((p) => p.data) ?? [] };
}


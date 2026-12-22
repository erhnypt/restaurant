import type { SofraEvent } from '@sofra/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { ApiError, refreshSession } from './api';
import { TOPIC_ROOTS } from './queryKeys';

/**
 * Tek EventSource. Olay → ilgili sorgu kökleri tazelenir (100 ms'de birleştirilir).
 * Hata (401/402 kalıcı kapanış dahil) → refresh → yeniden bağlan → tüm etkin sorgular tazelenir.
 */
export function useServerEvents(enabled: boolean): void {
  const client = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let flush: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let attempt = 0;
    let missed = false;
    const dirty = new Set<string>();

    const mark = (roots: readonly string[]) => {
      roots.forEach((r) => dirty.add(r));
      flush ??= setTimeout(() => {
        flush = undefined;
        const set = new Set(dirty);
        dirty.clear();
        void client.invalidateQueries({ predicate: (q) => set.has(String(q.queryKey[0])) });
      }, 100);
    };

    const connect = () => {
      if (stopped) return;
      source = new EventSource('/api/v1/events');
      source.onopen = () => {
        attempt = 0;
        if (missed) void client.invalidateQueries();
        missed = false;
      };
      source.onmessage = (e: MessageEvent<string>) => {
        const event = JSON.parse(e.data) as SofraEvent;
        mark(TOPIC_ROOTS[event.topic] ?? []);
      };
      source.onerror = () => {
        source?.close();
        missed = true;
        const delay = Math.min(30_000, 500 * 2 ** attempt++);
        timer = setTimeout(() => void reconnect(), delay);
      };
    };

    const reconnect = async () => {
      try {
        await refreshSession();
      } catch (err) {
        // Oturum bitti: /me 401 alır ve giriş ekranına döner. Ağ hatasında denemeye devam.
        if (err instanceof ApiError && err.status === 401) return void client.invalidateQueries({ queryKey: ['me'] });
      }
      connect();
    };

    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(flush);
      source?.close();
    };
  }, [enabled, client]);
}

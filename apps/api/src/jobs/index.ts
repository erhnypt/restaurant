import type { App } from '../types';

/**
 * P3 doldurur: saatlik `setInterval` + `pg_try_advisory_lock`. server.ts dinlemeden önce çağırır;
 * dönen fonksiyon kapanışta çalışır. Testlerde otomatik başlamaz.
 */
export function startJobs(_app: App): () => Promise<void> {
  return async () => {};
}

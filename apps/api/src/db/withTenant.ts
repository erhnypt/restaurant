import { sql } from 'drizzle-orm';
import { getPools, type Tx } from './pools';

export type { Tx };

/**
 * Kiracı kodunun DB'ye tek erişim yolu: transaction açar, RLS bağlamını kurar.
 * `fn` hata fırlatırsa geri alınır.
 */
export function withTenant<T>(tenantId: string, userId: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return getPools().app.db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.tenant_id', ${tenantId}, true), set_config('app.user_id', ${userId ?? ''}, true)`,
    );
    return fn(tx);
  });
}

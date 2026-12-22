import { getPools, type Tx } from './pools';

export type { Tx };

/** sofra_platform rolü. Yalnızca kayıt, platform paneli, abonelik işi ve eklentiler içindir. */
export function withPlatform<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return getPools().platform.db.transaction(fn);
}

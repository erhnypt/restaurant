export const ORDER_STATUSES = ['new', 'preparing', 'ready', 'served', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

const FORWARD: Partial<Record<OrderStatus, OrderStatus>> = { new: 'preparing', preparing: 'ready', ready: 'served' };
const BACKWARD: Partial<Record<OrderStatus, OrderStatus>> = { preparing: 'new', ready: 'preparing', served: 'ready' };

/** İleri adım tek tek; adisyon açıkken bir adım geri; iptal new/preparing/ready'den. */
export function canTransitionOrder(from: OrderStatus, to: OrderStatus, opts: { checkOpen: boolean }): boolean {
  if (!opts.checkOpen) {
    // Kapalı adisyonda fişlerin tümü served/cancelled'dır; değişiklik yok.
    return false;
  }
  if (to === 'cancelled') return from === 'new' || from === 'preparing' || from === 'ready';
  return FORWARD[from] === to || BACKWARD[from] === to;
}

/** Kalem ekleme/silme yalnızca `new` iken. */
export function canEditOrderItems(status: OrderStatus): boolean {
  return status === 'new';
}

export type StockEffect = 'deduct' | 'reverse' | 'none';

/**
 * İlk new→preparing stoğu düşer; preparing→new geri alır. Preparing sonrası iptal
 * yalnızca `restock` istenirse geri verir.
 */
export function orderStockEffect(
  from: OrderStatus,
  to: OrderStatus,
  opts: { stockDeducted: boolean; restock?: boolean },
): StockEffect {
  if (from === 'new' && to === 'preparing') return opts.stockDeducted ? 'none' : 'deduct';
  if (!opts.stockDeducted) return 'none';
  if (from === 'preparing' && to === 'new') return 'reverse';
  if (to === 'cancelled') return opts.restock ? 'reverse' : 'none';
  return 'none';
}

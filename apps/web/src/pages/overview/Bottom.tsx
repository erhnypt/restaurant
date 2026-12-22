import type { Activity, Ingredient, MenuCategory, Overview, Product, PurchaseOrder } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Armchair, BookOpen, CalendarDays, CircleCheck, Package, ReceiptText, Truck, Users, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { useSession } from '../../app/session';
import { actionLabel } from '../../lib/actions';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatDayMonth, formatNumber } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { Avatar, buttonStyles, Card, CardTitle, ProgressBar, RankRow } from '../../ui';
import { useNow } from '../kitchen/Ticket';
import { money } from './LiveService';

export function BestSellers({ data }: { data: Overview }) {
  const { can } = useSession();
  const enabled = can('menu.read') && data.topProducts.length > 0;
  const products = useQuery({ queryKey: qk.menu('products'), queryFn: () => api.get<{ data: Product[] }>('/menu/products'), enabled });
  const categories = useQuery({ queryKey: qk.menu('categories'), queryFn: () => api.get<{ data: MenuCategory[] }>('/menu/categories'), enabled });
  const category = (productId: string) => {
    const id = products.data?.data.find((p) => p.id === productId)?.categoryId;
    return categories.data?.data.find((c) => c.id === id)?.name;
  };
  const max = Math.max(1, ...data.topProducts.map((p) => p.qty));
  return (
    <Card aria-label="En çok satanlar">
      <CardTitle action={can('menu.read') && <Link to="/menu" className={buttonStyles({ variant: 'secondary' })}>Menü</Link>}>Bugün çok satanlar</CardTitle>
      {!data.topProducts.length ? <p className="text-muted">Bugün henüz satış yok.</p> : (
        <ol className="space-y-1">
          {data.topProducts.slice(0, 5).map((p, i) => (
            <li key={p.productId}>
              <RankRow rank={i + 1} title={p.name} value={`${p.qty} adet`} amount={p.qty} max={max} sub={[money(p.revenue), category(p.productId)].filter(Boolean).join(' · ')} />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export function RunningLow() {
  const { can, hasFeature } = useSession();
  const enabled = can('inventory.read') && hasFeature('inventory');
  const low = useQuery({ queryKey: qk.inventory('below-par'), queryFn: () => api.get<{ data: Ingredient[] }>('/inventory/ingredients', { belowPar: true }), enabled });
  const orders = useQuery({ queryKey: qk.purchaseOrders('ordered'), queryFn: () => api.get<{ data: PurchaseOrder[] }>('/purchase-orders', { status: 'ordered' }), enabled });
  if (!enabled) return null;
  const onOrder = new Set(orders.data?.data.flatMap((o) => o.items.map((i) => i.ingredientId)));
  const all = [...(low.data?.data ?? [])].sort((a, b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity) || a.onHand / (a.parLevel || 1) - b.onHand / (b.parLevel || 1));
  return (
    <Card aria-label="Azalan stok">
      <CardTitle meta={all.length ? `${all.length} par altında` : undefined} to="/stok" toLabel="Stoğu aç">Azalan stok</CardTitle>
      {!all.length ? (
        low.isPending ? null : <p className="flex items-center gap-2 text-muted"><CircleCheck aria-hidden className="size-4 text-status-ready" />Par altında malzeme yok.</p>
      ) : (
        <ul className="divide-y divide-line">
          {all.slice(0, 5).map((s) => {
            const today = s.daysLeft !== null && s.daysLeft < 1;
            const left = s.daysLeft === null ? null : today ? 'Bugün biter' : `~${Math.round(s.daysLeft)} gün kaldı`;
            return (
              <li key={s.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-base font-semibold">{s.name}</span>
                    <span className="num shrink-0 text-13 text-muted">{formatNumber(s.onHand)} / {formatNumber(s.parLevel)} {s.unit}</span>
                  </p>
                  <ProgressBar className="my-1.5" value={Math.max(0, s.onHand)} max={s.parLevel || 1} tone={s.onHand < s.parLevel / 2 ? 'peach' : 'butter'} label={`${s.name} stok düzeyi`} />
                  <p className="truncate text-13 text-muted">
                    {left && <span className={cn(today && 'font-bold text-danger')}>{left}</span>}
                    {left && s.supplierName && ' · '}{s.supplierName}
                  </p>
                </div>
                <div className="flex w-[74px] shrink-0 justify-end">
                  {onOrder.has(s.id) ? (
                    <span className="flex items-center gap-1.5 text-13 font-bold text-status-ready"><Truck aria-hidden className="size-4" />Yolda</span>
                  ) : can('inventory.write') && (
                    <Link to="/stok?sekme=satin-alma" aria-label={`${s.name} için sipariş`} className={buttonStyles({ variant: 'secondary' })}>Sipariş</Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

const ENTITY: Record<string, LucideIcon> = {
  order: ReceiptText, check: ReceiptText, payment: ReceiptText, reservation: CalendarDays, table: Armchair, section: Armchair,
  product: BookOpen, category: BookOpen, ingredient: Package, purchase_order: Package, supplier: Package, shift: Users, staff: Users, user: Users, guest: Users,
};

function ago(iso: string, now: number): string {
  const min = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  if (min < 1) return 'az önce';
  if (min < 60) return `${min} dk önce`;
  return min < 1440 ? `${Math.floor(min / 60)} sa önce` : formatDayMonth(iso);
}

export function ActivityCard() {
  const now = useNow(60_000);
  const feed = useQuery({ queryKey: qk.activity(), queryFn: () => api.get<{ data: Activity[] }>('/activity', { limit: 8 }) });
  return (
    <Card aria-label="Son etkinlik">
      <CardTitle>Son etkinlik</CardTitle>
      {!feed.data?.data.length ? <p className="text-muted">{feed.isError ? 'Etkinlik alınamadı.' : 'Henüz kayıt yok.'}</p> : (
        <ul className="divide-y divide-line">
          {feed.data.data.slice(0, 6).map((a) => {
            const who = a.actorName ?? 'Sistem';
            const Icon = ENTITY[a.entityType ?? ''] ?? CircleCheck;
            return (
              <li key={a.id} className="flex gap-3 py-2.5">
                <Avatar name={who} className="size-7" />
                <div className="min-w-0 flex-1">
                  <p><b>{who.split(' ')[0]}</b> · {actionLabel(a.action)}</p>
                  <p className="text-13 text-muted">{ago(a.createdAt, now)}</p>
                </div>
                <Icon aria-hidden className="mt-0.5 size-3.5 shrink-0 text-muted" />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

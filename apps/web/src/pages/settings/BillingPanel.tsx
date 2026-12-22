import type { SubscriptionResponse } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import { SUBSCRIPTION_LABELS } from '../../lib/labels';
import { qk } from '../../lib/queryKeys';
import { Card, CardTitle, ErrorState, IconButton, PageSkeleton } from '../../ui';

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-4 py-1.5">
    <dt className="text-muted">{label}</dt>
    <dd className="num text-right font-semibold break-all">{children}</dd>
  </div>
);

/** Plan, kullanım, açık fatura ve havale bilgisi. Askı ekranında da kullanılır. */
export function BillingPanel() {
  const { subscription: live } = useSession();
  const q = useQuery({
    queryKey: qk.subscription('current'),
    queryFn: () => api.get<SubscriptionResponse>('/subscription'),
    refetchInterval: live.access === 'none' ? 15_000 : false,
  });
  if (q.isPending) return <PageSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const { subscription: s, priceMonthly, usage, openInvoice, paymentInfo } = q.data;
  const limit = (used: number, max: number | null) => `${used} / ${max ?? 'sınırsız'}`;
  return (
    <div className="space-y-4">
      <Card>
        <CardTitle>Plan</CardTitle>
        <dl>
          <Row label="Plan">{s.planName}</Row>
          <Row label="Aylık ücret">{formatMoney(priceMonthly)} + KDV</Row>
          <Row label="Durum">{SUBSCRIPTION_LABELS[s.status]}</Row>
          <Row label={s.isTrial ? 'Deneme bitişi' : 'Ödenmiş dönem sonu'}>{formatDate(s.paidThrough)}</Row>
          <Row label="Kullanıcı">{limit(usage.users, s.maxUsers)}</Row>
          <Row label="Masa">{limit(usage.tables, s.maxTables)}</Row>
        </dl>
      </Card>
      <Card>
        <CardTitle>Ödeme</CardTitle>
        {openInvoice ? (
          <dl className="mb-4">
            <Row label="Açık fatura">{openInvoice.number}</Row>
            <Row label="Ödenecek tutar (KDV dahil)">{formatMoney(openInvoice.total)}</Row>
            <Row label="Son ödeme">{formatDate(openInvoice.dueAt)}</Row>
          </dl>
        ) : (
          <p className="mb-4 text-muted">Şu anda açık fatura yok.</p>
        )}
        {paymentInfo ? (
          <div className="rounded-control border border-line bg-surface-2 p-3">
            <p className="mb-1 font-bold">Havale / EFT bilgileri</p>
            <dl>
              <Row label="Alıcı">{paymentInfo.accountName}</Row>
              <Row label="Banka">{paymentInfo.bankName}</Row>
              <Row label="IBAN">
                <span className="inline-flex items-center gap-1">
                  {paymentInfo.iban}
                  <IconButton label="IBAN kopyala" onClick={() => void navigator.clipboard?.writeText(paymentInfo.iban).then(() => toast.success('IBAN kopyalandı.'))}>
                    <Copy className="size-4" />
                  </IconButton>
                </span>
              </Row>
            </dl>
            {openInvoice && <p className="mt-1 text-13 text-muted">Açıklamaya {openInvoice.number} yazın.</p>}
          </div>
        ) : (
          <p className="text-muted">Ödeme bilgileri için Sofra ile iletişime geçin.</p>
        )}
      </Card>
    </div>
  );
}

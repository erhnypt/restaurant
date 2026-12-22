import type { Plan, PlatformTenantDetail, ResetLink } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Copy } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import { surfaceUrl, type HostInfo } from '../../lib/host';
import { METHOD_LABELS } from '../../lib/labels';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import {
  Button, Card, CardTitle, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, IconButton, Input, PageSkeleton, Select, Table, Textarea,
} from '../../ui';
import { StatusChip } from './common';
import { InvoiceActions } from './InvoiceActions';
import { InvoiceStatus } from '../../ui';

type Action = 'plan' | 'suspend' | 'unsuspend' | 'trial' | 'reset' | 'cancel' | null;

export function TenantDetailPage({ host }: { host: HostInfo }) {
  const { id } = useParams();
  const q = useQuery({ queryKey: qk.platform('tenant', id), queryFn: () => api.get<PlatformTenantDetail>(`/platform/tenants/${id}`) });
  const plans = useQuery({ queryKey: qk.platform('plans'), queryFn: () => api.get<{ data: Plan[] }>('/platform/plans') });
  const [action, setAction] = useState<Action>(null);
  const [reason, setReason] = useState('');
  const [days, setDays] = useState('14');
  const [planId, setPlanId] = useState('');
  const [link, setLink] = useState<ResetLink>();

  const run = useApiMutation({
    successMessage: 'Kaydedildi.',
    invalidate: [qk.platform()],
    mutationFn: ({ method, path, body }: { method: 'post' | 'patch'; path: string; body?: unknown }) =>
      api[method](`/platform/tenants/${id}${path}`, body),
    onSuccess: (data, vars) => {
      if (vars.path === '/reset-owner') setLink(data as ResetLink);
      setAction(null);
    },
  });
  const post = (path: string, body?: unknown) => run.mutate({ method: 'post', path, body });

  if (q.isPending) return <PageSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const d = q.data;
  const t = d.tenant;
  const sub = d.subscription;
  const close = (v: boolean) => !v && setAction(null);
  const suspended = !!d.suspendReason;
  const planName = (pid: string) => plans.data?.data.find((p) => p.id === pid)?.name;

  return (
    <div className="space-y-4">
      <Link to="/isletmeler" className="inline-flex min-h-11 items-center gap-2 font-semibold"><ArrowLeft className="size-4" />İşletmeler</Link>
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-2xl font-bold">{t.name}</h2>
            <a className="break-all underline" href={surfaceUrl(host.baseDomain, t.slug)} target="_blank" rel="noreferrer">{t.slug}.{host.baseDomain}</a>
          </div>
          <StatusChip status={t.status} />
        </div>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Info label="Plan" value={`${t.planName} · ${formatMoney(d.priceMonthly)}/ay`} />
          <Info label={t.isTrial ? 'Deneme bitişi' : 'Ödenmiş dönem sonu'} value={formatDate(t.paidThrough)} />
          <Info label="Sahip" value={d.owner ? `${d.owner.name} · ${d.owner.email}` : '—'} />
          <Info label="Telefon" value={d.phone ?? '—'} />
          <Info label="Kullanıcı" value={String(d.userCount)} />
          <Info label="Kayıt" value={formatDate(t.createdAt)} />
          {d.suspendReason && <Info label="Askı gerekçesi" value={d.suspendReason} />}
          {sub.cancelAtPeriodEnd && <Info label="İptal" value="Dönem sonunda iptal edilecek" />}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
          <Button onClick={() => setAction('plan')}>Plan değiştir</Button>
          {t.isTrial && <Button onClick={() => setAction('trial')}>Denemeyi uzat</Button>}
          <Button onClick={() => setAction('reset')}>Sahip şifre bağlantısı</Button>
          <Button onClick={() => setAction('cancel')}>{sub.cancelAtPeriodEnd ? 'İptali geri al' : 'Dönem sonunda iptal'}</Button>
          {suspended ? (
            <Button variant="primary" onClick={() => setAction('unsuspend')}>Askıyı kaldır</Button>
          ) : (
            <Button variant="dangerOutline" onClick={() => setAction('suspend')}>Askıya al</Button>
          )}
        </div>
      </Card>

      {link && (
        <Card>
          <CardTitle>Şifre belirleme bağlantısı</CardTitle>
          <p className="mb-2 text-muted">{formatDate(link.expiresAt)} tarihine kadar, tek kullanımlık. İşletme sahibine güvenli bir kanaldan iletin.</p>
          <div className="flex gap-2">
            <Input readOnly aria-label="Şifre bağlantısı" value={link.resetUrl} onFocus={(e) => e.target.select()} />
            <IconButton variant="secondary" label="Kopyala" onClick={() => void navigator.clipboard?.writeText(link.resetUrl).then(() => toast.success('Kopyalandı.'))}>
              <Copy className="size-4" />
            </IconButton>
          </div>
        </Card>
      )}

      <Card>
        <CardTitle>Faturalar</CardTitle>
        {d.invoices.length ? (
          <Table
            caption="Faturalar"
            rows={d.invoices}
            rowKey={(i) => i.id}
            columns={[
              { header: 'Fatura', primary: true, cell: (i) => <span className="num font-semibold">{i.number}</span> },
              { header: 'Durum', cell: (i) => <InvoiceStatus status={i.status} /> },
              { header: 'Dönem', cell: (i) => `${formatDate(i.periodStart)} – ${formatDate(i.periodEnd)}` },
              { header: 'Toplam', align: 'right', cell: (i) => formatMoney(i.total) },
              { header: 'İşlem', align: 'right', cell: (i) => <InvoiceActions invoice={i} /> },
            ]}
          />
        ) : (
          <EmptyState title="Henüz fatura yok" description="Fatura, dönem sonundan 7 gün önce açılır." />
        )}
      </Card>

      <Card>
        <CardTitle>Ödemeler</CardTitle>
        {d.payments.length ? (
          <Table
            caption="Ödemeler"
            rows={d.payments}
            rowKey={(p) => p.id}
            columns={[
              { header: 'Tarih', primary: true, cell: (p) => formatDate(p.paidAt) },
              { header: 'Yöntem', cell: (p) => METHOD_LABELS[p.method] },
              { header: 'Referans', cell: (p) => p.reference ?? '—' },
              { header: 'Tutar', align: 'right', cell: (p) => formatMoney(p.amount) },
            ]}
          />
        ) : (
          <EmptyState title="Ödeme kaydı yok" />
        )}
      </Card>

      <Dialog open={action === 'plan'} onOpenChange={close} title="Plan değiştir" footer={<Button variant="primary" loading={run.isPending} disabled={!planId} onClick={() => post('/change-plan', { planId })}>Kaydet</Button>}>
        <Field label="Yeni plan" hint={planId ? `${planName(planId)} planına geçilecek.` : `Mevcut: ${t.planName}`}>
          <Select value={planId} onChange={(e) => setPlanId(e.target.value)} placeholder="Plan seçin" options={(plans.data?.data ?? []).map((p) => ({ value: p.id, label: `${p.name} · ${formatMoney(p.priceMonthly)}` }))} />
        </Field>
      </Dialog>
      <Dialog open={action === 'trial'} onOpenChange={close} title="Denemeyi uzat" footer={<Button variant="primary" loading={run.isPending} disabled={!(Number(days) >= 1 && Number(days) <= 90)} onClick={() => post('/extend-trial', { days: Number(days) })}>Uzat</Button>}>
        <Field label="Gün" hint="1–90 arası.">
          <Input type="number" min={1} max={90} value={days} onChange={(e) => setDays(e.target.value)} />
        </Field>
      </Dialog>
      <Dialog open={action === 'suspend'} onOpenChange={close} title="İşletmeyi askıya al" description="Erişim hemen kapanır; veriler silinmez." footer={<Button variant="danger" loading={run.isPending} disabled={!reason.trim()} onClick={() => post('/suspend', { reason: reason.trim() })}>Askıya al</Button>}>
        <Field label="Gerekçe">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </Dialog>
      <ConfirmDialog open={action === 'unsuspend'} onOpenChange={close} title="Askı kaldırılsın mı?" description="Erişim abonelik durumuna göre yeniden açılır." confirmLabel="Askıyı kaldır" loading={run.isPending} onConfirm={() => post('/unsuspend')} />
      <ConfirmDialog open={action === 'reset'} onOpenChange={close} title="Şifre bağlantısı üretilsin mi?" description={`${d.owner?.email ?? 'İşletme sahibi'} için tek kullanımlık bağlantı üretilir.`} confirmLabel="Bağlantı üret" loading={run.isPending} onConfirm={() => post('/reset-owner')} />
      <ConfirmDialog
        open={action === 'cancel'}
        onOpenChange={close}
        title={sub.cancelAtPeriodEnd ? 'İptal geri alınsın mı?' : 'Dönem sonunda iptal edilsin mi?'}
        description={sub.cancelAtPeriodEnd ? 'Abonelik normal şekilde devam eder.' : 'Dönem sonundan sonra 30 gün salt okunur erişim kalır.'}
        confirmLabel="Onayla"
        danger={!sub.cancelAtPeriodEnd}
        loading={run.isPending}
        onConfirm={() => run.mutate({ method: 'patch', path: '', body: { cancelAtPeriodEnd: !sub.cancelAtPeriodEnd } })}
      />
    </div>
  );
}

const Info = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0">
    <dt className="text-13 text-muted">{label}</dt>
    <dd className="font-semibold break-words">{value}</dd>
  </div>
);

import { zodResolver } from '@hookform/resolvers/zod';
import {
  platformTenantCreateBody, slugify, type Plan, type PlatformTenantCreateBody, type PlatformTenantCreateResponse,
} from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Copy, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import { applyApiError } from '../../lib/form';
import { formatMoney } from '../../lib/format';
import { surfaceUrl, type HostInfo } from '../../lib/host';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { useSlugCheck } from '../../lib/useSlugCheck';
import { Button, buttonStyles, Field, FormError, IconButton, Input, NumberStepper, Select, Switch } from '../../ui';

/** Çekmece içeriği: form, ardından tek seferlik giriş bilgileri. Kapanınca geçici şifre bellekten atılır. */
export function NewTenant({ host }: { host: HostInfo }) {
  const create = useApiMutation({
    silent: true,
    invalidate: [qk.platform()],
    mutationFn: (body: PlatformTenantCreateBody) => api.post<PlatformTenantCreateResponse>('/platform/tenants', body),
  });
  const plans = useQuery({ queryKey: qk.platform('plans'), queryFn: () => api.get<{ data: Plan[] }>('/platform/plans') });
  const defaultDays = host.trialDays || 14;
  const form = useForm<PlatformTenantCreateBody>({
    resolver: zodResolver(platformTenantCreateBody),
    defaultValues: { businessName: '', slug: '', name: '', email: '', phone: '', planId: '', trialDays: host.trialDays },
  });
  const [slugEdited, setSlugEdited] = useState(false);
  const slug = useWatch({ control: form.control, name: 'slug' });
  const { available, problem } = useSlugCheck(slug);

  // Varsayılan plan herkese açık kayıtla aynı: "pro", yoksa ilk plan.
  useEffect(() => {
    const list = plans.data?.data;
    if (!list?.length || form.getValues('planId')) return;
    form.setValue('planId', (list.find((p) => p.code === 'pro') ?? list[0]!).id);
  }, [plans.data, form]);

  if (create.data) return <Credentials host={host} result={create.data} />;

  const { errors } = form.formState;
  const address = `${slug || 'isletme'}.${host.baseDomain}`;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit((body) => create.mutate(body, { onError: (e) => applyApiError(form, e, { SLUG_TAKEN: 'slug' }) }))}
    >
      <Field label="İşletme adı" error={errors.businessName?.message}>
        <Input autoComplete="off" {...form.register('businessName', {
          onChange: (e) => { if (!slugEdited) form.setValue('slug', slugify(e.target.value)); },
        })} />
      </Field>
      <Field
        label="İşletme adresi"
        error={errors.slug?.message ?? problem}
        hint={<span data-testid="slug-status">{available ? `${address} kullanılabilir` : address}</span>}
      >
        <Input autoCapitalize="none" autoComplete="off" spellCheck={false} {...form.register('slug', { onChange: () => setSlugEdited(true) })} />
      </Field>
      <Field label="Sahip adı soyadı" error={errors.name?.message}>
        <Input autoComplete="off" {...form.register('name')} />
      </Field>
      <Field label="Sahip e-postası" error={errors.email?.message}>
        <Input type="email" autoComplete="off" {...form.register('email')} />
      </Field>
      <Field label="Telefon" error={errors.phone && 'Geçerli bir telefon numarası girin.'}>
        <Input type="tel" autoComplete="off" placeholder="05xx xxx xx xx" {...form.register('phone')} />
      </Field>
      <Field label="Plan" error={errors.planId && 'Plan seçin.'}>
        <Select
          placeholder="Plan seçin"
          options={(plans.data?.data ?? []).map((p) => ({ value: p.id, label: `${p.name} · ${formatMoney(p.priceMonthly)}` }))}
          {...form.register('planId')}
        />
      </Field>
      <Controller
        control={form.control}
        name="trialDays"
        render={({ field }) => (
          <div className="space-y-2">
            <Switch
              label="Deneme süresi"
              description={field.value > 0 ? 'Ücretsiz dönem bitince ödeme beklenir.' : 'Denemesiz: ilk fatura hemen açılır.'}
              checked={field.value > 0}
              onCheckedChange={(on) => field.onChange(on ? defaultDays : 0)}
            />
            {field.value > 0 && <NumberStepper label="Deneme günü" min={1} max={90} value={field.value} onChange={field.onChange} />}
          </div>
        )}
      />
      <p className="text-13 text-muted">Sahip için geçici şifre üretilir ve kaydettikten sonra bir kez gösterilir.</p>
      <FormError>{errors.root?.message}</FormError>
      <Button type="submit" variant="primary" size="lg" className="w-full" loading={create.isPending} disabled={!!problem}>
        İşletmeyi aç
      </Button>
    </form>
  );
}

function Credentials({ host, result }: { host: HostInfo; result: PlatformTenantCreateResponse }) {
  const address = surfaceUrl(host.baseDomain, result.slug);
  return (
    <div className="space-y-4">
      <p role="alert" className="flex gap-2 rounded-control border border-danger px-3 py-2 text-13 font-semibold text-danger">
        <TriangleAlert aria-hidden className="size-4 shrink-0" />
        Geçici şifre yalnızca şimdi gösteriliyor. Pencereyi kapatmadan kopyalayıp sahibine güvenli bir kanaldan iletin.
      </p>
      <CopyRow label="İşletme adresi" value={address} />
      <CopyRow label="Sahip e-postası" value={result.email} />
      <CopyRow label="Geçici şifre" value={result.temporaryPassword} />
      <p className="text-13 text-muted">Sahip ilk girişte yeni bir şifre belirler.</p>
      <Link to={`/isletmeler/${result.id}`} className={buttonStyles({ className: 'w-full' })}>İşletme detayına git</Link>
    </div>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-end gap-2">
      <Field label={label} className="min-w-0 flex-1">
        <Input readOnly value={value} onFocus={(e) => e.target.select()} />
      </Field>
      <IconButton
        variant="secondary"
        label={`${label}: kopyala`}
        onClick={() => void navigator.clipboard?.writeText(value).then(() => toast.success('Kopyalandı.'))}
      >
        <Copy className="size-4" />
      </IconButton>
    </div>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { loginBody, type LoginBody, type publicTenantResponse, type SessionResponse } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Store } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import type { z } from 'zod';
import { hasSessionHint, setSessionHint } from '../../app/sessionHint';
import { meQuery } from '../../app/session';
import { api, ApiError } from '../../lib/api';
import { applyApiError } from '../../lib/form';
import { surfaceUrl, type HostInfo } from '../../lib/host';
import { qk } from '../../lib/queryKeys';
import { queryClient } from '../../lib/queryClient';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, buttonStyles, EmptyState, Field, FormError, Input } from '../../ui';
import { AuthLayout } from './AuthLayout';

type Tenant = z.infer<typeof publicTenantResponse>;
/** Yalnızca uygulama içi yol kabul edilir (açık yönlendirme yok). */
const safeNext = (next: string | null) => (next && /^\/(?![/\\])/.test(next) ? next : '/');

export function LoginPage({ host }: { host: HostInfo }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = safeNext(params.get('next'));
  const [hinted] = useState(hasSessionHint);
  const session = useQuery({ ...meQuery, enabled: hinted, retry: false });
  const tenant = useQuery({
    queryKey: qk.public('tenant', host.slug),
    queryFn: () => api.get<Tenant>(`/public/tenants/${host.slug}`),
    retry: false,
  });

  const form = useForm<LoginBody>({ resolver: zodResolver(loginBody), defaultValues: { email: params.get('email') ?? '', password: '' } });
  const login = useApiMutation({
    silent: true,
    mutationFn: (body: LoginBody) => api.post<SessionResponse>('/auth/login', body),
    onSuccess: (res) => {
      setSessionHint(true);
      queryClient.removeQueries({ queryKey: qk.me });
      void navigate(res.user.mustChangePassword ? '/sifre-degistir' : next, { replace: true });
    },
  });

  if (hinted && session.data && !login.isSuccess) return <Navigate to={next} replace />;
  if (tenant.error instanceof ApiError && tenant.error.code === 'TENANT_NOT_FOUND') {
    return (
      <AuthLayout title="İşletme bulunamadı">
        <EmptyState
          icon={Store}
          title={`“${host.slug}” adında bir işletme yok`}
          description="Adresi kontrol edin."
          action={<a className={buttonStyles({ variant: 'primary' })} href={surfaceUrl(host.baseDomain, null)}>Sofra ana sayfası</a>}
        />
      </AuthLayout>
    );
  }

  const { errors } = form.formState;
  return (
    <AuthLayout title="Giriş yap" subtitle={tenant.data ? `${tenant.data.name} hesabınıza giriş yapın.` : 'İşletme hesabınıza giriş yapın.'} brand={tenant.data?.name}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((body) => login.mutate(body, { onError: (e) => applyApiError(form, e) }))}
      >
        <Field label="E-posta" error={errors.email?.message}>
          <Input type="email" autoComplete="username" autoFocus={!params.get('email')} {...form.register('email')} />
        </Field>
        <Field label="Şifre" error={errors.password?.message}>
          <Input type="password" autoComplete="current-password" autoFocus={!!params.get('email')} {...form.register('password')} />
        </Field>
        <FormError>{errors.root?.message}</FormError>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={login.isPending}>Giriş yap</Button>
        <p className="text-13 text-muted">Şifrenizi unuttuysanız işletme sahibinden sıfırlama bağlantısı isteyin.</p>
      </form>
    </AuthLayout>
  );
}

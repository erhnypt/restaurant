import { zodResolver } from '@hookform/resolvers/zod';
import { platformLoginBody, type PlatformAdmin } from '@sofra/shared';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import type { z } from 'zod';
import { api } from '../../lib/api';
import { applyApiError } from '../../lib/form';
import { qk } from '../../lib/queryKeys';
import { queryClient } from '../../lib/queryClient';
import { useApiMutation } from '../../lib/useApiMutation';
import { AuthLayout } from '../auth/AuthLayout';
import { Button, Field, FormError, Input } from '../../ui';

type Values = z.input<typeof platformLoginBody>;

export function AdminLoginPage() {
  const navigate = useNavigate();
  const form = useForm<Values>({ resolver: zodResolver(platformLoginBody), defaultValues: { email: '', password: '' } });
  const login = useApiMutation({
    silent: true,
    mutationFn: (v: Values) => api.post<PlatformAdmin>('/platform/auth/login', v),
    onSuccess: (admin) => {
      queryClient.setQueryData(qk.platform('me'), admin);
      void navigate('/', { replace: true });
    },
  });
  const { errors } = form.formState;
  return (
    <AuthLayout title="Platform girişi" subtitle="Yalnızca Sofra yöneticileri." brand="Sofra Platform">
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => login.mutate(v, { onError: (e) => applyApiError(form, e) }))}>
        <Field label="E-posta" error={errors.email?.message}>
          <Input type="email" autoComplete="username" autoFocus {...form.register('email')} />
        </Field>
        <Field label="Şifre" error={errors.password?.message}>
          <Input type="password" autoComplete="current-password" {...form.register('password')} />
        </Field>
        <FormError>{errors.root?.message}</FormError>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={login.isPending}>Giriş yap</Button>
      </form>
    </AuthLayout>
  );
}

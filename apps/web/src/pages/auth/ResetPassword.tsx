import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { api } from '../../lib/api';
import { applyApiError } from '../../lib/form';
import type { HostInfo } from '../../lib/host';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, buttonStyles, Field, FormError, Input } from '../../ui';
import { AuthLayout } from './AuthLayout';
import { newPasswordFields, passwordsMatch } from './passwordSchema';

const schema = z.object(newPasswordFields).refine((v) => v.password === v.confirm, passwordsMatch);
type Values = z.infer<typeof schema>;

export function ResetPasswordPage(_: { host: HostInfo }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token');
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { password: '', confirm: '' } });
  const save = useApiMutation({
    silent: true,
    mutationFn: (v: Values) => api.post('/auth/reset-password', { token, password: v.password }),
    onSuccess: () => {
      toast.success('Şifreniz belirlendi. Giriş yapabilirsiniz.');
      void navigate('/giris', { replace: true });
    },
  });
  const { errors } = form.formState;

  if (!token) {
    return (
      <AuthLayout title="Bağlantı eksik" subtitle="Bu sayfa yalnızca size verilen şifre bağlantısıyla açılır.">
        <Link to="/giris" className={buttonStyles({ variant: 'primary' })}>Girişe dön</Link>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="Şifre belirle" subtitle="Hesabınız için yeni bir şifre seçin.">
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v, { onError: (e) => applyApiError(form, e) }))}>
        <Field label="Yeni şifre" hint="En az 10 karakter." error={errors.password?.message}>
          <Input type="password" autoComplete="new-password" {...form.register('password')} />
        </Field>
        <Field label="Yeni şifre (tekrar)" error={errors.confirm?.message}>
          <Input type="password" autoComplete="new-password" {...form.register('confirm')} />
        </Field>
        <FormError>{errors.root?.message}</FormError>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={save.isPending}>Şifreyi kaydet</Button>
      </form>
    </AuthLayout>
  );
}

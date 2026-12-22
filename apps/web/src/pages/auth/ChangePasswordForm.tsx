import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api } from '../../lib/api';
import { applyApiError } from '../../lib/form';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Field, FormError, Input } from '../../ui';
import { newPasswordFields, passwordsMatch } from './passwordSchema';

const schema = z
  .object({ currentPassword: z.string().min(1, 'Mevcut şifrenizi girin.'), ...newPasswordFields })
  .refine((v) => v.password === v.confirm, passwordsMatch);
type Values = z.infer<typeof schema>;

export function ChangePasswordForm({ currentLabel = 'Mevcut şifre' }: { currentLabel?: string }) {
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { currentPassword: '', password: '', confirm: '' } });
  const save = useApiMutation({
    silent: true,
    successMessage: 'Şifreniz değiştirildi.',
    invalidate: [qk.me],
    mutationFn: (v: Values) => api.post('/auth/change-password', { currentPassword: v.currentPassword, newPassword: v.password }),
    onSuccess: () => form.reset(),
  });
  const { errors } = form.formState;
  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v, { onError: (e) => applyApiError(form, e) }))}>
      <Field label={currentLabel} error={errors.currentPassword?.message}>
        <Input type="password" autoComplete="current-password" {...form.register('currentPassword')} />
      </Field>
      <Field label="Yeni şifre" hint="En az 10 karakter." error={errors.password?.message}>
        <Input type="password" autoComplete="new-password" {...form.register('password')} />
      </Field>
      <Field label="Yeni şifre (tekrar)" error={errors.confirm?.message}>
        <Input type="password" autoComplete="new-password" {...form.register('confirm')} />
      </Field>
      <FormError>{errors.root?.message}</FormError>
      <Button type="submit" variant="primary" size="lg" className="w-full" loading={save.isPending}>Şifreyi değiştir</Button>
    </form>
  );
}

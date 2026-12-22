import { zodResolver } from '@hookform/resolvers/zod';
import { checkSlug, signupBody, slugify, type SignupBody, type SignupResponse, type slugAvailableResponse } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router';
import type { z } from 'zod';
import { api } from '../../lib/api';
import { applyApiError } from '../../lib/form';
import type { HostInfo } from '../../lib/host';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, buttonStyles, Checkbox, Field, FormError, Input } from '../../ui';

type Availability = z.infer<typeof slugAvailableResponse>;
const PROBLEM = { invalid: '3–30 karakter: küçük harf, rakam ve tire.', reserved: 'Bu adres ayrılmış.', taken: 'Bu adres kullanımda.' };

export function SignupPage({ host }: { host: HostInfo }) {
  const form = useForm<SignupBody>({
    resolver: zodResolver(signupBody),
    defaultValues: { businessName: '', slug: '', name: '', email: '', phone: '', password: '', acceptTerms: false as unknown as true },
  });
  const [slugEdited, setSlugEdited] = useState(false);
  const slug = useWatch({ control: form.control, name: 'slug' });
  const [term, setTerm] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setTerm(slug), 300);
    return () => clearTimeout(id);
  }, [slug]);
  const availability = useQuery({
    queryKey: qk.public('slug', term),
    queryFn: ({ signal }) => api.get<Availability>('/public/slug-available', { slug: term }, signal),
    enabled: term.length >= 3 && checkSlug(term) === null,
  });
  const signup = useApiMutation({
    silent: true,
    mutationFn: (body: SignupBody) => api.post<SignupResponse>('/public/signup', body),
  });

  const { errors } = form.formState;
  const current = slug === term ? availability.data : undefined;
  const localProblem = slug.length >= 3 ? checkSlug(slug) : null;
  const problem = localProblem ?? (current && !current.available ? (current.reason ?? 'taken') : null);
  const address = `${slug || 'isletmeniz'}.${host.baseDomain}`;

  if (signup.data) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-card border border-line bg-surface p-6">
          <h1 className="text-2xl font-bold">Hesabınız hazır</h1>
          <p className="mt-2 text-muted">İşletme adresiniz aşağıda. Kaydedin; ekibiniz de buradan giriş yapacak.</p>
          <p className="mt-3 font-display text-xl font-bold break-all">{signup.data.slug}.{host.baseDomain}</p>
          <a className={buttonStyles({ variant: 'primary', size: 'lg', className: 'mt-5 w-full' })} href={signup.data.loginUrl}>Giriş sayfasına git</a>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <h1 className="text-2xl font-bold">İşletmenizi açın</h1>
      <p className="mt-1 mb-5 text-muted">{host.trialDays} gün ücretsiz. Kart bilgisi istenmez.</p>
      <form
        noValidate
        className="space-y-4 rounded-card border border-line bg-surface p-5"
        onSubmit={form.handleSubmit((body) => signup.mutate(body, { onError: (e) => applyApiError(form, e, { SLUG_TAKEN: 'slug', EMAIL_TAKEN: 'email' }) }))}
      >
        <Field label="İşletme adı" error={errors.businessName?.message}>
          <Input autoComplete="organization" {...form.register('businessName', {
            onChange: (e) => { if (!slugEdited) form.setValue('slug', slugify(e.target.value)); },
          })} />
        </Field>
        <Field
          label="İşletme adresi"
          error={errors.slug?.message ?? (problem ? PROBLEM[problem] : undefined)}
          hint={<span data-testid="slug-status">{current?.available ? `${address} kullanılabilir` : address}</span>}
        >
          <Input autoCapitalize="none" spellCheck={false} {...form.register('slug', { onChange: () => setSlugEdited(true) })} />
        </Field>
        <Field label="Adınız soyadınız" error={errors.name?.message}>
          <Input autoComplete="name" {...form.register('name')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="E-posta" error={errors.email?.message}>
            <Input type="email" autoComplete="email" {...form.register('email')} />
          </Field>
          <Field label="Telefon" error={errors.phone && 'Geçerli bir telefon numarası girin.'}>
            <Input type="tel" autoComplete="tel" placeholder="05xx xxx xx xx" {...form.register('phone')} />
          </Field>
        </div>
        <Field label="Şifre" hint="En az 10 karakter." error={errors.password?.message}>
          <Input type="password" autoComplete="new-password" {...form.register('password')} />
        </Field>
        <Controller
          control={form.control}
          name="acceptTerms"
          render={({ field, fieldState }) => (
            <div>
              <Checkbox checked={field.value === true} onCheckedChange={field.onChange} invalid={!!fieldState.error}>
                <Link to="/kosullar" target="_blank" className="underline">Kullanım koşullarını ve veri işleme sözleşmesini</Link> kabul ediyorum.
              </Checkbox>
              {fieldState.error && <p className="text-13 font-medium text-danger">Devam etmek için onay gerekli.</p>}
            </div>
          )}
        />
        <p className="text-13 text-muted">Kişisel verilerin işlenmesi için <Link to="/kvkk" target="_blank" className="underline">aydınlatma metni</Link>.</p>
        <FormError>{errors.root?.message}</FormError>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={signup.isPending} disabled={!!problem}>Hesabı oluştur</Button>
      </form>
    </div>
  );
}

import { SLUG_PATTERN, slugify } from '@sofra/shared';
import { useState, type FormEvent } from 'react';
import { surfaceUrl, type HostInfo } from '../../lib/host';
import { Button, Field, Input } from '../../ui';

export function FindTenantPage({ host }: { host: HostInfo }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string>();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const slug = slugify(value);
    if (!SLUG_PATTERN.test(slug)) return setError('İşletme kodunu girin.');
    window.location.assign(surfaceUrl(host.baseDomain, slug, '/giris'));
  };
  return (
    <div className="mx-auto max-w-[440px] px-4 py-12">
      <div className="glass rounded-card p-5 sm:p-7">
      <h1 className="text-2xl font-bold">İşletmenize giriş</h1>
      <p className="mt-1 mb-5 text-muted">İşletme kodunuz, adresinizin ilk bölümüdür.</p>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="İşletme kodu" error={error} hint={`${slugify(value) || 'isletmeniz'}.${host.baseDomain}`}>
          <Input value={value} onChange={(e) => setValue(e.target.value)} autoCapitalize="none" autoFocus />
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full">Devam et</Button>
      </form>
      </div>
    </div>
  );
}

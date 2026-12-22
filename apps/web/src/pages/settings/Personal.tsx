import { Monitor, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { useLogout } from '../../app/useLogout';
import { api } from '../../lib/api';
import { setTheme, useTheme, type ThemeChoice } from '../../lib/theme';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Card, CardTitle, ConfirmDialog, SegmentedControl } from '../../ui';
import { ChangePasswordForm } from '../auth/ChangePasswordForm';

export function Appearance() {
  const theme = useTheme();
  return (
    <Card>
      <CardTitle>Tema</CardTitle>
      <SegmentedControl
        label="Tema"
        value={theme}
        onValueChange={(v) => setTheme(v as ThemeChoice)}
        options={[
          { value: 'light', label: <span className="inline-flex items-center gap-2"><Sun aria-hidden className="size-4" />Açık</span> },
          { value: 'dark', label: <span className="inline-flex items-center gap-2"><Moon aria-hidden className="size-4" />Koyu</span> },
          { value: 'system', label: <span className="inline-flex items-center gap-2"><Monitor aria-hidden className="size-4" />Sistem</span> },
        ]}
      />
      <p className="mt-2 text-13 text-muted">Bu tercih yalnızca bu cihazda saklanır.</p>
    </Card>
  );
}

export function Account() {
  const logout = useLogout();
  const [confirm, setConfirm] = useState(false);
  const all = useApiMutation({
    mutationFn: () => api.post('/auth/logout-all'),
    onSuccess: () => logout.mutate(),
  });
  return (
    <div className="space-y-4">
      <Card>
        <CardTitle>Şifre değiştir</CardTitle>
        <div className="max-w-sm"><ChangePasswordForm /></div>
      </Card>
      <Card>
        <CardTitle>Oturumlar</CardTitle>
        <p className="mb-3 text-muted">Telefon veya tablet kaybolduysa tüm cihazlardaki oturumları kapatın.</p>
        <Button variant="dangerOutline" onClick={() => setConfirm(true)}>Tüm cihazlardan çıkış yap</Button>
      </Card>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Tüm oturumlar kapatılsın mı?" description="Bu cihaz dahil her yerde yeniden giriş gerekir." confirmLabel="Çıkış yap" danger loading={all.isPending} onConfirm={() => all.mutate()} />
    </div>
  );
}

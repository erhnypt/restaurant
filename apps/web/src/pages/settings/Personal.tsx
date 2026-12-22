import { Moon, Sun } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useState } from 'react';
import { useLogout } from '../../app/useLogout';
import { api } from '../../lib/api';
import { setTheme, useTheme, type ThemeChoice } from '../../lib/theme';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Card, CardTitle, ConfirmDialog, SegmentedControl } from '../../ui';
import { ChangePasswordForm } from '../auth/ChangePasswordForm';
import { Row, Section } from './Section';

/** Önizlemeler etkin temadan bağımsız olsun diye iki temada sabit token'lardan çizilir. */
const PREVIEWS = [
  { value: 'dark', label: 'Koyu', bg: 'var(--ink-navy)', panel: 'color-mix(in srgb, var(--white) 14%, transparent)', fg: 'var(--white)' },
  { value: 'light', label: 'Açık', bg: 'color-mix(in srgb, var(--white) 85%, var(--slate-a))', panel: 'var(--white)', fg: 'var(--ink-navy)' },
] as const;

export function Appearance() {
  const theme = useTheme();
  return (
    <Section id="gorunum" icon={Sun} title="Görünüm" description="Bu tercih yalnızca bu cihazda saklanır">
      <Row icon={Moon} label="Tema" description="Koyu, açık veya cihaz ayarı">
        <SegmentedControl
          label="Tema"
          value={theme}
          onValueChange={(v) => setTheme(v as ThemeChoice)}
          options={[
            { value: 'light', label: 'Açık' },
            { value: 'dark', label: 'Koyu' },
            { value: 'system', label: 'Sistem' },
          ]}
        />
      </Row>
      <div className="mt-1 grid grid-cols-2 gap-3">
        {PREVIEWS.map((p) => (
          <button
            key={p.value}
            type="button"
            aria-label={`${p.label} tema`}
            aria-pressed={theme === p.value}
            onClick={() => setTheme(p.value)}
            className={cn('flex h-24 gap-2 rounded-tile border-2 p-2.5 text-left', theme === p.value ? 'border-accent-text' : 'border-line')}
            style={{ background: p.bg, color: p.fg }}
          >
            <span aria-hidden className="w-2.5 rounded-full" style={{ background: p.panel }} />
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <span aria-hidden className="h-8 rounded-[10px]" style={{ background: p.panel }} />
              <span aria-hidden className="h-3 w-3/5 rounded-full bg-primary" />
              <span aria-hidden className="mt-auto self-end text-13 font-bold">{p.label}</span>
            </span>
          </button>
        ))}
      </div>
    </Section>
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

import { canManageUser, ROLES, type ResetLink, type Role, type User } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Copy, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { ROLE_LABELS } from '../../lib/labels';
import { qk } from '../../lib/queryKeys';
import { errorMessage } from '../../lib/queryClient';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Card, Chip, Dialog, Drawer, ErrorState, Field, FormError, IconButton, Input, PageHeader, PageSkeleton, Select, Switch, Table } from '../../ui';

interface Secret { title: string; note: string; value: string }

function UserForm({ user, onDone, onSecret }: { user: User | null; onDone: () => void; onSecret: (s: Secret) => void }) {
  const session = useSession();
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [role, setRole] = useState<Role>(user?.role ?? 'waiter');
  const [isActive, setActive] = useState(user?.isActive ?? true);
  const [staffId, setStaffId] = useState(user?.staffId ?? '');
  const staff = useQuery({
    queryKey: qk.staff('list'),
    queryFn: () => api.get<{ data: { id: string; name: string }[] }>('/staff'),
    enabled: session.can('staff.read') && session.hasFeature('staff'),
  });
  const save = useApiMutation({
    silent: true,
    successMessage: user ? 'Kullanıcı güncellendi.' : 'Kullanıcı eklendi.',
    invalidate: [qk.users(), qk.subscription(), qk.me],
    mutationFn: async () => {
      const body = { name: name.trim(), email: email.trim(), role, staffId: staffId || null };
      if (user) return api.patch<User>(`/users/${user.id}`, { ...body, isActive });
      return api.post<{ user: User; temporaryPassword?: string }>('/users', body);
    },
    onSuccess: (res) => {
      if ('temporaryPassword' in res && res.temporaryPassword) {
        onSecret({ title: 'Geçici şifre', note: `${res.user.email} ilk girişte bu şifreyi değiştirecek. Şifre bir daha gösterilmez.`, value: res.temporaryPassword });
      }
      onDone();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Ad soyad"><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="E-posta"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      <Field label="Rol">
        <Select value={role} onChange={(e) => setRole(e.target.value as Role)} options={ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r], disabled: !canManageUser(session.user.role, r) }))} />
      </Field>
      {staff.data && (
        <Field label="Personel kaydı" optional hint="Vardiya ve masa ataması bu kayıtla eşleşir.">
          <Select value={staffId} onChange={(e) => setStaffId(e.target.value)} placeholder="Bağlı değil" options={staff.data.data.map((s) => ({ value: s.id, label: s.name }))} />
        </Field>
      )}
      {user && <Switch label="Hesap açık" description="Kapatılan hesap hemen çıkış yapar." checked={isActive} onCheckedChange={setActive} />}
      {!user && <p className="text-13 text-muted">Kaydedince tek seferlik geçici şifre gösterilir.</p>}
      <FormError>{save.error ? errorMessage(save.error) : null}</FormError>
      <Button type="submit" variant="primary" className="w-full" loading={save.isPending}>Kaydet</Button>
    </form>
  );
}

export function UsersSettings() {
  const { user: me, canWrite, subscription } = useSession();
  const q = useQuery({ queryKey: qk.users(), queryFn: () => api.get<{ data: User[] }>('/users') });
  const [editing, setEditing] = useState<User | 'new' | null>(null);
  const [secret, setSecret] = useState<Secret | null>(null);
  const reset = useApiMutation({
    mutationFn: (id: string) => api.post<ResetLink>(`/users/${id}/reset-password`),
    onSuccess: (r) => setSecret({ title: 'Şifre bağlantısı', note: `${formatDateTime(r.expiresAt)} tarihine kadar geçerli, tek kullanımlık.`, value: r.resetUrl }),
  });
  if (q.isPending) return <PageSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const manageable = (u: User) => canWrite('users.manage') && canManageUser(me.role, u.role);
  const active = q.data.data.filter((u) => u.isActive).length;

  return (
    <>
      <PageHeader
        description={`${active} açık hesap${subscription.maxUsers ? ` · plan sınırı ${subscription.maxUsers}` : ''}`}
        actions={canWrite('users.manage') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Kullanıcı ekle</Button>}
      />
      <Card>
        <Table
          caption="Kullanıcılar"
          rows={q.data.data}
          rowKey={(u) => u.id}
          columns={[
            { header: 'Ad', primary: true, cell: (u) => <span className="font-semibold">{u.name}</span> },
            { header: 'E-posta', cell: (u) => u.email },
            { header: 'Rol', cell: (u) => ROLE_LABELS[u.role] },
            { header: 'Durum', cell: (u) => <Chip tone={u.isActive ? 'ready' : 'neutral'}>{u.isActive ? 'Açık' : 'Kapalı'}</Chip> },
            { header: 'Son giriş', cell: (u) => (u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Hiç') },
            {
              header: 'İşlem',
              align: 'right',
              cell: (u) =>
                manageable(u) && (
                  <span className="inline-flex flex-wrap justify-end gap-2">
                    <Button onClick={() => setEditing(u)}>Düzenle</Button>
                    {u.id !== me.id && <Button variant="ghost" loading={reset.isPending && reset.variables === u.id} onClick={() => reset.mutate(u.id)}>Şifre sıfırla</Button>}
                  </span>
                ),
            },
          ]}
        />
      </Card>
      <Drawer open={!!editing} onOpenChange={(v) => !v && setEditing(null)} title={editing === 'new' ? 'Kullanıcı ekle' : 'Kullanıcıyı düzenle'}>
        {editing && <UserForm user={editing === 'new' ? null : editing} onDone={() => setEditing(null)} onSecret={setSecret} />}
      </Drawer>
      <Dialog open={!!secret} onOpenChange={(v) => !v && setSecret(null)} title={secret?.title ?? ''} description={secret?.note}>
        <div className="flex gap-2">
          <Input readOnly aria-label={secret?.title} value={secret?.value ?? ''} onFocus={(e) => e.target.select()} />
          <IconButton variant="secondary" label="Kopyala" onClick={() => secret && void navigator.clipboard?.writeText(secret.value).then(() => toast.success('Kopyalandı.'))}>
            <Copy className="size-4" />
          </IconButton>
        </div>
      </Dialog>
    </>
  );
}

import { PLAN_FEATURES, type Plan, type PlanFeature } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { FEATURE_LABELS } from '../../lib/labels';
import { qk } from '../../lib/queryKeys';
import { errorMessage } from '../../lib/queryClient';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Card, Checkbox, ConfirmDialog, Drawer, ErrorState, Field, FormError, Input, MoneyInput, PageHeader, PageSkeleton, Table } from '../../ui';

function PlanForm({ plan, onDone }: { plan: Plan | null; onDone: () => void }) {
  const [code, setCode] = useState(plan?.code ?? '');
  const [name, setName] = useState(plan?.name ?? '');
  const [price, setPrice] = useState<number | null>(plan?.priceMonthly ?? null);
  const [maxUsers, setMaxUsers] = useState(String(plan?.maxUsers ?? ''));
  const [maxTables, setMaxTables] = useState(String(plan?.maxTables ?? ''));
  const [features, setFeatures] = useState<PlanFeature[]>(plan?.features ?? []);
  const [isPublic, setPublic] = useState(plan?.isPublic ?? true);
  const [sort, setSort] = useState(String(plan?.sort ?? 0));
  const save = useApiMutation({
    silent: true,
    successMessage: 'Plan kaydedildi.',
    invalidate: [qk.platform('plans'), qk.public('plans')],
    mutationFn: () => {
      const body = {
        code: code.trim(), name: name.trim(), priceMonthly: price, features, isPublic, sort: Number(sort) || 0,
        maxUsers: maxUsers ? Number(maxUsers) : null, maxTables: maxTables ? Number(maxTables) : null,
      };
      return plan ? api.patch(`/platform/plans/${plan.id}`, body) : api.post('/platform/plans', body);
    },
    onSuccess: onDone,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Ad"><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Kod" hint="Küçük harf, rakam, tire."><Input required pattern="[a-z0-9_\-]{2,30}" value={code} onChange={(e) => setCode(e.target.value)} /></Field>
      <Field label="Aylık fiyat (KDV hariç)"><MoneyInput value={price} onChange={setPrice} required /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Kullanıcı sınırı" hint="Boş: sınırsız"><Input type="number" min={1} value={maxUsers} onChange={(e) => setMaxUsers(e.target.value)} /></Field>
        <Field label="Masa sınırı" hint="Boş: sınırsız"><Input type="number" min={1} value={maxTables} onChange={(e) => setMaxTables(e.target.value)} /></Field>
      </div>
      <fieldset>
        <legend className="text-13 font-semibold">Özellikler</legend>
        {PLAN_FEATURES.map((f) => (
          <Checkbox key={f} checked={features.includes(f)} onCheckedChange={(on) => setFeatures((l) => (on ? [...l, f] : l.filter((x) => x !== f)))}>
            {FEATURE_LABELS[f]}
          </Checkbox>
        ))}
      </fieldset>
      <Checkbox checked={isPublic} onCheckedChange={setPublic}>Fiyat sayfasında göster</Checkbox>
      <Field label="Sıra"><Input type="number" min={0} max={1000} value={sort} onChange={(e) => setSort(e.target.value)} /></Field>
      <FormError>{save.error ? errorMessage(save.error) : null}</FormError>
      <Button type="submit" variant="primary" className="w-full" loading={save.isPending} disabled={price === null}>Kaydet</Button>
    </form>
  );
}

export function PlansPage() {
  const q = useQuery({ queryKey: qk.platform('plans'), queryFn: () => api.get<{ data: Plan[] }>('/platform/plans') });
  const [editing, setEditing] = useState<Plan | 'new' | null>(null);
  const [removing, setRemoving] = useState<Plan | null>(null);
  const remove = useApiMutation({
    successMessage: 'Plan silindi.',
    invalidate: [qk.platform('plans'), qk.public('plans')],
    mutationFn: (id: string) => api.delete(`/platform/plans/${id}`),
    onSuccess: () => setRemoving(null),
  });
  return (
    <>
      <PageHeader description="Fiyat değişikliği mevcut aboneliklerin anlık fiyatını değiştirmez." actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Yeni plan</Button>} />
      <Card>
        {q.isPending ? (
          <PageSkeleton />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        ) : (
          <Table
            caption="Planlar"
            rows={q.data.data}
            rowKey={(p) => p.id}
            columns={[
              { header: 'Plan', primary: true, cell: (p) => <span className="font-semibold">{p.name}</span> },
              { header: 'Aylık', cell: (p) => formatMoney(p.priceMonthly) },
              { header: 'Kullanıcı / masa', cell: (p) => `${p.maxUsers ?? '∞'} / ${p.maxTables ?? '∞'}` },
              { header: 'Görünürlük', cell: (p) => (p.isPublic ? 'Herkese açık' : 'Gizli') },
              {
                header: 'İşlem',
                align: 'right',
                cell: (p) => (
                  <span className="inline-flex gap-2">
                    <Button onClick={() => setEditing(p)}>Düzenle</Button>
                    <Button variant="dangerOutline" onClick={() => setRemoving(p)}>Sil</Button>
                  </span>
                ),
              },
            ]}
          />
        )}
      </Card>
      <Drawer open={!!editing} onOpenChange={(v) => !v && setEditing(null)} title={editing === 'new' ? 'Yeni plan' : 'Planı düzenle'}>
        {editing && <PlanForm plan={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Drawer>
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(v) => !v && setRemoving(null)}
        title="Plan silinsin mi?"
        description={`${removing?.name ?? ''} planı silinir. Kullanılan plan silinemez.`}
        confirmLabel="Sil"
        danger
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </>
  );
}

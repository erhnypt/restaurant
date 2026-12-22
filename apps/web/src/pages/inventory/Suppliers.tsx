import type { Supplier } from '@sofra/shared';
import { Plus, Trash2, Truck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { errorMessage } from '../../lib/queryClient';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Card, ConfirmDialog, Drawer, EmptyState, Field, FormError, Input, NumberStepper, Table } from '../../ui';

function SupplierDrawer({ supplier, onClose }: { supplier: Supplier | null; onClose: () => void }) {
  const [name, setName] = useState(supplier?.name ?? '');
  const [contact, setContact] = useState(supplier?.contact ?? '');
  const [phone, setPhone] = useState(supplier?.phone ?? '');
  const [email, setEmail] = useState(supplier?.email ?? '');
  const [leadDays, setLeadDays] = useState(supplier?.leadDays ?? 2);
  const [confirming, setConfirming] = useState(false);
  const invalidate = [qk.inventory()];
  const save = useApiMutation({
    silent: true,
    invalidate,
    successMessage: supplier ? 'Tedarikçi güncellendi.' : 'Tedarikçi eklendi.',
    mutationFn: () => {
      const body = { name: name.trim(), contact: contact.trim() || null, phone: phone.trim() || null, email: email.trim() || null, leadDays };
      return supplier ? api.patch(`/inventory/suppliers/${supplier.id}`, body) : api.post('/inventory/suppliers', body);
    },
    onSuccess: onClose,
  });
  const remove = useApiMutation({
    mutationFn: () => api.delete(`/inventory/suppliers/${supplier!.id}`),
    invalidate,
    successMessage: 'Tedarikçi silindi.',
    onSuccess: onClose,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  return (
    <Drawer
      open
      onOpenChange={(v) => !v && onClose()}
      title={supplier ? supplier.name : 'Yeni tedarikçi'}
      footer={
        <>
          {supplier && <Button variant="dangerOutline" className="mr-auto" icon={<Trash2 className="size-4" />} onClick={() => setConfirming(true)}>Sil</Button>}
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" form="supplier-form" variant="primary" disabled={!name.trim()} loading={save.isPending}>Kaydet</Button>
        </>
      }
    >
      <form id="supplier-form" onSubmit={submit} className="space-y-4">
        <Field label="Firma adı"><Input required value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
        <Field label="Yetkili" optional><Input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={200} /></Field>
        <Field label="Telefon" optional><Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={200} /></Field>
        <Field label="E-posta" optional><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} /></Field>
        <div className="flex flex-col gap-1">
          <span className="text-13 font-semibold">Teslim süresi (gün)</span>
          <NumberStepper label="Teslim süresi" value={leadDays} onChange={(v) => setLeadDays(Math.round(v))} max={365} />
        </div>
        <FormError>{save.error ? errorMessage(save.error) : null}</FormError>
      </form>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Tedarikçi silinsin mi?"
        description="Satın alma geçmişi olan tedarikçi silinemez."
        confirmLabel="Sil"
        danger
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </Drawer>
  );
}

export function Suppliers({ suppliers }: { suppliers: Supplier[] }) {
  const { canWrite } = useSession();
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null);
  const add = canWrite('inventory.write') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Yeni tedarikçi</Button>;
  return (
    <div className="space-y-4">
      {suppliers.length ? (
        <>
          <div className="flex justify-end">{add}</div>
          <Card>
            <Table
              caption="Tedarikçiler"
              rows={suppliers}
              rowKey={(s) => s.id}
              onRowClick={canWrite('inventory.write') ? setEditing : undefined}
              columns={[
                { header: 'Firma', primary: true, cell: (s) => s.name },
                { header: 'Yetkili', cell: (s) => s.contact ?? '—' },
                { header: 'Telefon', cell: (s) => s.phone ?? '—' },
                { header: 'E-posta', cell: (s) => s.email ?? '—' },
                { header: 'Teslim süresi', align: 'right', cell: (s) => `${s.leadDays} gün` },
              ]}
            />
          </Card>
        </>
      ) : (
        <EmptyState icon={Truck} title="Henüz tedarikçi yok" action={add || undefined} />
      )}
      {editing && <SupplierDrawer supplier={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

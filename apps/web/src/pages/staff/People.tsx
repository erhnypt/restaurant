import { Phone, Plus, Trash2, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { errorMessage } from '../../lib/queryClient';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Avatar, Button, Checkbox, Chip, ConfirmDialog, Drawer, EmptyState, Field, FormError, Input, MoneyInput, Select, Switch } from '../../ui';
import { COLORS, DEPARTMENTS } from './time';
import type { Department, StaffColor, StaffMember } from './types';

const invalidate = [qk.staff(), qk.shifts(), qk.reports()];

function StaffDrawer({ member, onClose }: { member: StaffMember | null; onClose: () => void }) {
  const [name, setName] = useState(member?.name ?? '');
  const [department, setDepartment] = useState<Department>(member?.department ?? 'service');
  const [title, setTitle] = useState(member?.title ?? '');
  const [phone, setPhone] = useState(member?.phone ?? '');
  const [wage, setWage] = useState<number | null>(member?.hourlyWage ?? null);
  const [weekly, setWeekly] = useState(String(member?.weeklyHours ?? 45));
  const [color, setColor] = useState<StaffColor>(member?.color ?? 'plum');
  const [isActive, setActive] = useState(member?.isActive ?? true);
  const [confirming, setConfirming] = useState(false);
  const save = useApiMutation({
    silent: true,
    invalidate,
    successMessage: member ? 'Personel güncellendi.' : 'Personel eklendi.',
    mutationFn: () => {
      const body = {
        name: name.trim(), department, title: title.trim() || null, phone: phone.trim() || null,
        hourlyWage: wage ?? 0, weeklyHours: Math.round(Number(weekly) || 0), color,
      };
      return member ? api.patch(`/staff/${member.id}`, { ...body, isActive }) : api.post('/staff', body);
    },
    onSuccess: onClose,
  });
  const remove = useApiMutation({
    mutationFn: () => api.delete(`/staff/${member!.id}`),
    invalidate,
    successMessage: 'Personel kaldırıldı.',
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
      title={member ? member.name : 'Yeni personel'}
      footer={
        <>
          {member && <Button variant="dangerOutline" className="mr-auto" icon={<Trash2 className="size-4" />} onClick={() => setConfirming(true)}>Kaldır</Button>}
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" form="staff-form" variant="primary" disabled={!name.trim()} loading={save.isPending}>Kaydet</Button>
        </>
      }
    >
      <form id="staff-form" onSubmit={submit} className="space-y-4">
        <Field label="Ad soyad"><Input required value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Departman">
            <Select value={department} onChange={(e) => setDepartment(e.target.value as Department)} options={Object.entries(DEPARTMENTS).map(([value, label]) => ({ value, label }))} />
          </Field>
          <Field label="Görev" optional><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} /></Field>
          <Field label="Saat ücreti"><MoneyInput value={wage} onChange={setWage} /></Field>
          <Field label="Haftalık saat"><Input type="number" inputMode="numeric" min={0} max={100} value={weekly} onChange={(e) => setWeekly(e.target.value)} /></Field>
        </div>
        <Field label="Telefon" optional><Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={200} /></Field>
        <Field label="Çizelge rengi">
          <Select value={color} onChange={(e) => setColor(e.target.value as StaffColor)} options={Object.entries(COLORS).map(([value, c]) => ({ value, label: c.label }))} />
        </Field>
        {member && <Switch label="Çalışıyor" description="Kapalıysa yeni vardiya verilemez." checked={isActive} onCheckedChange={setActive} />}
        <FormError>{save.error ? errorMessage(save.error) : null}</FormError>
      </form>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Personel kaldırılsın mı?"
        description="Vardiya veya adisyon geçmişi olan kişi silinmez, pasifleştirilir."
        confirmLabel="Kaldır"
        danger
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </Drawer>
  );
}

export function People({ staff }: { staff: StaffMember[] }) {
  const { canWrite } = useSession();
  const [department, setDepartment] = useState('');
  const [inactive, setInactive] = useState(false);
  const [editing, setEditing] = useState<StaffMember | 'new' | null>(null);
  const rows = staff.filter((s) => (inactive || s.isActive) && (!department || s.department === department));
  const add = canWrite('staff.write') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Personel ekle</Button>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select className="w-44" aria-label="Departman" value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="Tüm ekip" options={Object.entries(DEPARTMENTS).map(([value, label]) => ({ value, label }))} />
        {staff.some((s) => !s.isActive) && <Checkbox checked={inactive} onCheckedChange={setInactive}>Pasifler</Checkbox>}
        <div className="ml-auto">{add}</div>
      </div>
      {!rows.length ? (
        <EmptyState icon={Users} title={staff.length ? 'Bu filtrede kimse yok' : 'Henüz personel yok'} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Personel">
          {rows.map((s) => (
            <li key={s.id} className="rounded-card border border-line border-l-4 bg-surface p-4" style={{ borderLeftColor: COLORS[s.color].var }}>
              <div className="flex items-start gap-3">
                <Avatar name={s.name} className="size-10" />
                <div className="min-w-0 flex-1">
                  <p className="text-base font-bold">{s.name}</p>
                  <p className="text-13 text-muted">{DEPARTMENTS[s.department]}{s.title ? ` · ${s.title}` : ''}</p>
                </div>
                {!s.isActive ? <Chip>Pasif</Chip> : s.onShift && <Chip tone="ready">Vardiyada</Chip>}
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-13">
                <div><dt className="text-muted">Saat ücreti</dt><dd className="num font-semibold">{formatMoney(s.hourlyWage)}</dd></div>
                <div><dt className="text-muted">Haftalık saat</dt><dd className="num font-semibold">{s.weeklyHours} sa</dd></div>
              </dl>
              <div className="mt-3 flex items-center justify-between gap-2">
                {s.phone ? <span className="num inline-flex items-center gap-1 text-13 text-muted"><Phone aria-hidden className="size-3.5" />{s.phone}</span> : <span />}
                {canWrite('staff.write') && <Button onClick={() => setEditing(s)} aria-label={`${s.name} düzenle`}>Düzenle</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && <StaffDrawer member={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

import { Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { errorMessage } from '../../lib/queryClient';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, ConfirmDialog, Drawer, Field, FormError, Input, MoneyInput, Select, Switch } from '../../ui';
import { clock, COLORS, dayOfShift, DEPARTMENTS, shiftTimes } from './time';
import type { Department, Shift, StaffColor, StaffMember } from './types';

const staffRoots = [qk.staff(), qk.shifts(), qk.reports()];

export function StaffDrawer({ member, onClose }: { member: StaffMember | null; onClose: () => void }) {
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
    invalidate: staffRoots,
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
    invalidate: staffRoots,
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
        <Field label="Avatar rengi">
          <Select value={color} onChange={(e) => setColor(e.target.value as StaffColor)} options={Object.entries(COLORS).map(([value, label]) => ({ value, label }))} />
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

export type Editing = { shift: Shift } | { day: string; staffId: string };

export function ShiftDrawer({ editing, staff, onClose }: { editing: Editing; staff: StaffMember[]; onClose: () => void }) {
  const { settings, tenant } = useSession();
  const shift = 'shift' in editing ? editing.shift : null;
  const [staffId, setStaffId] = useState(shift?.staffId ?? ('staffId' in editing ? editing.staffId : ''));
  const [day, setDay] = useState('day' in editing ? editing.day : dayOfShift(editing.shift, settings.dayStartHour, tenant.timezone));
  const [start, setStart] = useState(shift ? clock(shift.startsAt, tenant.timezone) : '10:00');
  const [end, setEnd] = useState(shift ? clock(shift.endsAt, tenant.timezone) : '18:00');
  const [breakMin, setBreak] = useState(String(shift?.breakMin ?? 30));
  const [note, setNote] = useState(shift?.note ?? '');
  const invalidate = [qk.shifts(), qk.staff(), qk.reports()];
  const save = useApiMutation({
    silent: true,
    invalidate,
    successMessage: shift ? 'Vardiya güncellendi.' : 'Vardiya eklendi.',
    mutationFn: () => {
      const body = {
        staffId,
        ...shiftTimes(day, start, end, settings.dayStartHour, tenant.timezone),
        breakMin: Number(breakMin) || 0,
        note: note.trim() || null,
      };
      return shift ? api.patch(`/shifts/${shift.id}`, body) : api.post('/shifts', body);
    },
    onSuccess: onClose,
  });
  const remove = useApiMutation({
    mutationFn: () => api.delete(`/shifts/${shift!.id}`),
    invalidate,
    successMessage: 'Vardiya silindi.',
    onSuccess: onClose,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  const complete = staffId && day && start && end;
  return (
    <Drawer
      open
      onOpenChange={(v) => !v && onClose()}
      title={shift ? `Vardiya · ${shift.staffName}` : 'Yeni vardiya'}
      footer={
        <>
          {shift && <Button variant="dangerOutline" className="mr-auto" icon={<Trash2 className="size-4" />} loading={remove.isPending} onClick={() => remove.mutate()}>Sil</Button>}
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" form="shift-form" variant="primary" disabled={!complete} loading={save.isPending}>Kaydet</Button>
        </>
      }
    >
      <form id="shift-form" onSubmit={submit} className="space-y-4">
        <Field label="Personel">
          <Select
            value={staffId}
            onChange={(e) => setStaffId(e.target.value)}
            placeholder="Seçin"
            options={staff.filter((s) => s.isActive || s.id === staffId).map((s) => ({ value: s.id, label: s.name }))}
          />
        </Field>
        <Field label="Gün"><Input type="date" required value={day} onChange={(e) => setDay(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Başlangıç"><Input type="time" required value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label="Bitiş" hint={end <= start ? 'Ertesi gün biter.' : undefined}><Input type="time" required value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
        </div>
        <Field label="Mola (dk)"><Input type="number" inputMode="numeric" min={0} max={600} value={breakMin} onChange={(e) => setBreak(e.target.value)} /></Field>
        <Field label="Not" optional><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
        <FormError>{save.error ? errorMessage(save.error) : null}</FormError>
      </form>
    </Drawer>
  );
}

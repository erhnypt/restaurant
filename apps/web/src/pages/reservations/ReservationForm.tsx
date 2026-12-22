import {
  addDays, businessDate, zonedParts, zonedToUtc, type DiningTable, type Reservation, type ReservationCreateBody,
} from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryKeys';
import { errorMessage } from '../../lib/queryClient';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Drawer, Field, FormError, Input, NumberStepper, Select, Textarea } from '../../ui';

export const SOURCE_LABELS: Record<Reservation['source'], string> = {
  phone: 'Telefon', walk_in: 'Kapıdan', web: 'Web', instagram: 'Instagram', other: 'Diğer',
};
const pad = (n: number) => String(n).padStart(2, '0');

export function ReservationForm({ day, reservation, initial, onClose, onSaved }: {
  day: string; reservation?: Reservation; initial?: { tableId?: string; time?: string }; onClose: () => void; onSaved: (day: string) => void;
}) {
  const { settings, tenant } = useSession();
  const tz = tenant.timezone;
  const tables = useQuery({ queryKey: qk.tables(), queryFn: () => api.get<{ data: DiningTable[] }>('/tables') });
  const start = reservation ? zonedParts(new Date(reservation.startsAt), tz) : null;
  const [name, setName] = useState(reservation?.guestName ?? '');
  const [phone, setPhone] = useState(reservation?.phone ?? '');
  const [party, setParty] = useState(reservation?.partySize ?? 2);
  /** İş günü: gece yarısından sonraki saatler ertesi takvim gününe yazılır. */
  const [date, setDate] = useState(reservation ? businessDate(new Date(reservation.startsAt), settings.dayStartHour, tz) : day);
  const [time, setTime] = useState(start ? `${pad(start.hour)}:${pad(start.minute)}` : initial?.time ?? '19:00');
  const [duration, setDuration] = useState(
    reservation ? Math.round((Date.parse(reservation.endsAt) - Date.parse(reservation.startsAt)) / 60_000) : settings.defaultReservationMin,
  );
  const [tableId, setTableId] = useState(reservation?.tableId ?? initial?.tableId ?? '');
  const [source, setSource] = useState<Reservation['source']>(reservation?.source ?? 'phone');
  const [note, setNote] = useState(reservation?.note ?? '');
  const [allergies, setAllergies] = useState(reservation?.allergies.join(', ') ?? '');
  const [status, setStatus] = useState<'pending' | 'confirmed'>('confirmed');
  const [error, setError] = useState<string | null>(null);

  const save = useApiMutation({
    idempotent: !reservation,
    silent: true,
    mutationFn: (body: Record<string, unknown>, { idempotencyKey }) =>
      reservation
        ? api.patch<Reservation>(`/reservations/${reservation.id}`, body)
        : api.post<Reservation>('/reservations', body, { idempotencyKey }),
    invalidate: [qk.reservations(), qk.floor()],
    successMessage: reservation ? 'Rezervasyon güncellendi.' : 'Rezervasyon oluşturuldu.',
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError('Misafir adını yazın.');
    if (!date || !time) return setError('Tarih ve saat seçin.');
    const [hour, minute] = time.split(':').map(Number) as [number, number];
    const calendar = hour < settings.dayStartHour ? addDays(date, 1) : date;
    const [year, month, d] = calendar.split('-').map(Number) as [number, number, number];
    const body: Omit<ReservationCreateBody, 'status' | 'allergies' | 'source'> & Record<string, unknown> = {
      guestName: name.trim(),
      phone: phone.trim() || null,
      partySize: party,
      tableId: tableId || null,
      startsAt: zonedToUtc({ year, month, day: d, hour, minute }, tz).toISOString(),
      durationMin: duration,
      source,
      note: note.trim() || null,
      allergies: allergies.split(',').map((a) => a.trim()).filter(Boolean),
      ...(reservation ? {} : { status }),
    };
    save.mutate(body, { onSuccess: () => { onSaved(date); onClose(); }, onError: (err) => setError(errorMessage(err)) });
  };

  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={reservation ? 'Rezervasyonu düzenle' : 'Yeni rezervasyon'}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" form="reservation-form" variant="primary" loading={save.isPending}>Kaydet</Button>
        </>
      }
    >
      <form id="reservation-form" noValidate onSubmit={submit} className="space-y-3">
        <FormError>{error}</FormError>
        <Field label="Misafir adı"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
        <Field label="Telefon" optional><Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={25} /></Field>
        <div className="flex items-center justify-between gap-3"><span className="font-semibold">Kişi</span><NumberStepper label="Kişi sayısı" value={party} min={1} max={100} onChange={setParty} /></div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tarih"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Saat"><Input type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        </div>
        <div className="flex items-center justify-between gap-3"><span className="font-semibold">Süre (dk)</span><NumberStepper label="Süre" value={duration} min={15} max={600} step={15} onChange={setDuration} /></div>
        <Field label="Masa" optional>
          <Select value={tableId} onChange={(e) => setTableId(e.target.value)} placeholder="Sonra atanacak"
            options={(tables.data?.data ?? []).map((t) => ({ value: t.id, label: `${t.label} · ${t.seats} kişilik` }))} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kaynak"><Select value={source} onChange={(e) => setSource(e.target.value as Reservation['source'])} options={Object.entries(SOURCE_LABELS).map(([value, label]) => ({ value, label }))} /></Field>
          {!reservation && (
            <Field label="Durum"><Select value={status} onChange={(e) => setStatus(e.target.value as 'pending' | 'confirmed')} options={[{ value: 'confirmed', label: 'Onaylı' }, { value: 'pending', label: 'Onay bekliyor' }]} /></Field>
          )}
        </div>
        <Field label="Alerjiler" optional hint="Virgülle ayırın. Sağlık bilgisidir; yalnızca misafirin açık rızasıyla kaydedin.">
          <Input value={allergies} onChange={(e) => setAllergies(e.target.value)} />
        </Field>
        <Field label="Not" optional><Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
      </form>
    </Drawer>
  );
}

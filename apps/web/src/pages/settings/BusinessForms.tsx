import { WEEKDAY_KEYS, type OpeningHours, type Settings, type SettingsUpdate } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryKeys';
import { errorMessage } from '../../lib/queryClient';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Card, ErrorState, Field, FormError, IconButton, Input, PageSkeleton, Select, Switch } from '../../ui';

function useSave() {
  return useApiMutation({
    silent: true,
    successMessage: 'Ayarlar kaydedildi.',
    invalidate: [qk.settings(), qk.me],
    mutationFn: (body: SettingsUpdate) => api.patch<Settings>('/settings', body),
  });
}

/** GET /settings yüklenince formu bir kez başlatır. */
export function WithSettings({ children }: { children: (settings: Settings) => ReactNode }) {
  const q = useQuery({ queryKey: qk.settings(), queryFn: () => api.get<Settings>('/settings'), refetchOnWindowFocus: false });
  if (q.isPending) return <PageSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  return children(q.data);
}

function SettingsForm({ save, onSubmit, children }: { save: ReturnType<typeof useSave>; onSubmit: () => void; children: ReactNode }) {
  const { canWrite } = useSession();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };
  return (
    <Card>
      <form onSubmit={submit} className="max-w-xl space-y-4">
        <fieldset disabled={!canWrite('settings.write')} className="space-y-4">{children}</fieldset>
        <FormError>{save.error ? errorMessage(save.error) : null}</FormError>
        <Button type="submit" variant="primary" loading={save.isPending} disabled={!canWrite('settings.write')}>Kaydet</Button>
      </form>
    </Card>
  );
}

const TEXT_FIELDS = [
  ['address', 'Adres'], ['phone', 'Telefon'], ['email', 'E-posta'], ['taxOffice', 'Vergi dairesi'], ['taxNo', 'Vergi / TC no'],
] as const;

export function BusinessForm({ settings }: { settings: Settings }) {
  const save = useSave();
  const [name, setName] = useState(settings.name);
  const [values, setValues] = useState(() => Object.fromEntries(TEXT_FIELDS.map(([k]) => [k, settings[k] ?? ''])) as Record<(typeof TEXT_FIELDS)[number][0], string>);
  return (
    <SettingsForm save={save} onSubmit={() => save.mutate({ name, ...Object.fromEntries(TEXT_FIELDS.map(([k]) => [k, values[k].trim() || null])) })}>
      <Field label="İşletme adı"><Input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      {TEXT_FIELDS.map(([key, label]) => (
        <Field key={key} label={label} optional>
          <Input maxLength={200} value={values[key]} onChange={(e) => setValues({ ...values, [key]: e.target.value })} />
        </Field>
      ))}
    </SettingsForm>
  );
}

const TARGETS = [
  { key: 'ticketTargetMin', label: 'Fiş hazırlama hedefi (dk)', min: 1, max: 240, hint: 'Bu süreyi aşan fiş gecikmiş sayılır.' },
  { key: 'tableTurnMin', label: 'Masa devir hedefi (dk)', min: 10, max: 600 },
  { key: 'coversGoal', label: 'Günlük misafir hedefi', min: 0, max: 100000 },
  { key: 'defaultReservationMin', label: 'Varsayılan rezervasyon süresi (dk)', min: 15, max: 600 },
] as const;

export function TargetsForm({ settings }: { settings: Settings }) {
  const save = useSave();
  const [values, setValues] = useState(() => Object.fromEntries(TARGETS.map((t) => [t.key, String(settings[t.key])])));
  const [vat, setVat] = useState(String(settings.defaultVatBp / 100));
  return (
    <SettingsForm
      save={save}
      onSubmit={() => save.mutate({ ...Object.fromEntries(TARGETS.map((t) => [t.key, Number(values[t.key])])), defaultVatBp: Math.round(Number(vat) * 100) })}
    >
      {TARGETS.map((t) => (
        <Field key={t.key} label={t.label} hint={'hint' in t ? t.hint : undefined}>
          <Input type="number" required min={t.min} max={t.max} value={values[t.key]} onChange={(e) => setValues({ ...values, [t.key]: e.target.value })} />
        </Field>
      ))}
      <Field label="Varsayılan KDV (%)" hint="Yeni üründe öneri olarak gelir. Oranı mali müşavirinizle doğrulayın.">
        <Input type="number" required min={0} max={100} step="0.01" value={vat} onChange={(e) => setVat(e.target.value)} />
      </Field>
    </SettingsForm>
  );
}

const DAY_LABELS = { mon: 'Pazartesi', tue: 'Salı', wed: 'Çarşamba', thu: 'Perşembe', fri: 'Cuma', sat: 'Cumartesi', sun: 'Pazar' };

export function HoursForm({ settings }: { settings: Settings }) {
  const save = useSave();
  const [hours, setHours] = useState<OpeningHours>(settings.openingHours);
  const [dayStart, setDayStart] = useState(String(settings.dayStartHour));
  const set = (day: keyof typeof DAY_LABELS, slots: NonNullable<OpeningHours['mon']>) => setHours((h) => ({ ...h, [day]: slots }));
  return (
    <SettingsForm save={save} onSubmit={() => save.mutate({ openingHours: hours, dayStartHour: Number(dayStart) })}>
      <Field label="İş günü başlangıcı" hint="Bu saatten önceki satışlar bir önceki güne yazılır.">
        <Select value={dayStart} onChange={(e) => setDayStart(e.target.value)} options={Array.from({ length: 13 }, (_, i) => ({ value: String(i), label: `${String(i).padStart(2, '0')}:00` }))} />
      </Field>
      <ul className="divide-y divide-line">
        {WEEKDAY_KEYS.map((day) => {
          const slots = hours[day] ?? [];
          return (
            <li key={day} className="py-2">
              <div className="flex min-h-11 items-center justify-between gap-2">
                <span className="font-semibold">{DAY_LABELS[day]}</span>
                <span className="flex items-center gap-2">
                  {!slots.length && <span className="text-muted">Kapalı</span>}
                  {slots.length < 4 && (
                    <Button variant="ghost" icon={<Plus className="size-4" />} aria-label={`${DAY_LABELS[day]} için saat aralığı ekle`} onClick={() => set(day, [...slots, { open: '12:00', close: '23:00' }])}>
                      Aralık
                    </Button>
                  )}
                </span>
              </div>
              {slots.map((slot, i) => (
                <div key={i} className="mt-1 flex items-center gap-2">
                  {(['open', 'close'] as const).map((k) => (
                    <Input
                      key={k}
                      type="time"
                      required
                      aria-label={`${DAY_LABELS[day]} ${k === 'open' ? 'açılış' : 'kapanış'}`}
                      value={slot[k]}
                      onChange={(e) => set(day, slots.map((s, j) => (j === i ? { ...s, [k]: e.target.value } : s)))}
                    />
                  ))}
                  <IconButton label="Aralığı sil" onClick={() => set(day, slots.filter((_, j) => j !== i))}><Trash2 className="size-4" /></IconButton>
                </div>
              ))}
            </li>
          );
        })}
      </ul>
    </SettingsForm>
  );
}

const PREFS = [
  ['lowStock', 'Azalan stok', 'Malzeme asgari seviyenin altına inince'],
  ['lateTicket', 'Geciken fiş', 'Hazırlama hedefi aşılınca'],
  ['newReservation', 'Yeni rezervasyon', 'Rezervasyon girildiğinde'],
  ['soldOut', 'Tükenen ürün', 'Ürün "tükendi" işaretlenince'],
] as const;

export function NotificationsForm({ settings }: { settings: Settings }) {
  const save = useSave();
  const [prefs, setPrefs] = useState(settings.notificationPrefs);
  return (
    <SettingsForm save={save} onSubmit={() => save.mutate({ notificationPrefs: prefs })}>
      {PREFS.map(([key, label, description]) => (
        <Switch key={key} label={label} description={description} checked={prefs[key] ?? true} onCheckedChange={(v) => setPrefs({ ...prefs, [key]: v })} />
      ))}
    </SettingsForm>
  );
}

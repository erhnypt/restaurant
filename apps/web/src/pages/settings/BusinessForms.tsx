import { businessDate, WEEKDAY_KEYS, type OpeningHours, type Settings, type SettingsUpdate } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import {
  Armchair, Bell, Building2, CalendarClock, ChefHat, Clock, Copy, Hash, Hourglass, Landmark, Mail, MapPin, Package, Percent,
  Phone, Plus, Star, Store, Timer, Trash2, Users, Ban, type LucideIcon,
} from 'lucide-react';
import { useState, type ComponentProps, type FormEvent, type ReactNode } from 'react';
import { useSession } from '../../app/session';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { qk } from '../../lib/queryKeys';
import { errorMessage } from '../../lib/queryClient';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, ErrorState, FormError, IconButton, Input, NumberStepper, PageSkeleton, Select, Switch } from '../../ui';
import { FieldRow, Row, Section } from './Section';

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

type SectionProps = Omit<ComponentProps<typeof Section>, 'children'>;

/** Kart + form; "Kaydet" değişiklik yokken pasiftir. */
function SettingsForm({ save, dirty, onSubmit, children, ...section }: SectionProps & {
  save: ReturnType<typeof useSave>; dirty: boolean; onSubmit: () => void; children: ReactNode;
}) {
  const { canWrite } = useSession();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };
  return (
    <Section {...section}>
      <form onSubmit={submit}>
        <fieldset disabled={!canWrite('settings.write')} className="min-w-0 divide-y divide-line">{children}</fieldset>
        <FormError>{save.error ? errorMessage(save.error) : null}</FormError>
        <div className="mt-2 flex justify-end">
          <Button type="submit" variant="primary" loading={save.isPending} disabled={!dirty || !canWrite('settings.write')}>Kaydet</Button>
        </div>
      </form>
    </Section>
  );
}

const TEXT_FIELDS = [
  ['address', 'Adres', 'Fişlerde yazılır', MapPin],
  ['phone', 'Telefon', 'Rezervasyon onayları için', Phone],
  ['email', 'E-posta', 'Misafirlere yanıt adresi', Mail],
  ['taxOffice', 'Vergi dairesi', 'İsteğe bağlı', Landmark],
  ['taxNo', 'Vergi / TC no', 'İsteğe bağlı', Hash],
] as const;

export function BusinessForm({ settings }: { settings: Settings }) {
  const save = useSave();
  const [name, setName] = useState(settings.name);
  const [values, setValues] = useState(() => Object.fromEntries(TEXT_FIELDS.map(([k]) => [k, settings[k] ?? ''])) as Record<(typeof TEXT_FIELDS)[number][0], string>);
  const dirty = name !== settings.name || TEXT_FIELDS.some(([k]) => values[k].trim() !== (settings[k] ?? ''));
  return (
    <SettingsForm
      id="isletme" icon={Building2} title="İşletme" description="Her adisyon ve rezervasyonda görünen bilgiler"
      save={save} dirty={dirty}
      onSubmit={() => save.mutate({ name, ...Object.fromEntries(TEXT_FIELDS.map(([k]) => [k, values[k].trim() || null])) })}
    >
      <FieldRow icon={Store} label="İşletme adı" description="Fiş ve onaylarda">
        <Input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      </FieldRow>
      {TEXT_FIELDS.map(([key, label, description, icon]) => (
        <FieldRow key={key} icon={icon} label={label} description={description}>
          <Input maxLength={200} value={values[key]} onChange={(e) => setValues({ ...values, [key]: e.target.value })} />
        </FieldRow>
      ))}
    </SettingsForm>
  );
}

const TARGETS: { key: 'ticketTargetMin' | 'tableTurnMin' | 'coversGoal' | 'defaultReservationMin'; label: string; min: number; max: number; step: number; hint: string; icon: LucideIcon }[] = [
  { key: 'ticketTargetMin', label: 'Fiş hazırlama hedefi (dk)', min: 1, max: 240, step: 1, hint: 'Bu süreyi aşan fiş gecikmiş sayılır', icon: Timer },
  { key: 'tableTurnMin', label: 'Masa devir hedefi (dk)', min: 10, max: 600, step: 5, hint: 'Aşan masalar salonda işaretlenir', icon: Armchair },
  { key: 'coversGoal', label: 'Günlük misafir hedefi', min: 0, max: 100000, step: 5, hint: 'Genel bakıştaki hedef', icon: Users },
  { key: 'defaultReservationMin', label: 'Varsayılan rezervasyon süresi (dk)', min: 15, max: 600, step: 15, hint: 'Yeni rezervasyonda önerilir', icon: CalendarClock },
];

export function TargetsForm({ settings }: { settings: Settings }) {
  const save = useSave();
  const [values, setValues] = useState(() => Object.fromEntries(TARGETS.map((t) => [t.key, settings[t.key]])) as Record<(typeof TARGETS)[number]['key'], number>);
  const [vat, setVat] = useState(settings.defaultVatBp / 100);
  const [per100, setPer100] = useState(settings.loyaltyPointsPer100);
  const [worth, setWorth] = useState(settings.loyaltyPointValue / 100);
  const dirty = TARGETS.some((t) => values[t.key] !== settings[t.key]) || Math.round(vat * 100) !== settings.defaultVatBp
    || per100 !== settings.loyaltyPointsPer100 || Math.round(worth * 100) !== settings.loyaltyPointValue;
  return (
    <SettingsForm
      id="hedefler" icon={ChefHat} title="Servis hedefleri" description="Mutfak, salon ve adisyonun uyduğu hedefler"
      save={save} dirty={dirty}
      onSubmit={() => save.mutate({ ...values, defaultVatBp: Math.round(vat * 100), loyaltyPointsPer100: per100, loyaltyPointValue: Math.round(worth * 100) })}
    >
      {TARGETS.map((t) => (
        <Row key={t.key} icon={t.icon} label={t.label} description={t.hint}>
          <NumberStepper label={t.label} min={t.min} max={t.max} step={t.step} value={values[t.key]} onChange={(v) => setValues((s) => ({ ...s, [t.key]: v }))} />
        </Row>
      ))}
      <Row icon={Percent} label="Varsayılan KDV (%)" description="Yeni üründe öneri olarak gelir. Oranı mali müşavirinizle doğrulayın.">
        <NumberStepper label="Varsayılan KDV (%)" min={0} max={100} decimals={2} value={vat} onChange={setVat} />
      </Row>
      <Row icon={Star} label="100 TL'ye kazanılan puan" description="Kayıtlı müşterinin adisyonu kapanınca yazılır; 0 puanı kapatır">
        <NumberStepper label="100 TL'ye kazanılan puan" min={0} max={1000} value={per100} onChange={setPer100} />
      </Row>
      <Row icon={Star} label="1 puanın değeri (TL)" description="Puan kullanılırken adisyondan düşülür">
        <NumberStepper label="1 puanın değeri (TL)" min={0.01} max={1000} step={0.5} decimals={2} value={worth} onChange={setWorth} />
      </Row>
    </SettingsForm>
  );
}

const DAY_LABELS = { mon: 'Pazartesi', tue: 'Salı', wed: 'Çarşamba', thu: 'Perşembe', fri: 'Cuma', sat: 'Cumartesi', sun: 'Pazar' };
const DEFAULT_SLOT = { open: '12:00', close: '23:00' };

export function HoursForm({ settings }: { settings: Settings }) {
  const { tenant } = useSession();
  const save = useSave();
  const [hours, setHours] = useState<OpeningHours>(settings.openingHours);
  const [dayStart, setDayStart] = useState(String(settings.dayStartHour));
  const set = (day: keyof typeof DAY_LABELS, slots: NonNullable<OpeningHours['mon']>) => setHours((h) => ({ ...h, [day]: slots }));
  const date = businessDate(new Date(), settings.dayStartHour, tenant.timezone);
  const today = WEEKDAY_KEYS[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7]!;
  const snapshot = (h: OpeningHours) => JSON.stringify(WEEKDAY_KEYS.map((d) => (h[d] ?? []).map((s) => [s.open, s.close])));
  const dirty = snapshot(hours) !== snapshot(settings.openingHours) || Number(dayStart) !== settings.dayStartHour;
  return (
    <SettingsForm
      id="saatler" icon={Clock} title="Çalışma saatleri" description="Gün başına en çok dört aralık"
      save={save} dirty={dirty}
      onSubmit={() => save.mutate({ openingHours: hours, dayStartHour: Number(dayStart) })}
      action={
        <Button icon={<Copy className="size-4" />} onClick={() => setHours(Object.fromEntries(WEEKDAY_KEYS.map((d) => [d, (hours[today] ?? []).map((s) => ({ ...s }))])) as OpeningHours)}>
          Bugünü tüm günlere kopyala
        </Button>
      }
    >
      <FieldRow icon={Hourglass} label="İş günü başlangıcı" description="Bu saatten önceki satışlar bir önceki güne yazılır">
        <Select value={dayStart} onChange={(e) => setDayStart(e.target.value)} options={Array.from({ length: 13 }, (_, i) => ({ value: String(i), label: `${String(i).padStart(2, '0')}:00` }))} />
      </FieldRow>
      <ul className="divide-y divide-line">
        {WEEKDAY_KEYS.map((day) => {
          const slots = hours[day] ?? [];
          return (
            <li key={day} className={cn('flex flex-wrap items-start gap-x-3 gap-y-1 rounded-inner px-2 py-1.5', day === today && 'bg-surface-2')}>
              <div className="min-h-11 w-24 content-center">
                <p className="font-semibold">{DAY_LABELS[day]}</p>
                {day === today && <p className="text-xs font-bold text-status-new">Bugün</p>}
              </div>
              <Switch hideLabel label={`${DAY_LABELS[day]} açık`} checked={slots.length > 0} onCheckedChange={(open) => set(day, open ? [{ ...DEFAULT_SLOT }] : [])} />
              <div className="min-w-0 flex-1 basis-56 space-y-1 max-sm:order-1 max-sm:basis-full">
                {!slots.length && <p className="min-h-11 content-center text-muted">Kapalı</p>}
                {slots.map((slot, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    {(['open', 'close'] as const).map((k) => (
                      <Input
                        key={k}
                        type="time"
                        required
                        className="min-w-0 flex-1 px-2.5"
                        aria-label={`${DAY_LABELS[day]} ${k === 'open' ? 'açılış' : 'kapanış'}`}
                        value={slot[k]}
                        onChange={(e) => set(day, slots.map((s, j) => (j === i ? { ...s, [k]: e.target.value } : s)))}
                      />
                    ))}
                    <IconButton label="Aralığı sil" onClick={() => set(day, slots.filter((_, j) => j !== i))}><Trash2 aria-hidden className="size-4" /></IconButton>
                  </div>
                ))}
              </div>
              <IconButton label={`${DAY_LABELS[day]} için saat aralığı ekle`} disabled={slots.length >= 4} onClick={() => set(day, [...slots, { ...DEFAULT_SLOT }])}>
                <Plus aria-hidden className="size-4" />
              </IconButton>
            </li>
          );
        })}
      </ul>
    </SettingsForm>
  );
}

const PREFS = [
  ['lowStock', 'Azalan stok', 'Malzeme asgari seviyenin altına inince', Package],
  ['lateTicket', 'Geciken fiş', 'Hazırlama hedefi aşılınca', Timer],
  ['newReservation', 'Yeni rezervasyon', 'Rezervasyon girildiğinde', CalendarClock],
  ['soldOut', 'Tükenen ürün', 'Ürün "tükendi" işaretlenince', Ban],
] as const;

export function NotificationsForm({ settings }: { settings: Settings }) {
  const save = useSave();
  const [prefs, setPrefs] = useState(settings.notificationPrefs);
  const dirty = PREFS.some(([k]) => (prefs[k] ?? true) !== (settings.notificationPrefs[k] ?? true));
  return (
    <SettingsForm
      id="bildirimler" icon={Bell} title="Bildirimler" description="Hangi durumlarda uyarılacağınız"
      save={save} dirty={dirty} onSubmit={() => save.mutate({ notificationPrefs: prefs })}
    >
      {PREFS.map(([key, label, description, icon]) => (
        <Row key={key} icon={icon} label={label} description={description}>
          <Switch hideLabel label={label} checked={prefs[key] ?? true} onCheckedChange={(v) => setPrefs({ ...prefs, [key]: v })} />
        </Row>
      ))}
    </SettingsForm>
  );
}

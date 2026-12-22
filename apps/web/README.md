# @sofra/web — P5/P6 için kısa rehber

    API_PORT=3005 WEB_PORT=5175 PUBLIC_PORT=5175 npm run dev      # http://demo.localhost:5175
    API_PORT=3005 WEB_PORT=5175 npm run test:e2e -- service

## Yerleşim

| Klasör | İçerik |
|---|---|
| `surfaces/` | host'a göre router'lar (tanıtım / kiracı / platform) |
| `app/`, `ui/`, `lib/`, `styles/` | kabuk, tasarım sistemi, istemci |
| `pages/*` | sayfalar (`index.tsx` varsayılan export, tembel yüklenir) |
| `features/order-entry` | yeni sipariş çekmecesi, ürün seçici, durum etiketleri |

Tasarım şartnamesi: `docs/03-tasarim.md`. **Router'a dokunmayın.**
Yollar `/`, `/mutfak`, `/salon`, `/rezervasyonlar`, `/misafirler`, `/menu`, `/stok`, `/personel`, `/raporlar`
(hepsi `/*`). Rol izni router'da denetlenir; **plan özelliği sayfada**: `<FeatureGate feature="inventory">`.

Derin bağlantılar (kabuk bunlara yönlendirir, sayfa `useSearchParams` ile açmalı):
`/rezervasyonlar?yeni=1`, `/misafirler?yeni=1`, `/misafirler?misafir=<id>`, `/menu?yeni=1`,
`/menu?urun=<id>`, `/salon?masa=<id>`, `/salon?adisyon=<id>`, `/salon?bekleme=1`.

## Sayfa başlığı

h1'i **her zaman Shell** basar (`app/nav.ts` `title`); sayfada `<h1>` koymayın. İstatistik ve eylemler portal ile:

```tsx
import { PageActions, PageStats } from '../../app/shell/PageHead';
<PageStats><HeadStat icon={Users} value={8} label="Şu an vardiyada" badge="▲ %3" badgeTone="ready" /></PageStats>
<PageActions><SegmentedControl … /></PageActions>
```
En çok 3 `HeadStat`. Araç satırı (süzgeç + birincil düğme) sayfanın kendi ilk satırıdır. Kart aralığı `gap-4`.

## Oturum

```ts
const { user, tenant, settings, subscription, can, canWrite, hasFeature } = useSession(); // app/session
```
Yazma düğmeleri `canWrite('orders.create')` kullanır (salt okunur abonelikte false); görünürlük `can(...)`.

## API, sorgular, SSE

```ts
const board = useQuery({ queryKey: qk.orders('board'), queryFn: () => api.get<OrderBoardResponse>('/orders/board') });

const pay = useApiMutation({
  idempotent: true,                                   // Idempotency-Key isteyen uçlar
  mutationFn: (v: { checkId: string; amount: number }, { idempotencyKey }) =>
    api.post(`/checks/${v.checkId}/payments`, { method: 'cash', amount: v.amount }, { idempotencyKey }),
  invalidate: [qk.checks(), qk.floor()],
  successMessage: 'Ödeme alındı.',
});
```
- Kimlik/sürüm farklarını **mutate değişkenlerine** koyun (closure'a değil): anahtar değişkenlerden türetilir;
  ağ/5xx hatasında aynı yük aynı anahtarla yeniden gider.
- Hata bildirimi otomatik (Türkçe toast). `silent: true` ise kendiniz gösterin. `ApiError.code` ile dallanın
  (`TABLE_RESERVED_SOON` → onay → `force: true`).
- 401 yenileme, 402, şifre zorunluluğu istemcide çözülür; sayfada ele almayın.
- **Sorgu anahtarının ilk elemanı `qk` kökü olmalı.** SSE olayı `TOPIC_ROOTS` (`lib/queryKeys.ts`) üzerinden
  kökleri tazeler; kendi `refetchInterval`'ınıza gerek yok. SSE kabukta tek bağlantı olarak açık.
- İyimser güncelleme (sürükle-bırak): `onMutate`'te `cancelQueries` + `setQueryData`, hata olursa geri yazın
  (bunun için doğrudan `useMutation` da kullanabilirsiniz; hata toast'u yine otomatik).
- Liste + "daha fazla": `usePaged<T>(qk.guests('list', q), '/guests', { q })` + `<MoreButton q={list} />`.

## Bileşenler (`import { ... } from '../../ui'`)

- Yüzey: `Card` (cam), `CardTitle` (`meta`, `action`, `to`+`toLabel`), `InnerPanel`, `Tile tone=butter|peach|mint|slate|hatched|outline`, `TILE_CLASS`.
- Düğme: `Button` (primary|secondary|ghost|danger|dangerOutline|dark|white; md|lg), `IconButton`, `CircleButton`, `CircleLink` (`label` zorunlu).
- Gösterge: `HeadStat`, `StatTile` (yalnız ikincil yerler), `Chip` (neutral|primary|new|preparing|ready|slate|late), `Badge`,
  `Avatar` (`color`, `online`), `Timer`, `ProgressBar` (`value,max,tone,marker,label`), `RankRow` (`rank,title,value,amount,max,sub`),
  `Donut` (`value/max` veya `segments`, `center`, `caption`, `label`), `BarTrack` (`value,max,highlight`, yükseklik `className`).
- Seçim: `FilterChips` (`label,value,onValueChange,options:{value,label,count?,dot?,icon?}`), `SegmentedControl`, `Tabs` (`icon` isteğe bağlı).
- Form: `Field`, `Input`, `Textarea`, `Select`, `SearchInput`, `FormError`, `NumberStepper`, `QtyInput`, `MoneyInput`, `Switch` (`hideLabel`), `Checkbox`.
- Diğer: `Table` (390px'te karta döner), `Drawer` (`wide`), `Dialog`, `ConfirmDialog`, `Menu`, `Popover`, `Tooltip`, `EmptyState`, `ErrorState`, `Skeleton`/`PageSkeleton`, `PageHeader`, `ChartFrame`.

Durum etiketleri (`features/order-entry/labels`): `ORDER_META`, `TABLE_META`, `RESERVATION_META` → `{ label, tone, tile, icon }`.

```tsx
<Drawer open={!!id} onOpenChange={(o) => !o && close()} title="Masa 4" wide footer={<Button variant="primary">Ödeme al</Button>}>…</Drawer>
```

Form: react-hook-form + `@sofra/shared` şeması; API hatasını alana bağlayın.

```tsx
const form = useForm<GuestCreateBody>({ resolver: zodResolver(guestCreateBody) });
const save = useApiMutation({ silent: true, mutationFn: (b: GuestCreateBody) => api.post('/guests', b) });
<form noValidate onSubmit={form.handleSubmit((b) => save.mutate(b, { onError: (e) => applyApiError(form, e, { GUEST_PHONE_TAKEN: 'phone' }) }))}>
  <Field label="Ad" error={form.formState.errors.name?.message}><Input {...form.register('name')} /></Field>
  <FormError>{form.formState.errors.root?.message}</FormError>
</form>
```
İsteğe bağlı alanlarda boş metni `undefined` yapın (`register(..., { setValueAs: (v) => v || undefined })`).

Grafik: `ChartFrame` başlık, birim, lejant, yükleniyor/hata/boş ve tablo görünümünü verir; içine tek Recharts grafiği.

```tsx
<ChartFrame title="Saatlik ciro" unit="₺" isEmpty={!data.length} loading={q.isPending} error={q.error}
  legend={[{ label: 'Bugün', color: CHART_COLORS[0] }, { label: 'Geçen hafta', color: CHART_CONTEXT }]}
  table={{ columns: ['Saat', 'Ciro'], rows: data.map((d) => [d.hour, formatMoney(d.revenue)]) }}>
  <BarChart data={data}>
    <CartesianGrid {...chartGrid} /><XAxis dataKey="hour" {...chartAxis} /><YAxis {...chartAxis} />
    <Tooltip content={<ChartTooltip format={formatMoney} />} />
    <Bar dataKey="revenue" name="Bugün" fill={CHART_COLORS[0]} radius={[4, 4, 0, 0]} />
  </BarChart>
</ChartFrame>
```
Seri renkleri sabit sırada; tek y ekseni; iki farklı ölçek = iki grafik.

## Stil kuralları

Renk yalnızca token sınıfları (`bg-surface-2`, `text-muted`, `text-accent-text`, `text-status-late`, `var(--chart-1)`); hex yasak
(lint), Tailwind'in hazır renkleri kapalı. `bg-primary` yalnız dolgu; metin/kenar için `accent-text`. Kart: `<Card>` (veya
`glass rounded-card`). Dolu kart içinde `text-text`, `text-muted`, `bg-surface-2` kendiliğinden koyu tona döner; portal
açmayan her bileşen uyar. Köşe: `rounded-card|tile|inner|control`, hap `rounded-full`. Büyük sayı `num font-bold` (`text-4xl`).
Dokunma hedefi `min-h-11`; 40px görünen daire için `hit` yardımcı sınıfı. Biçim: `formatMoney/formatDate/formatTime/formatDuration`.
Yatay şeritte `scrollIntoView` kullanmayın (klavye gezinme başlangıcını taşır): `lib/scrollToActive`.

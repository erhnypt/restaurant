# @sofra/web — P5/P6 için kısa rehber

    API_PORT=3005 WEB_PORT=5175 PUBLIC_PORT=5175 npm run dev      # http://demo.localhost:5175
    API_PORT=3005 WEB_PORT=5175 npm run test:e2e -- service

## Yerleşim

| Klasör | İçerik | Sahip |
|---|---|---|
| `surfaces/` | host'a göre router'lar (tanıtım / kiracı / platform) | P4 |
| `app/`, `ui/`, `lib/`, `styles/` | kabuk, tasarım sistemi, istemci | P4 |
| `pages/{overview,kitchen,floor,reservations,guests}` | yer tutucu `index.tsx` | P5 |
| `pages/{menu,inventory,staff,reports}` | yer tutucu `index.tsx` | P6 |
| `features/order-entry` | `NewOrderDrawer({open,onOpenChange})` yer tutucusu | P5 |

**Router'a dokunmayın.** Her sayfa `pages/<klasör>/index.tsx` varsayılan export'udur (tembel yüklenir).
Yollar `/`, `/mutfak`, `/salon`, `/rezervasyonlar`, `/misafirler`, `/menu`, `/stok`, `/personel`, `/raporlar`
(hepsi `/*`: alt `<Routes>` kurabilirsiniz). Sayfa başlığı üst çubukta; sayfada `<h1>` koymayın.
Rol izni router'da denetlenir; **plan özelliği sayfada**: `<FeatureGate feature="inventory">` veya
`<UpgradeScreen />` (`app/gates`).

Derin bağlantılar (kabuk bunlara yönlendirir, sayfa `useSearchParams` ile açmalı):
`/rezervasyonlar?yeni=1`, `/misafirler?yeni=1`, `/misafirler?misafir=<id>`, `/menu?yeni=1`,
`/menu?urun=<id>`, `/salon?masa=<id>`, `/salon?adisyon=<id>`.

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

`Button` (variant primary|secondary|ghost|danger|dangerOutline, size md|lg, loading, icon), `IconButton` (label zorunlu),
`Field` + `Input`/`Textarea`/`Select`, `FormError`, `NumberStepper` (`decimals`), `QtyInput` (ondalıklı miktar), `MoneyInput` (kuruş), `Switch`, `Checkbox`,
`Tabs`, `SegmentedControl`, `Card`/`CardTitle`, `StatTile`, `Chip` (tone new|preparing|ready|late), `Badge`, `Avatar`,
`Timer` (since, targetMin), `Table` (390px'te karta döner), `Drawer` (wide), `Dialog`, `ConfirmDialog`, `Menu`,
`Popover`, `Tooltip`, `EmptyState`, `ErrorState`, `Skeleton`/`PageSkeleton`, `PageHeader`, `ChartFrame`.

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

Renk yalnızca token sınıfları (`bg-surface`, `text-muted`, `text-status-late`, `var(--chart-1)`); hex yasak (lint),
Tailwind'in hazır renkleri kapalı. Kart: `rounded-card border border-line bg-surface`; kontrol `rounded-control`;
gölge yalnız açılır katmanda. Büyük sayı `font-display num`. Dokunma hedefi `min-h-11`.
Biçim: `formatMoney/formatDate/formatTime/formatDuration` (`lib/format`).

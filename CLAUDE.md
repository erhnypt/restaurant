# Sofra — çok kiracılı restoran yönetimi (SaaS)

Sözleşme: `docs/02-mimari-plan.md` (bölüm 0-6). Envanter: `docs/01-tarama-raporu.md`.

## Komutlar

    npm ci
    npm run db:setup      # PG16 cluster + roller + DB (idempotent; uzak PG için PGADMIN_URL)
    npm run db:migrate
    npm run db:seed
    npm run dev           # API :3000, web :5173  →  http://{slug}.localhost:5173
    npm run typecheck && npm run lint && npm test && npm run build
    npm run openapi       # docs/openapi.json; değişiklik commit'lenir
    npm run test:e2e -- <paket>   # kendi API'si 3100, web'i 5273 (API_PORT / WEB_PORT ile değişir); dev açıkken de koşar
    npm run android:contract      # çalışan API'ye Android sözleşme denemesi (scripts/android-contract.mjs)

`0001_init.sql` değiştiyse yerel DB'yi yeniden kurun (`drop database sofra`, sonra `db:setup && db:migrate`).

`PUBLIC_SIGNUP` (varsayılan `false`) herkese açık kaydı açar; e2e `true` ile koşar.

`SIGNUP_LIMIT_PER_HOUR` yalnızca geliştirme/test içindir; üretimde her zaman 5.

## Kurallar

- Arayüz metni Türkçe, kod İngilizce. Referansın kodu, metni, adı kullanılmaz (görsel dil: `docs/03-tasarim.md`).
- `package.json`/lockfile, `packages/shared`, `migrations/0001_init.sql`, `apps/api/src/{app,config,db,plugins,lib,types}`,
  `apps/api/test/{helpers,isolation}` P1'indir; eksik bir şey varsa değiştirmeyin, bildirin.
- TypeScript `~5.9`, Playwright `1.63.0` (`playwright install` çalıştırmayın).
- `@sofra/shared` build edilmez; kaynak TS olarak import edilir (`import { ... } from '@sofra/shared'`).
- Para kuruş `number`; yanıtlarda zaman ISO metni (`iso(date)`), gün `YYYY-MM-DD`.

## API modülü yazmak

`apps/api/src/modules/<ad>/{routes,service}.ts`. `routes.ts` zaten `app.ts`'e `/api/v1` önekiyle kayıtlı.

```ts
import { idParams, orderCreateBody, orderSchema } from '@sofra/shared';
import { runIdempotent } from '../../plugins/idempotency';
import { requireAuth, requireTenant, type App } from '../../types';

export default async function routes(app: App): Promise<void> {
  app.post('/checks/:id/orders', {
    config: { permission: 'orders.create', idempotent: true },
    schema: { operationId: 'createOrder', tags: ['orders'], params: idParams, body: orderCreateBody, response: { 201: orderSchema } },
  }, (req, reply) => runIdempotent(req, reply, 201, async (tx) => {
    const tenant = requireTenant(req);
    // ... yalnızca tx kullan; notify(tx, tenant.id, 'orders', id); audit(tx, {...})
    return body;
  }));
}
```

- `config`: `permission` (veya `'authenticated'`) **ya da** `public: true`; `platform: true` (yalnızca `/platform/*`,
  `admin.` host, `sofra_pat` çerezi; giriş ucu `platform + public`); `tenant: false` (host'tan bağımsız public);
  `idempotent: true`; `feature: 'inventory'|'staff'|'reports_advanced'`; `rateLimit` (`plugins/rateLimit.ts`).
  Eksikse uygulama açılmaz. `operationId`, `tags`, `response` zorunlu. 204 için `response: { 204: noContent }`.
- DB: kiracı kodu yalnızca `withTenant(tenantId, userId, tx => ...)`. `withPlatform` yalnızca platform/public/jobs/cli.
  `insert` sırasında `tenantId` verin; `id` uuid v7 otomatik. `updated_at` tetikleyiciyle güncellenir.
- Sorgularda `tenant_id` filtresine güvenlik için gerek yok (RLS), ama **jobs/platform kodunda gerekir**.
- `tx.execute(sql...)` ham sorguda timestamptz metin döner; Drizzle `select` `Date` döner.
- `:id` rotalarında önce kaydın varlığını denetleyin (`found(row)` → 404); iş kuralı (409/422) sonra.
  `test/isolation` tüm `:param` kiracı rotalarını otomatik gezip başka kiracının kimliğiyle 404 bekler.
- Hata: `throw new AppError('TABLE_OCCUPIED')` (kodlar `shared/errors.ts`). Bilinen kısıt ihlalleri
  (masa dolu, rezervasyon/vardiya çakışması, e-posta, slug) otomatik 409'a çevrilir.
- Abonelik kapısı (402) otomatik: `/auth`, `/me`, `/subscription`, `/exports` hariç.
  `feature` rota hangi yöntem olursa olsun engeller: veri okunabilir kalacaksa yalnızca yazma rotalarına koyun.
- Plan sınırı: `assertWithinPlanLimit(tenant, 'users'|'tables', mevcutSayı)`.
- Olay: `notify(tx, tenantId, topic, id)`. `'subscription'`/`'settings'` konusu kiracı önbelleğini de temizler;
  platform kodu abonelik değiştirince `invalidateTenantCache(tenantId)` veya bu notify'ı çağırır.
- Yardımcılar (`src/lib`): `audit`, `nextCounter`, `currentBusinessDate`, `pagination`, `subscriptionSummary`,
  `createPasswordResetToken`, `hashPassword`, `iso`; `publicUrl` (`config.ts`); platform oturumu
  `createPlatformSession` + `setPlatformCookie`.
- Zamanlanmış işler `src/jobs`: `idempotency_keys` temizliği kiracı başına `withTenant` ile yapılır
  (platform rolünün o tabloda yetkisi yok).
- CSV (`text/csv`) için `reply.type(...)` verip string gönderin.
- Üretimde roller `scripts/dev-db.sh` yerine altyapıda kurulur: `sofra_owner`, `sofra_app`, `sofra_platform`
  (NOSUPERUSER NOBYPASSRLS; owner'a CREATEDB gerekmez), DB sahibi `sofra_owner`.

- `public: true` yalnızca `/public/*`, `/auth/*`, `/health`, `/meta`, `/platform/auth/*`; başka yolda uygulama açılmaz.
- Gövdeye/duruma bağlı izin: `assertPermission(req, 'orders.void')` (`plugins/permission`).
- `auth.staffId`: kullanıcının bağlı personeli. `mustChangePassword` iken `/auth` ve `/me` dışı 403 `PASSWORD_CHANGE_REQUIRED`.
- Zaman kolonları `timestamptz(3)`; yeni migration'da da öyle olmalı. Keyset imleci `(created_at, id)`.
- Platformun kiracısız işlemleri (plan CRUD, admin girişi) `audit(tx, { tenantId: null, actor: { type: 'platform' } ... })`.
- Oturum iptali: aynı transaction'da önce `users` satırını güncelle/kilitle (`FOR UPDATE`), sonra `refresh_tokens.revoked_at` yaz.
- Sayım + ekleme yarışları (plan sınırı, son owner): önce `tenant_settings` satırını `FOR UPDATE` kilitle.
- İkinci `withTenant`/`withPlatform` çağrısını açık transaction içinde yapmayın (havuz kilitlenir, atomiklik bozulur).

### Kesinleşen kurallar

- Alış maliyeti (`unitCost`, `value`, `total`) stok yanıtlarında yalnızca `inventory.write` iznine döner; şemada isteğe bağlıdır.
- Keyset imlecini `decodeKeyset` (`lib/pagination`) ile çözün; bozuk imleç `null` döner → `VALIDATION_ERROR`.
- Gecikme yalnızca `new`/`preparing` fişler için sayılır; `ready` fiş gecikmiş değildir.
- Tedarikçi yolu `/inventory/suppliers`; satın alma `/purchase-orders`.
- `Idempotency-Key` ayrıca `POST /orders/:id/items` için zorunlu.
- `POST /orders/:id/status` rota izni `orders.advance`; `to: 'cancelled'` ayrıca `orders.void` ister.
  `DELETE /orders/:id/items/:itemId` rota izni `orders.create`; fiş `new` değilse ayrıca `orders.void`.
- `POST /inventory/movements` rota izni `inventory.count`; `type: 'purchase'` veya `unitCost` ayrıca `inventory.write`.
- Silme: geçmişi olan masa, ürün, malzeme ve personel `is_active=false` yapılır; satır yalnızca geçmişi yoksa silinir.
- `POST /platform/auth/login` için `loginRateLimit` + `preHandler: loginIpLimit(app)`.

## Uç → yanıt şeması (`@sofra/shared`)

| Uçlar | Yanıt |
|---|---|
| `/sections` / `/tables`, `POST /tables/:id/clean`; `GET /floor`; `PUT /floor/layout` | `section(List)` / `table(List)`; `floorResponse`; `floorResponse` |
| `/waitlist` GET; POST,PATCH; `POST :id/seat` | `waitlistResponse`; `waitlistEntrySchema`; `checkSchema` |
| `/checks` GET; POST ve tüm `/checks/:id*` (orders, payments, discount, request-bill, move, void) | `checkListResponse`; `checkSchema` |
| `/orders/board`, `/orders`, diğer `/orders/:id*` | `orderBoardResponse`, `orderListResponse`, `orderSchema` |
| `/reservations` (+stats, :id, status, seat) | `reservationListResponse`, `reservationStatsResponse`, `reservationSchema`; seat → `checkSchema` |
| `/guests` | `guestListResponse`, `guestDetailSchema` (GET :id), diğerleri `guestSchema` |
| `/menu/*` | `category*`, `product(List)`, `productDetailSchema` (GET :id, recipe), `productSchema` (sold-out), `menuEngineeringResponse` |
| `/inventory/{ingredients,suppliers,movements}`, `/purchase-orders*` | `ingredient*`, `supplier*`, `stockMovementSchema`/`movementListResponse`, `purchaseOrder*` |
| `/staff`, `/shifts`, `copy-week` | `staffSchema`, `shiftSchema`, `copyWeekResponse` (+ `...ListResponse`) |
| `/overview`, `/activity`, `/alerts`, `/search` | `overviewResponse`, `activityResponse`, `alertsResponse`, `searchResponse` |
| `/reports/*`, `/exports/*.csv` | `salesReportResponse` … `productsReportResponse`, `csvResponse` |
| `/settings`, `/users`, `POST /users/:id/reset-password` | `settingsResponse`, `userListResponse`/`userCreateResponse`/`userSchema`, `resetLinkResponse` |
| `/subscription`, `/subscription/invoices` | `subscriptionResponse`, `subscriptionInvoicesResponse` |
| `/public/plans`, `tenants/:slug`, `slug-available`, `signup` (hepsi `public, tenant:false`) | `publicPlansResponse`, `publicTenantResponse`, `slugAvailableResponse`, `signupResponse` (201) |
| `/platform/auth/login`, `/platform/me`; `logout` | `platformAdminSchema`; `okResponse` |
| `/platform/stats`, `tenants`, `tenants/:id*` | `platformStatsResponse`, `platformTenantListResponse`, `platformTenantDetailResponse`; reset-owner → `resetOwnerResponse` |
| `POST /platform/tenants` | `platformTenantCreateResponse` (201; geçici şifre yalnızca burada) |
| `/platform/invoices*`, `plans`, `audit` | `platformInvoiceListResponse`/`platformInvoiceSchema`, `platformPlanListResponse`/`planSchema`, `platformAuditResponse` |

Silme uçları `204` (`noContent`); `DELETE /orders/:id/items/:itemId` → `orderSchema`,
`DELETE /checks/:id/payments/:paymentId` → `checkSchema`.

P3 için: platform uçlarında abonelik özeti `resolveTenant(slug)` (`plugins/tenant`) + `subscriptionSummary()`;
fatura numarası `nextval('invoice_number_seq')`; zamanlanmış işler `src/jobs/index.ts` `startJobs`.

## Test

`apps/api/test/modules/<alan>/*.test.ts`. Her koşu kendi `sofra_test_<rnd>` veritabanını kurar ve siler.
`test/helpers`: `createTestApp`, `createTestTenant`, `loginAs`, `injectAs`, `setSubscription`, `daysFromNow`,
`ownerQuery`; `helpers/fixtures.ts`: `createFixtures(tenant)` (her tabloda bir satır).
Refine/regex içeren yeni istek şeması `.meta({ example })` vermeli (izolasyon yürüyüşü örnek üretir).

# SOFRA — Mimari ve Uygulama Planı

Durum: yalnızca plan, hiçbir dosya yazılmadı. Ortamdan doğruladıklarım: repo boş, PG 16 cluster kapalı, Node 22.24, global Playwright 1.63.0, `/opt/pw-browsers` altında chromium-1243. Paket sürümlerini npm'den okudum ama birlikte kurup denemedim.

## 0. Temel kararlar

| Konu | Karar | Gerekçe |
|---|---|---|
| Backend | Fastify 5 + Zod 4 + `fastify-type-provider-zod` + `@fastify/swagger` | Tek şemadan doğrulama, tip ve OpenAPI |
| DB erişimi | Drizzle ORM (`pg` sürücüsü); migration'lar **elle yazılmış SQL**, küçük kendi runner'ımız | RLS, exclusion constraint ve GRANT'lar drizzle-kit ile temiz çıkmaz |
| Web | React 19 + Vite 8 + react-router 8 + TanStack Query 5 + Tailwind 4 + radix-ui + Recharts + `@dnd-kit/core` + react-hook-form + sonner + cmdk + lucide-react | SSR gerekmiyor |
| Web yüzeyleri | **Tek SPA, host'a göre 3 yüzey**: tanıtım / kiracı / platform | Üç ayrı uygulama gereksiz |
| Gerçek zamanlı | PostgreSQL `NOTIFY` → SSE | Redis yok. NOTIFY yalnızca commit'te teslim edilir |
| Zamanlanmış iş | API sürecinde saatlik `setInterval` + `pg_try_advisory_lock` | Kuyruk sistemi gerekmiyor |
| TypeScript | **`~5.9`'a sabitle** | `latest` = 7.x; araç zinciri uyum riski alma |
| Playwright | **`@playwright/test@1.63.0`** | Kurulu global sürümle aynı. `playwright install` çalıştırma |
| Android (Faz 3) | Öneri: Expo/React Native, `@sofra/shared` yeniden kullanılır | API Kotlin'e de uygun; karar şimdi gerekmiyor |

## 1. Klasör yapısı

```
package.json  tsconfig.base.json  .env.example  CLAUDE.md
packages/shared/src/        # @sofra/shared — kaynak TS olarak export edilir, build adımı yok
  contracts/<modül>.ts      # Zod istek/yanıt şemaları + tipler
  domain/                   # saf fonksiyonlar: money, vat, orderMachine, reservationMachine,
                            #   subscription, businessDate, permissions, slug
  errors.ts  events.ts
apps/api/
  migrations/0001_init.sql ...
  src/config.ts  app.ts  server.ts
  src/db/{pools,withTenant,withPlatform,schema,migrate}.ts
  src/plugins/{tenant,auth,permission,subscriptionGate,idempotency,errors,sse}.ts
  src/modules/<modül>/{routes,service}.ts
  src/jobs/   src/cli/{migrate,seed,create-admin,export-openapi}.ts
  test/{helpers,isolation,modules}/
apps/web/
  src/{surfaces,app,ui,lib,styles}/  src/pages/<sayfa>/
  e2e/<paket>.spec.ts  playwright.config.ts
infra/{docker-compose.yml, api.Dockerfile, caddy.Dockerfile, Caddyfile, backup/, restore.sh}
scripts/dev-db.sh           # cluster aç, rolleri ve DB'yi kur (idempotent)
docs/openapi.json           # üretilir ve commit'lenir
```

- API prod derlemesi `tsup` ile yapılır, `noExternal: ['@sofra/shared']`.
- Modüller: `auth, public, floor, menu, checks, orders, reservations, guests, waitlist, inventory, staff, reports, settings, users, activity, events, subscription, platform`.
- Kök komutlar: `db:setup, db:migrate, db:seed, dev, typecheck, lint, test, test:e2e, build, openapi`.

## 2. Çok kiracılılık

**Host çözümleme.** `BASE_DOMAIN` geliştirmede `localhost`; port atılır. `X-Forwarded-Host`'a güvenme, yalnızca `req.headers.host` kullan (Caddy Host'u korur).

| Host | Yüzey |
|---|---|
| `BASE`, `www.BASE` | tanıtım + kayıt (`PUBLIC_SIGNUP=true` ise) |
| `admin.BASE` | platform paneli (`/api/v1/platform/*` yalnızca burada) |
| `api.BASE` | mobil API; **`X-Tenant: <slug>` başlığı her kiracı isteğinde zorunlu** |
| `{slug}.BASE` | kiracı; `X-Tenant` gelirse aynı olmalı, yoksa 400 `TENANT_MISMATCH` |

- Slug: `^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$`. Türkçe karakterler dönüştürülür.
- Ayrılmış slug'lar: `www, api, admin, app, mail, static, cdn, status, destek, blog, test, demo` ve benzerleri (`demo` yalnızca seed CLI ile açılır).
- **Android akışı:** kullanıcı "İşletme kodu" (slug) girer → `GET /api/v1/public/tenants/:slug` ad döndürür → giriş yapar → slug cihazda saklanır. QR ile doldurma sonra.
- JWT'deki `tid` çözümlenen kiracıyla eşleşmezse 401.

**PostgreSQL rolleri** (hiçbiri superuser veya BYPASSRLS değil):

| Rol | Kullanım |
|---|---|
| `sofra_owner` | Tabloların sahibi, yalnızca migration |
| `sofra_app` | Kiracı istekleri; RLS'e tabi |
| `sofra_platform` | Kayıt, platform paneli, abonelik işi. Yalnızca `tenants, tenant_settings, plans, subscriptions, invoices, billing_payments, users, refresh_tokens, password_reset_tokens, platform_*, audit_logs` için GRANT + `USING (true)` politikası. **Misafir, adisyon, sipariş, stok ve personel tablolarına GRANT yok** |

**RLS kuralları**
- `tenant_id` taşıyan her tabloda RLS açık. Politika `sofra_app` için USING ve WITH CHECK: `tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid`. **`NULLIF` şart:** `SET LOCAL` sonrası havuzdaki bağlantıda değer NULL değil `''` olur ve cast patlar.
- `FORCE ROW LEVEL SECURITY` kullanılmaz: aşağıdaki SECURITY DEFINER fonksiyonunu ve owner ile veri taşımayı bozar. Karşılığında API açılışta kontrol eder; `sofra_app` superuser, BYPASSRLS veya tablo sahibi ise başlamaz.
- `withTenant(tenantId, userId, fn)`: transaction açar, `set_config('app.tenant_id', …, true)` çağırır, `fn(tx)` çalıştırır. Kiracı kodu başka yoldan DB'ye erişemez; lint kuralı ile `db/pools` importu `src/db`, `platform` ve `jobs` dışında yasak.
- Slug çözümleme: `SECURITY DEFINER resolve_tenant(slug)` (sabit `search_path`) → id, ad, saat dilimi, abonelik alanları. Böylece `sofra_app` kiracıları listeleyemez. Bellekte 30 sn önbellek.
- **FK denetimleri RLS'i atlar.** Bu yüzden tüm kiracı içi FK'ler bileşik: `(tenant_id, x_id) → (tenant_id, id)`; her üst tabloda `UNIQUE (tenant_id, id)`. Silmede `ON DELETE SET NULL (x_id)` (PG15+).

**Zorunlu sızıntı testleri (`test/isolation`)**
1. Katalog: `tenant_id` olan her tabloda RLS + politika var; olmayanlar sabit izin listesinde (`plans, platform_admins, platform_sessions, schema_migrations`; `tenants` için ayrı politika `id = app.tenant_id`).
2. Bağlamsız sorgu her tabloda 0 satır döner.
3. A bağlamında B `tenant_id`'si ile INSERT/UPDATE reddedilir.
4. A satırından B'nin kaydına FK verilemez.
5. Havuz sızıntısı: `max=1` havuzda A işlemi, ardından bağlamsız sorgu → 0 satır ve hata yok.
6. HTTP: kayıtlı tüm `:id` rotaları otomatik gezilir; B'nin kimliği A oturumuyla **404** döner. Yeni rota kendiliğinden kapsama girer.
7. A token'ı B host'unda 401; SSE'de A, B olaylarını almaz.

## 3. Kimlik doğrulama ve yetki

**Kullanıcılar kiracıya özeldir** (`UNIQUE (tenant_id, lower(email))`); global hesap yok. Nedeni: işletme sahibi personelinin şifresini sıfırlayabilir; global hesapta bu, başka işletmedeki hesabı da ele geçirmek olurdu.

**Token'lar**
- Access: JWT HS256 (`jose`), 15 dk, `{sub, tid, sid, aud:'tenant'}`. Rol token'a güvenilerek alınmaz; her istekte kullanıcı satırı transaction içinde okunur. Rol değişikliği ve pasifleştirme anında geçerli olur.
- Refresh: 256 bit rastgele, DB'de SHA-256. 30 gün, her kullanımda döner, `family_id` taşır.
- **Yeniden kullanım:** dönmüş token 30 sn içinde gelirse aynı ailede yeni çocuk üretilir (çoklu sekme, mobilde kaybolan yanıt). 30 sn sonra gelirse tüm aile iptal edilir ve denetim kaydı yazılır.
- Şifre: argon2id (`@node-rs/argon2`), en az 10 karakter.

**İstemci farkı:** `X-Client: web | android`
- `web`: `sofra_at` (Path=/api) ve `sofra_rt` (Path=/api/v1/auth) çerezleri; httpOnly, host-only, SameSite=Strict, prod'da Secure. Gövdede token dönmez.
- `android`: token'lar gövdede, istekte `Authorization: Bearer`. Cihazda Keystore destekli depo.
- **Refresh çerezle geldiyse token asla gövdede dönmez**, `X-Client` ne derse desin.
- CSRF: alt alan adları "same-site" sayıldığı için SameSite yetmez. Çerezle doğrulanan her GET dışı istekte `Origin` = istek host'u olmalı, yoksa 403.
- Hız sınırı: giriş IP + slug + e-posta için 10/dk, kayıt IP başına 5/saat. Giriş hatası tek tip: `INVALID_CREDENTIALS`.

**İzin matrisi** (`domain/permissions.ts`; API ve web aynı sabiti kullanır)

| İzin | owner | manager | cashier | waiter | kitchen |
|---|:-:|:-:|:-:|:-:|:-:|
| overview.read | ✓ | ✓ | ✓ | ✓ | – |
| orders.read | ✓ | ✓ | ✓ | ✓ | ✓ |
| orders.create | ✓ | ✓ | ✓ | ✓ | – |
| orders.advance | ✓ | ✓ | ✓ | ✓ | ✓ |
| orders.void | ✓ | ✓ | ✓ | – | – |
| checks.pay | ✓ | ✓ | ✓ | – | – |
| checks.discount | ✓ | ✓ | – | – | – |
| floor.read / floor.operate | ✓ | ✓ | ✓ | ✓ | – |
| floor.edit | ✓ | ✓ | – | – | – |
| reservations.read/write, guests.read | ✓ | ✓ | ✓ | ✓ | – |
| guests.write | ✓ | ✓ | ✓ | – | – |
| guests.erase | ✓ | ✓ | – | – | – |
| menu.read | ✓ | ✓ | ✓ | ✓ | ✓ |
| menu.soldout | ✓ | ✓ | – | – | ✓ |
| menu.write | ✓ | ✓ | – | – | – |
| inventory.read / inventory.count | ✓ | ✓ | – | – | ✓ |
| inventory.write | ✓ | ✓ | – | – | – |
| staff.read/write (ücret dahil), reports.read, exports.read | ✓ | ✓ | – | – | – |
| shifts.read | ✓ | ✓ | ✓ | ✓ | ✓ |
| settings.write | ✓ | ✓ | – | – | – |
| users.manage (manager, owner'a dokunamaz) | ✓ | ✓ | – | – | – |
| billing.read | ✓ | – | – | – | – |

- `foodCost` ve marj alanları yalnızca `menu.write` izni olana döner. Son owner silinemez, pasifleştirilemez, rolü düşürülemez.
- **Platform süper admini:** ayrı `platform_admins` tablosu, ayrı çerez (`sofra_pat`, opak oturum, 12 saat), `aud:'platform'`. İlk kayıt `cli/create-admin` ile. TOTP Faz 2. Kiracı hesabına bürünme yok.

## 4. Abonelik

**Tek doğruluk kaynağı** saf fonksiyon `computeSubscription(sub, now) → {status, access, daysLeft}`; girdi `paid_through`, `is_trial`, `cancel_at_period_end`, `manual_suspended_at`. İstek anında hesaplanır; saatlik iş aksasa da erişim doğru kalır. `subscriptions.status` yalnızca listeleme için iş tarafından eşitlenir.

| Durum | Koşul (d = `paid_through`'tan sonra geçen gün) | Erişim |
|---|---|---|
| trialing | deneme, d<0 | tam |
| active | ödenmiş, d<0 | tam |
| past_due | ödenmiş dönem bitti, 0≤d<7 | tam + uyarı bandı |
| read_only | ödeme geçmişi varsa 7≤d<21; deneme bittiyse 0≤d<14 | salt okunur |
| suspended | sonrası veya elle askı | kapalı |
| cancelled | `cancel_at_period_end` ve d≥0 | 30 gün salt okunur, sonra kapalı |

- Salt okunur: GET dışı → **402 `SUBSCRIPTION_READ_ONLY`**. Askıda: hepsi → **402 `SUBSCRIPTION_SUSPENDED`**. İkisinde de açık kalanlar: `/auth/*`, `/me`, `/subscription`, `/exports/*`.
- **Dönem:** aylık, `anchor_day` korunur (31 Oca → 28 Şub → 31 Mar). Saatlik iş `paid_through`'tan 7 gün önce faturayı açar; abonelik başına tek açık fatura (kısmi unique).
- **Ödeme alınınca** (tek transaction: payment + invoice paid + dönem): trialing, active veya past_due ise yeni dönem eski `paid_through`'tan başlar; read_only, suspended veya cancelled ise ödeme gününden. Fatura dönemi ödeme anında kesinleşir.
- Elle işaretleme: `{amount, method: bank_transfer|cash|card_manual|other, paidAt, reference, note}`; tutar tam eşleşmeli, denetim kaydı zorunlu.
- `invoices` **yasal fatura değildir**; e-Arşiv numarası `external_invoice_no` alanına girilir.
- **Sağlayıcı arayüzü** `PaymentProvider`: `id`, `createCheckout(invoice, tenant) → {url}`, `verifyWebhook(headers, rawBody) → ProviderEvent`, `refund(paymentRef, amount)`. Faz 1'de yalnızca `ManualProvider`. `UNIQUE (provider, provider_ref)` webhook tekrarını etkisiz kılar.
- **Plan sınırları:** `max_users`, `max_tables`, `features[]` (`inventory, staff, reports_advanced`). Aşım 403 `PLAN_LIMIT_REACHED`, eksik özellik 403 `FEATURE_NOT_IN_PLAN`. Plan düşünce mevcut veri silinmez, yalnızca yeni kayıt engellenir.

## 5. Veritabanı

**Genel kurallar**
- Kimlik uuid v7 (uygulamada üretilir). Zaman `timestamptz`.
- Para `bigint` kuruş, Drizzle `mode:'number'`; `pg` int8 ve numeric parser'ları Number'a çevirir.
- Miktar `numeric(12,3)`. Oranlar baz puan (`vat_rate_bp` 1000 = %10).
- Enum yerine `text + CHECK`. Aşağıdaki **[T]** = `tenant_id NOT NULL`, RLS, `UNIQUE(tenant_id,id)`. Tablolarda `created_at`; değişebilenlerde `updated_at`.

**Platform**
- `tenants`: slug unique, name, timezone='Europe/Istanbul', deleted_at. `sofra_app` için yalnızca SELECT ve UPDATE(name, updated_at).
- `plans`: code unique, name, price_monthly (KDV hariç), max_users, max_tables, features text[], is_public, sort
- `subscriptions` [T, app yalnızca SELECT]: tenant_id unique, plan_id, status, is_trial, paid_through, anchor_day, price_monthly (anlık kopya), cancel_at_period_end, manual_suspended_at, suspend_reason
- `invoices` [T, app SELECT]: subscription_id, number unique (`SFR-2026-000123`), status open|paid|void, plan_name, net, vat, total, period_start, period_end, due_at, paid_at, external_invoice_no. Unique `(subscription_id) WHERE status='open'`
- `billing_payments` [T, app SELECT]: invoice_id, provider, provider_ref, method, amount, paid_at, reference, note, recorded_by_admin_id
- `platform_admins`: email, password_hash, name, is_active. `platform_sessions`: admin_id, token_hash, expires_at

**Kimlik**
- `users` [T]: email, password_hash, name, role, is_active, must_change_password, staff_id?, last_login_at
- `refresh_tokens` [T]: user_id, family_id, token_hash unique, client, device_name, expires_at, rotated_at, revoked_at. İndeks (tenant_id, family_id)
- `password_reset_tokens` [T]: user_id, token_hash, expires_at, used_at
- `idempotency_keys` [T]: PK (tenant_id, user_id, key), method, path, request_hash, status_code, response jsonb
- `audit_logs` [T, app yalnızca SELECT/INSERT]: actor_type user|platform|system, actor_id, actor_name, action, entity_type, entity_id, data jsonb. İndeks (tenant_id, created_at desc). Etkinlik akışının da kaynağı; `data` içine misafir telefonu veya alerjisi yazılmaz.
- `tenant_settings` [T, PK tenant_id]: address, phone, email, tax_office, tax_no, day_start_hour=5, ticket_target_min=15, table_turn_min=90, covers_goal=100, default_reservation_min=120, default_vat_bp=1000, opening_hours jsonb, notification_prefs jsonb
- `counters` [T]: PK (tenant_id, kind, business_date), value. Atomik upsert ile artar.

**Salon**
- `sections` [T]: name, sort
- `dining_tables` [T]: section_id, label, seats, shape round|square|rect, x, y, w, h (ızgara birimi), needs_cleaning, assigned_staff_id?, is_active. Unique (tenant_id, label) WHERE is_active
- `waitlist_entries` [T]: guest_name, phone, party_size, quoted_min, note, status waiting|seated|left, check_id?

**Adisyon ve sipariş.** `check` = masadaki oturum ve hesap; `order` = mutfağa giden fiş. Bir adisyonda birden çok fiş olur.
- `checks` [T]: number, business_date, channel dine_in|takeaway|delivery, status open|closed|void, table_id?, guest_id?, reservation_id?, customer_name, customer_phone, delivery_address, server_staff_id?, party_size, opened_at, bill_requested_at, closed_at, subtotal, discount, discount_reason, total, tax_total, paid_total. **Unique (tenant_id, table_id) WHERE status='open'**; indeks (tenant_id, business_date), (tenant_id, status)
- `orders` [T]: check_id, number, business_date, status new|preparing|ready|served|cancelled, is_rush, note, created_by, started_at, ready_at, served_at, cancelled_at, cancel_reason, stock_deducted_at. İndeks (tenant_id, status, created_at)
- `order_items` [T]: order_id, product_id, name, station, qty int>0, unit_price, unit_cost, vat_rate_bp (hepsi anlık kopya), note, voided_at, void_reason. İndeks (tenant_id, product_id)
- `payments` [T]: check_id, method cash|card|meal_card|transfer, amount>0, received_by, voided_at

**Menü**
- `menu_categories` [T]: name, sort
- `products` [T]: category_id, name, description, price (KDV dahil), vat_rate_bp, station hot|cold|grill|oven|bar|dessert, prep_min, tags text[], sold_out_on date?, is_active. "Bugün tükendi" = `sold_out_on = bugünkü iş günü`; ertesi gün kendiliğinden kalkar.
- `recipe_items` [T]: PK (tenant_id, product_id, ingredient_id), qty

**Rezervasyon**
- `guests` [T]: name, phone (E.164), email, allergies text[], tags text[], notes, is_vip, anonymized_at. Unique (tenant_id, phone) WHERE phone not null. Ziyaret ve harcama sorguyla hesaplanır.
- `reservations` [T]: guest_id?, guest_name, phone, party_size, table_id?, starts_at, ends_at, status pending|confirmed|seated|completed|no_show|cancelled, source phone|walk_in|web|instagram|other, note, allergies text[]. CHECK ends_at>starts_at; `btree_gist` ile **EXCLUDE (tenant_id =, table_id =, tstzrange(starts_at, ends_at) &&) WHERE table_id IS NOT NULL AND status IN ('pending','confirmed','seated')**; indeks (tenant_id, starts_at)

**Stok**
- `suppliers` [T]: name, contact, phone, email, lead_days
- `ingredients` [T]: name, category, unit kg|lt|adet, on_hand, par_level, unit_cost, supplier_id?, is_active
- `stock_movements` [T, app yalnızca SELECT/INSERT]: ingredient_id, type sale|sale_reversal|purchase|count|waste, qty_delta, unit_cost, order_id?, purchase_order_id?, note, user_id. İndeks (tenant_id, ingredient_id, created_at)
- `purchase_orders` [T]: number, supplier_id, status draft|ordered|received|cancelled, expected_at, received_at, total
- `purchase_order_items` [T]: purchase_order_id, ingredient_id, qty, unit_cost

**Personel**
- `staff_members` [T]: name, department kitchen|service|bar|management, title, phone, hourly_wage, weekly_hours, color, is_active
- `shifts` [T]: staff_id, starts_at, ends_at, break_min, note. Aynı kişi için EXCLUDE ile çakışma engeli.

### Alan kuralları
- **İş günü:** Istanbul saatiyle `day_start_hour` (05:00) sınırı. Gece 01:30 bir önceki güne yazılır.
- **KDV:** fiyatlar KDV dahil. `vat = round(gross*bp/(10000+bp))`. Adisyon indirimi oranlara en büyük kalan yöntemiyle dağıtılır. Her değişiklikte adisyon satırı `FOR UPDATE` kilitlenip toplam yeniden hesaplanır.
- **Servis ücreti ve kuver ücreti koyma:** bildiğim kadarıyla 2026 başındaki düzenleme bunları yasakladı; mali müşavirle doğrulanmalı. Referanstaki "service charge" alanı bilinçli olarak yok. "Kuver" bizde yalnızca kişi sayısıdır.
- **Ciro** = kapanmış adisyonların `total` toplamı, `business_date` bazında. Açık adisyon tutarı ayrı gösterilir. Saatlik grafik `closed_at` kullanır.
- **Sipariş geçişleri:** new→preparing→ready→served. Adisyon açıkken **bir adım geri** serbest. İptal new, preparing veya ready'den. Adım atlama yok. Kalem ekleme ve silme yalnızca `new` iken; sonrası yeni fiş veya `void` (`orders.void`). Tükendi ürün eklenemez: 409 `PRODUCT_SOLD_OUT`. Fiyatı daima sunucu belirler.
- **Stok:** ilk `new→preparing`'de reçeteye göre düşer, `stock_deducted_at` yazılır. `preparing→new` ters hareketle geri alır. Preparing sonrası iptal ve void stoğu geri vermez, `restock:true` ile verir. **Stok eksiye düşebilir, satışı engellemez.** `on_hand` yalnızca `applyStockMovement()` ile, hareketle aynı transaction'da değişir; kilit sırası ingredient_id.
- **Sayım:** mutlak değer gönderilir, fark hareket olur. Teslim alma `purchase` hareketi yazar ve `unit_cost`'u ağırlıklı ortalama ile günceller; eldeki ≤0 ise yeni maliyeti alır.
- **Adisyon kapanışı:** `paid_total = total` ve tüm fişler served/cancelled ise otomatik; hem ödeme hem servis olayında kontrol edilir. Fazla ödeme 409. Masalıysa `needs_cleaning=true`, bağlı rezervasyon `completed`. Hiç siparişi olmayan adisyon `void` edilebilir.
- **Masa durumu saklanmaz, türetilir:** `bill` (bill_requested_at) > `dining` (fiş var) > `seated` (açık adisyon) > `cleaning` > `reserved` (90 dk içinde rezervasyon) > `free`.
- **Rezervasyon:** pending→confirmed|seated|cancelled; confirmed→seated|no_show|cancelled; no_show→confirmed; seated→completed. Tamamlanınca `ends_at = greatest(now(), starts_at + 1 dk)`; erken oturan misafirde ters aralık hatasını önler. `23P01` → 409 `RESERVATION_CONFLICT`. Yakın rezervasyonlu masaya oturtma 409 `TABLE_RESERVED_SOON`, `force:true` ile geçilir.

## 6. REST API `/api/v1`

**Biçimler**
- JSON camelCase; zaman ISO-8601 UTC; gün `YYYY-MM-DD`; para kuruş integer.
- Tekil yanıt nesnenin kendisi; liste `{data:[…], nextCursor?}`.
- Hata: `{error:{code, message (Türkçe), details?, requestId}}`. Kodlar: 400/422 doğrulama (`VALIDATION_ERROR`, `details:[{path,message}]`), 401, 402 abonelik, 403, 404, 409 iş kuralı, 429.
- Sayfalama keyset: `?limit=50 (en çok 200)&cursor=`. Sınırsız büyüyenlerde: checks, orders geçmişi, guests, activity, stock-movements, platform/tenants. Sipariş panosu, masa, ürün, malzeme tam liste döner.
- **Idempotency:** `Idempotency-Key` (uuid) şu uçlarda zorunlu: `POST /checks`, `/checks/:id/orders`, `/checks/:id/payments`, `/reservations`, `/waitlist`, `/inventory/movements`, `/purchase-orders`. Anahtar iş ile **aynı transaction'da** INSERT edilir; eşzamanlı tekrar unique indekste bekler ve kayıtlı yanıtı alır, işlem hata verirse anahtar da geri alınır. Aynı anahtar + farklı gövde 422 `IDEMPOTENCY_KEY_REUSED`. 48 saat sonra silinir.

**Uçlar**
```
Public     GET /health /meta(minAndroidVersion) /public/plans /public/tenants/:slug /public/slug-available
           POST /public/signup
Auth       POST /auth/login /auth/refresh /auth/logout /auth/logout-all /auth/change-password /auth/reset-password
           GET /me  (user, permissions, tenant, settings, subscription)
Overview   GET /overview   GET /activity   GET /alerts   GET /search?q=
Floor      GET /floor   CRUD /sections /tables   PUT /floor/layout   POST /tables/:id/clean
Waitlist   GET,POST /waitlist   PATCH /waitlist/:id   POST /waitlist/:id/seat
Checks     GET,POST /checks   GET,PATCH /checks/:id
           POST /checks/:id/{orders,payments,discount,request-bill,move,void}
           DELETE /checks/:id/payments/:paymentId
Orders     GET /orders/board   GET /orders   GET,PATCH /orders/:id   POST /orders/:id/status {to, restock?}
           POST /orders/:id/items   DELETE /orders/:id/items/:itemId
Reserv.    GET /reservations?from&to   GET /reservations/stats   POST   PATCH /:id   POST /:id/status   POST /:id/seat
Guests     GET,POST /guests   GET,PATCH /guests/:id   POST /guests/:id/anonymize
Menu       CRUD /menu/categories /menu/products   PUT /menu/products/:id/recipe
           POST /menu/products/:id/sold-out   GET /menu/engineering
Inventory  CRUD /inventory/ingredients /suppliers   GET,POST /inventory/movements
           GET,POST /purchase-orders   PATCH /:id   POST /:id/{order,receive,cancel}
Staff      CRUD /staff /shifts   GET /shifts?from&to   POST /shifts/copy-week
Reports    GET /reports/{sales,channels,heatmap,prime-cost,products}?from&to
Exports    GET /exports/{sales,guests}.csv   (UTF-8 BOM, ';' ayraç, formül enjeksiyonuna karşı kaçış)
Settings   GET,PATCH /settings   CRUD /users   POST /users/:id/reset-password
Billing    GET /subscription /subscription/invoices
Platform   POST /platform/auth/{login,logout}   GET /platform/me /platform/stats
           GET,POST /platform/tenants  GET /:id   PATCH /:id   POST /:id/{suspend,unsuspend,extend-trial,change-plan,reset-owner}
           GET /platform/invoices   POST /platform/invoices/:id/{pay,void}   CRUD /platform/plans   GET /platform/audit
Events     GET /events  (SSE)
```

**SSE**
- Servis katmanı transaction içinde `pg_notify('sofra_events', {tenantId, topic, id})` çağırır. API tek LISTEN bağlantısıyla dinler ve kiracıya göre dağıtır.
- Konular: `orders, checks, floor, reservations, waitlist, menu, inventory, staff, settings, subscription`. Olay yalnızca konu + kimlik taşır; istemci ilgili sorguları yeniden çeker.
- 25 sn'de bir heartbeat; bağlantı access token bitince kapanır. İstemci hata alınca refresh → yeniden bağlan → **tüm etkin sorguları tazele** (kaçan olay telafisi). SSE isteği DB transaction'ı tutmaz.
- Android ön planda aynı akışı kullanır; arka plan bildirimi FCM ile Faz 3.

**OpenAPI:** her rotada `operationId`, `tags`, tam yanıt şeması. `npm run openapi` → `docs/openapi.json`; CI'da fark varsa kırılır.

## 7. Web

**Tanıtım (`BASE`):** `/` tanıtım, `/fiyatlar`, `/kayit` (`PUBLIC_SIGNUP` kapalıyken "Kayıt kapalı" sayfası; açıkken işletme adı, slug canlı kontrol, ad, e-posta, telefon, şifre, sözleşme onayı), `/kvkk`, `/kosullar`. Kayıt bitince `https://{slug}.BASE/giris?email=` adresine gider; çerezler host-only olduğu için otomatik giriş yok.

**Kiracı (`{slug}.BASE`)**

| Yol | İçerik |
|---|---|
| `/giris`, `/sifre-belirle` | giriş |
| `/` Genel Bakış | ciro, kuver/hedef, kişi başı; saatlik grafik (geçen hafta aynı gün); mutfak özeti; salon doluluğu; yaklaşan rezervasyon; çok satan; azalan stok; etkinlik |
| `/mutfak` | 4 sütun pano (sürükle-bırak + düğme), liste, kanal/istasyon filtresi, arama, fiş çekmecesi, acil |
| `/salon` | bölümler, plan, durumlar, süre; masa çekmecesi (adisyon, sipariş ekle, hesap iste, ödeme al, taşı); bekleme listesi; **düzenleme modu** (yeni kiracı masasını buradan kurar) |
| `/rezervasyonlar`, `/misafirler` | 14 gün şeridi, masa × saat çizelgesi, liste, form; misafir defteri |
| `/menu` | kart + kârlılık görünümü, ürün formu, reçete, tükendi anahtarı |
| `/stok` | malzemeler, hızlı sayım, satın alma, tedarikçiler |
| `/personel` | haftalık çizelge, kartlar, işçilik/ciro |
| `/raporlar` | 7/30/90 gün, kanal, ısı haritası, prime cost, ürünler, CSV |
| `/ayarlar` | işletme, hedefler, saatler, bildirim, görünüm, kullanıcılar, abonelik, veri |

- Ortak: ⌘K paleti, global "Yeni" menüsü, yeni sipariş formu, abonelik bandı, askı ekranı. İzni olmayan menü gizlenir.

**Platform (`admin.BASE`):** giriş, özet (aktif, deneme, geciken, MRR), işletmeler + detay (plan, durum, ödeme işaretle, askı, deneme uzat, sahip şifre bağlantısı), faturalar, planlar, denetim.

**Tasarım sistemi.** Kullanıcı kararı: görünüm referansın yerleşimi ve görsel diliyle **aynı** olacak (önceki "bilinçli ayrışma" iptal). Referansın kodu, CSS/JS'i, logosu, adı, fotoğrafları ve metinleri alınmaz; renk değerleri ekran görüntüsüne bakılarak bizim için seçildi. Ayrıntılı şartname: `docs/03-tasarim.md`.
- **Yerleşim:** üstte marka + sekiz sekmeli hap + saat/etkinlik/bildirim/hesap; solda yüzen dock (ara, yeni sipariş, rezervasyon, bekleme listesi, tükendi, misafirler, dışa aktar, ayarlar, tema). <1024: sekmeler yapışkan şerit, dock altta hap. h1'i kabuk basar.
- **Yüzey:** lacivert zemin + iki radyal ışıma; cam kartlar; dolu "tile" kartlar (tereyağı, şeftali, nane, arduvaz). Köşe 28 (mobil 22) / tile 22 / kontrol 14; düğme ve sekmeler hap. Varsayılan tema koyu.
- **Yazı:** Urbanist (`@fontsource-variable/urbanist`); `₺` yedek fonttan gelir. Ölçek 12/13/15/17/22/28/38/44.

| Token | Açık | Koyu |
|---|---|---|
| bg / surface | #E6EBF6 / #F8F9FD | #0B1324 / #17233F |
| text / muted | #141A2E / #525B75 | #F3F5FB / #B4BDD4 |
| line-strong | #7A849F | #7885A8 |
| primary (dolgu) / on-primary | #F0B3A2 / #2A1512 | #F0B3A2 / #2A1512 |
| accent-text | #9A3D28 | #F3B9A9 |
| status-new | #735000 | #ECD193 |
| status-preparing | #9A3D28 | #F3B9A9 |
| status-ready | #14614A | #A6DCC6 |
| status-late / danger | #A8262F | #FFA3A3 |

Tile renkleri iki temada aynıdır: butter #F5E1B4→#E3C480, peach #F6CABD→#E8A390, mint #C4EAD9→#97D1B8, slate #46547C→#34406A.

- `bg-primary` yalnız dolgudur; şeftali metin/kenar için `accent-text`. Durum hiçbir zaman yalnızca renkle anlatılmaz.
- Renkler yalnızca CSS değişkeni (`styles/index.css`); bileşende hex yasak. Kontrast WCAG AA.
- Bileşenler (`src/ui`): önceki küme + HeadStat, CircleButton/CircleLink, InnerPanel, Tile, FilterChips, SearchInput, ProgressBar, RankRow, Donut, BarTrack.
- Dokunma hedefi ≥44px. Mutfak panosu 1024px tablette, diğer her ekran 390px'te kullanılabilir. Sürüklenen her işin düğmeli karşılığı var.
- Sürüm 1'de fotoğraf yok; üründe ve kişide baş harf.

## 8. Dağıtım ve KVKK

**Compose servisleri:** `postgres:16` (dış porta kapalı), `migrate` (tek sefer, owner rolü), `api`, `caddy` (web dist + DNS eklentili özel derleme), `backup`.
- **Caddy:** `BASE, *.BASE` için wildcard sertifika. Wildcard **DNS-01 zorunlu**; Cloudflare varsayılan. `/api/*` → api:3000, SSE tamponlanmaz; kalanı SPA fallback. HSTS ve CSP başlıkları.
- **Yedek:** her gece `pg_dump -Fc` (yalnızca backup kapsayıcısında ayrı `BYPASSRLS` salt-okur rol), `age` ile şifreleme, `rclone` ile sunucu dışına; 7 günlük, 4 haftalık, 6 aylık. `restore.sh` ve aylık geri yükleme denemesi.
- **Ortam değişkenleri:** `NODE_ENV, BASE_DOMAIN, PUBLIC_SCHEME, PUBLIC_PORT, API_PORT, DATABASE_URL_OWNER (yalnızca migrate), PUBLIC_SIGNUP (varsayılan false), DATABASE_URL_APP, DATABASE_URL_PLATFORM, JWT_SECRET (≥32 bayt), TRIAL_DAYS, SAAS_VAT_BP, LOG_LEVEL, CLOUDFLARE_API_TOKEN, ACME_EMAIL, BACKUP_AGE_RECIPIENT, RCLONE_REMOTE`. Zod ile açılışta doğrulanır; prod'da varsayılan sır yok.
- **Sınır:** bu ortamda Docker daemon yok; imaj derlemesi ve TLS **bu oturumda doğrulanamaz**, ilk VPS kurulumunda denenmeli.

**KVKK** (hukukçu onayı gerekir)
- İşletme veri sorumlusu, biz veri işleyeniz: kayıtta veri işleme sözleşmesi, sitede aydınlatma metni.
- Alerji bilgisi sağlık verisi sayılabilir: isteğe bağlı alan, formda açık rıza uyarısı, loglara yazılmaz.
- `anonymize` ad, telefon, e-posta, not ve alerjiyi hem misafirden hem rezervasyon/adisyon kopyalarından siler; tutarlar kalır.
- Log'da telefon, e-posta, token maskelenir. Erişim logu 90 gün. Askıya alınan kiracı verisi 90 gün sonra silinmeye aday, silme elle onaylı.
- Sunucu ve yedek yeri tercihen Türkiye; yurt dışıysa aktarım şartları. VERBİS yükümlülüğü ve 72 saat ihlal bildirimi süreci.
- Ürün yazarkasa/ÖKC değildir; ekranda ve çıktıda "Mali değeri yoktur".

## 9. İş paketleri (Faz 1)

```
P1 ──► P2, P3, P4 (paralel) ──► P5, P6 (paralel) ──► Opus son kapı
```

**Tüm ajanlar için kurallar**
1. Yalnızca kendi klasörlerine yaz. Başka paketin dosyası gerekiyorsa değiştirme, raporla.
2. `package.json` ve lockfile yalnızca P1'in; bağımlılıkların **tamamını** P1 kurar.
3. P1'den sonra `packages/shared` ve `migrations/0001` donuk. Eksik sözleşme Opus'a bildirilir; Opus düzeltir ve ilgili ajanlara duyurur.
4. Commit'i yalnızca Opus atar.
5. Test DB'si süreç başına rastgele adlı (`sofra_test_<rnd>`) ve sonunda silinir. Geliştirme DB'si ve port pakete özel: P2 3002, P3 3003, P4 3004/5174, P5 3005/5175, P6 3006/5176.
6. Arayüz metni Türkçe, kod İngilizce. Referansın kodu, metni, adı, rengi kullanılmaz.
7. Raporda çalıştırılan komutların gerçek çıktısı ve bilinen eksikler yer alır.

### P1 — Temel (tek başına, önce)
- **Dosyalar:** kök yapılandırma, `CLAUDE.md`, `scripts/`, `packages/shared/**`, `apps/api/{migrations,src/config,app,server,db,plugins}`, `src/modules/{auth,events}`, `src/cli/{migrate,export-openapi}`, `test/{helpers,isolation}`; `apps/web` için yalnızca package.json, vite/playwright yapılandırması ve boş giriş.
- **İş:** tüm şema (Bölüm 5), tüm Zod sözleşmeleri (Bölüm 6), tüm saf alan fonksiyonları, roller/RLS, eklentiler, auth, SSE. Diğer modüllerin **boş** `routes.ts` dosyalarını oluşturup `app.ts`'e kaydeder; P2/P3 `app.ts`'e dokunmaz. Test yardımcıları: `createTestTenant()`, `loginAs(role)`, `injectAs()`.
- **Kabul:** boş makinede `db:setup && db:migrate` çalışır; Bölüm 2'deki 7 sızıntı testi yeşil (6. test sonradan eklenen rotaları kendiliğinden kapsar); refresh rotasyonu, 30 sn tolerans ve aile iptali, Origin denetimi, çerezli refresh'in gövdede token döndürmemesi testli; idempotency eşzamanlı iki istekte tek kayıt; Drizzle şeması ile gerçek DB kolonlarını karşılaştıran test; alan fonksiyonlarında ay sonu, KDV yuvarlama, gece yarısı sonrası iş günü testli.
- **Doğrulama:** `npm ci && npm run db:setup && npm run db:migrate && npm run typecheck && npm run lint && npm test && npm run openapi`

### P2 — API: restoran operasyonu
- **Dosyalar:** `apps/api/src/modules/{floor,waitlist,checks,orders,reservations,guests,menu,inventory}`, `apps/api/test/modules/ops/**`
- **Girdi:** P1 sözleşmeleri, `withTenant`, alan fonksiyonları.
- **Kabul:** uçlar sözleşmeye uyar. Test edilen senaryolar: oturt → 2 fiş → hazırla (stok düşer) → geri al (stok döner) → servis → parçalı ödeme → otomatik kapanış → masa temizlik; aynı masaya eşzamanlı iki oturtmadan biri 409; çakışan rezervasyon 409, bitişik saat serbest; tükendi ürün reddi; reçeteli ürün iptalinde `restock`; teslim almada ağırlıklı ortalama; her modülde en az bir izin reddi; istemcinin gönderdiği fiyat yok sayılır.
- **Doğrulama:** `npm test -w apps/api && npm run typecheck && npm run lint`

### P3 — API: işletme yönetimi, platform, abonelik, seed, dağıtım
- **Dosyalar:** `apps/api/src/modules/{staff,reports,settings,users,activity,public,subscription,platform}` (overview, alerts, search, exports `reports` ve `activity` içinde), `src/jobs/**`, `src/cli/{seed,create-admin}.ts`, `test/modules/business/**`, `infra/**`, `.github/workflows/ci.yml`, `docs/dagitim.md`
- **Seed:** `demo` (90 günlük tutarlı geçmiş, bugünkü canlı servis, ~18 masa, ~30 ürün, reçeteler, ~40 malzeme, ~12 personel; tamamen özgün Türkçe veri, saatler çalıştırma anına göre) ve `ikinci` (küçük kiracı). Her rol için demo kullanıcı; `NODE_ENV=production`'da seed reddedilir.
- P2 ile paralel çalışır; P2 uçlarını çağırmaz, testte tabloya doğrudan veri yazar.
- **Kabul:** sabit veriyle rapor rakamları elle hesaplanmış beklenen değerlere eşit; abonelik durumlarının tamamı sahte saatle testli (salt okunurda GET 200 / POST 402, ödeme sonrası anında açılma — önbellek temizlenir); iş iki kez çalışınca tek fatura; kayıt → giriş uçtan uca; plan sınırı 403; platform rolü `guests` tablosunu okuyamaz; CSV kaçışı testli; seed iki kez çalışabilir.
- **Doğrulama:** P2 ile aynı + `npm run db:seed`; `docker compose config` (CLI varsa).

### P4 — Web temeli, tanıtım, platform paneli
- **Dosyalar:** `apps/web/src/{surfaces,app,ui,lib,styles}`, `src/pages/{auth,marketing,admin,settings}`, `e2e/foundation.spec.ts`
- **İş:** tasarım sistemi, kabuk, tema, izinli gezinme, API istemcisi (tek uçuşlu refresh, hata → Türkçe bildirim, Idempotency-Key: kullanıcı eylemi başına bir kez üretilir, yeniden denemede korunur), SSE → sorgu tazeleme, 402 bandı/askı ekranı, ⌘K, üç yüzey. Tüm yolları tanımlar ve diğer sayfalar için yer tutucu bırakır (P5/P6 router'a dokunmaz). `/ayarlar` tümüyle burada.
- P2/P3 bitmeden sözleşme tipleriyle ilerler; son doğrulama gerçek API ile yapılır.
- **Kabul:** 1440 ve 390 genişlikte açık/koyu ekran görüntüleri; konsol hatası yok; klavyeyle gezinme; e2e: kayıt → giriş → çıkış, admin ödeme işaretleme → kiracı bandının kalkması; hex renk taraması temiz.
- **Doğrulama:** `npm run typecheck && npm run lint && npm run build && npm run test:e2e -- foundation`

### P5 — Web: servis ekranları
- **Dosyalar:** `apps/web/src/pages/{overview,kitchen,floor,reservations,guests}`, `src/features/order-entry/**`, `e2e/service.spec.ts`
- **Kabul:** e2e: masaya oturt → sipariş → mutfakta ilerlet → ödeme → masa temizlik; rezervasyon oluştur, çakışma mesajını gör, oturt; **iki tarayıcı bağlamında** garson siparişi mutfakta ≤2 sn'de görünür; sürükleme iyimser, hata olursa geri döner; boş kiracıda her ekran yönlendirici boş durum gösterir; mutfak rolü yalnızca izinli ekranları görür.
- **Doğrulama:** P4 ile aynı, `-- service`

### P6 — Web: işletme ekranları
- **Dosyalar:** `apps/web/src/pages/{menu,inventory,staff,reports}`, `e2e/management.spec.ts`
- **Kabul:** e2e: ürün + reçete ekle → marj görünür; tükendi işaretle; sayım yap; satın alma oluştur → teslim al → eldeki artar; vardiya ekle, çakışma reddi; rapor aralığı değiştir, CSV indir. Planda olmayan özellikte yükseltme ekranı. Grafiklerde eksen, birim, tooltip ve boş durum var.
- **Doğrulama:** P4 ile aynı, `-- management`

### Opus son kapı
1. Temiz DB'de tüm komutlar ve tüm e2e; `docs/openapi.json` güncel.
2. Güvenlik incelemesi: `withTenant` dışı erişim, GRANT listesi, çerez/Origin, izin eksik rota. Her kiracı rotası ya `permission` ya `public:true` bildirmeli; yoksa uygulama açılmaz.
3. Ekran görüntüsü turu (tüm ekranlar, iki tema, iki genişlik) ve referansa görsel yakınlık denetimi.
4. Android sözleşme denemesi: `api.` host'unda `X-Tenant` + Bearer ile giriş → sipariş → refresh → SSE, script ile.
5. Commit ve push.

**Süre daralırsa kesme sırası:** `copy-week`, menü mühendisliği görünümü, ısı haritası, rezervasyon istatistikleri. **Kesilmeyecekler:** RLS testleri, adisyon/ödeme akışı, abonelik kapısı.

## Sonraki fazlar
- **Faz 2 — satışa hazırlık:** e-posta/SMS, iyzico veya PayTR, porsiyon ve ürün seçenekleri, hesap bölme, masa birleştirme, ürün görselleri, herkese açık rezervasyon sayfası, platform TOTP, giriş-çıkış saati, iade.
- **Faz 3 — Android:** garson ve mutfak öncelikli; işletme kodu/QR, güvenli token deposu, çevrimdışı sipariş kuyruğu (mevcut Idempotency-Key ile), FCM, termal yazıcı, Play Store.
- **Faz 4:** QR menü, Yemeksepeti/Getir/Trendyol entegrasyonları, ÖKC ve e-Adisyon entegrasyonu, çok şube, özel alan adı, garson PIN'i.

## Riskler
| Risk | Önlem |
|---|---|
| P1 gecikirse hepsi bekler | P1 biter bitmez Opus sözleşmeleri inceler, sonra diğerleri başlar |
| Elle SQL ile Drizzle şeması ayrışır | Kolon karşılaştırma testi |
| Playwright–Chromium uyumsuzluğu | Sürüm 1.63.0; tutmazsa `executablePath` ile kurulu Chromium |
| `*.localhost` Node/curl'de çözülmeyebilir | API testinde `inject` + Host başlığı; tarayıcıda Chromium çözer. Vite proxy `changeOrigin:false` |
| Hız sınırı ve kiracı önbelleği bellekte | Tek API kopyası için yeterli; ikinci kopyada paylaşımlı hale getirilir |

## Varsayımlar (kullanıcı onayı bekler)
- Ad "Sofra", alan adı `sofra.example` yer tutucu. Marka ve alan adı uygunluğu araştırılmadı.
- Fiyatlar (aylık, KDV hariç, %20 KDV): Başlangıç 990 TL (5 kullanıcı, 15 masa), Profesyonel 1.990 TL (15 kullanıcı, 40 masa, stok + personel), İşletme 3.990 TL (sınırsız, gelişmiş rapor). Örnektir, pazar araştırmasına dayanmaz.
- 14 gün kartsız deneme, Profesyonel plan üzerinden. Gecikme: 7 gün tam, 14 gün salt okunur, sonra askı.
- İşletmeyi varsayılan olarak platform yöneticisi açar (`POST /platform/tenants`); `PUBLIC_SIGNUP=true` ise kayıt self-servis ve anında açılır. İlk dönemde ödeme havale/EFT, süper admin işaretler.
- Kiracı başına tek şube, TRY, Istanbul saat dilimi, yalnızca Türkçe. Gıda KDV'si %10, ürün bazında değişir (oranlar mali müşavirle doğrulanmalı).
- Tek VPS, tek API kopyası, DNS Cloudflare'de.

### Critical Files for Implementation
Hepsi yeni oluşturulacak:
- /home/user/restaurant/apps/api/migrations/0001_init.sql
- /home/user/restaurant/apps/api/src/db/withTenant.ts
- /home/user/restaurant/packages/shared/src/contracts/ (tüm sözleşmeler)
- /home/user/restaurant/packages/shared/src/domain/subscription.ts
- /home/user/restaurant/apps/api/src/app.ts

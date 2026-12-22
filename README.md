# Sofra

Restoran ve kafeler için aylık abonelikle kiralanan yönetim uygulaması. Her işletme kendi alt alan adında çalışır
(`isletme.alanadiniz.com`): sipariş, mutfak ekranı, salon planı, rezervasyon, misafir, menü ve reçete, stok ve satın alma,
personel ve vardiya, raporlar. Abonelikler `admin.` panelinden yönetilir. Android uygulaması aynı API'yi `api.` adresinden kullanacak.

Fastify + PostgreSQL 16 (satır düzeyinde kiracı yalıtımı) · React + Vite · TypeScript.

## Kendi bilgisayarında denemek (yalnızca Docker)

Docker Desktop açıkken depo klasöründe:

```sh
infra/local.sh start    # ilk seferde imajları derler, birkaç dakika sürebilir
```

Chrome, Edge ya da Firefox ile **http://demo.localhost:8080** (`sahip@demo.test` / `demo-parola-2026`) ve
**http://admin.localhost:8080** (`admin@sofra.local` / `sofra-admin-2026`). Demo verisi kendiliğinden yüklenir;
doldurulacak ayar yoktur. Yeni işletmeyi yönetim panelinde **İşletmeler → Yeni işletme** ile açarsınız;
herkese açık kayıt kapalıdır (denemek için `PUBLIC_SIGNUP=true infra/local.sh start`). Uygulama yalnızca bu bilgisayardan (127.0.0.1) erişilebilir.

| Komut | Ne yapar |
|---|---|
| `infra/local.sh stop` | Durdurur, verileriniz kalır |
| `infra/local.sh reset` | Veritabanını siler, demo verisini bugünün tarihiyle yeniden kurar |
| `infra/local.sh logs` / `status` | Günlükler / durum |

Kod güncellendiğinde `start` yeniden derler. 8080 doluysa: `SOFRA_PORT=8090 infra/local.sh start`.
Bu kurulum sunucu için değildir ([Sunucuya kurulum](#sunucuya-kurulum)).

## Geliştirme (Node ile)

Gerekenler: Node 22, PostgreSQL 16.

```sh
npm ci
npm run db:setup     # yerel PG kümesi, roller, veritabanı (başka PG için PGADMIN_URL)
npm run db:migrate
npm run db:seed      # demo verisi; yinelenince demo işletmelerini sıfırlar
npm run dev          # API :3000, web :5173
```

| Adres | Giriş |
|---|---|
| http://localhost:5173 | Tanıtım, fiyatlar (kayıt formu yalnızca `PUBLIC_SIGNUP=true` iken) |
| http://demo.localhost:5173 | `sahip@`, `mudur@`, `kasa@`, `garson@`, `mutfak@demo.test` — `demo-parola-2026` |
| http://ikinci.localhost:5173 | `sahip@ikinci.test`, `garson@ikinci.test` — `demo-parola-2026` |
| http://admin.localhost:5173 | `admin@sofra.local` — `sofra-admin-2026` |

Demo hesapları yalnızca geliştirme içindir; seed üretimde çalışmaz.

## İşletme açma

Platform yöneticisi `admin.` panelinde **İşletmeler → Yeni işletme** ile işletmeyi açar: ad, adres, sahip bilgileri, plan,
deneme günü (ya da denemesiz; ilk fatura hemen açılır). Sahibin geçici şifresi yalnızca bir kez gösterilir ve ilk girişte
değiştirilir. `PUBLIC_SIGNUP=true` verilirse ziyaretçiler de `/kayit` sayfasından işletme açabilir (varsayılan `false`).

## Denetim

```sh
npm run typecheck && npm run lint && npm test && npm run build
npm run test:e2e            # kendi API ve web sunucusunu açar
npm run android:contract    # `npm run dev` açıkken: giriş → sipariş → SSE → refresh → çıkış
```

API sözleşmesi: [`docs/openapi.json`](docs/openapi.json) (`npm run openapi` ile üretilir).

## Sunucuya kurulum

Taze bir Ubuntu 22.04/24.04 sunucuda, depo klonlandıktan sonra: `sudo infra/kurulum.sh`.
Önkoşullar (DNS, Cloudflare jetonu, deploy key) için:
[`docs/dagitim.md`](docs/dagitim.md): VPS, DNS, Docker Compose, yedek ve geri yükleme.
Mimari: [`docs/02-mimari-plan.md`](docs/02-mimari-plan.md). Kod kuralları: [`CLAUDE.md`](CLAUDE.md).

## Bilinen eksikler

- Yazarkasa/ÖKC ve e-Fatura bağlantısı yok; çıktıların mali değeri yoktur.
- Abonelik ödemesi havale/EFT ile alınır ve admin panelinden elle işaretlenir; sanal POS yok.
- E-posta/SMS gönderilmez; şifre sıfırlama bağlantısını işletme sahibi ya da platform yöneticisi iletir.
- Kapanmış adisyon yeniden açılamaz, iade girilemez. Dönem ortası plan değişikliğinde fark hesaplanmaz.
- Android uygulaması henüz yazılmadı; API'si hazır.
- Sunucu kurulumu gerçek bir VPS, alan adı ve Cloudflare sertifikasıyla henüz denenmedi (bkz. `docs/dagitim.md`).
- Tek API kopyası varsayılır (hız sınırı ve kiracı önbelleği bellekte tutulur).
- İptal edilen oturumun açık canlı bağlantısı en çok 15 dakika sürer; bağlantı yalnızca konu ve kayıt kimliği taşır.

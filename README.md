# Sofra

Restoran ve kafeler için aylık abonelikle kiralanan yönetim uygulaması. Her işletme kendi alt alan adında çalışır
(`isletme.alanadiniz.com`): sipariş, mutfak ekranı, salon planı, rezervasyon, misafir, menü ve reçete, stok ve satın alma,
personel ve vardiya, raporlar. Abonelikler `admin.` panelinden yönetilir. Android uygulaması aynı API'yi `api.` adresinden kullanacak.

Fastify + PostgreSQL 16 (satır düzeyinde kiracı yalıtımı) · React + Vite · TypeScript.

## Yerelde çalıştırma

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
| http://localhost:5173 | Tanıtım, fiyatlar, kayıt |
| http://demo.localhost:5173 | `sahip@`, `mudur@`, `kasa@`, `garson@`, `mutfak@demo.test` — `demo-parola-2026` |
| http://ikinci.localhost:5173 | `sahip@ikinci.test`, `garson@ikinci.test` — `demo-parola-2026` |
| http://admin.localhost:5173 | `admin@sofra.local` — `sofra-admin-2026` |

Demo hesapları yalnızca geliştirme içindir; seed üretimde çalışmaz.

## Denetim

```sh
npm run typecheck && npm run lint && npm test && npm run build
npm run test:e2e            # kendi API ve web sunucusunu açar
npm run android:contract    # `npm run dev` açıkken: giriş → sipariş → SSE → refresh → çıkış
```

API sözleşmesi: [`docs/openapi.json`](docs/openapi.json) (`npm run openapi` ile üretilir).

## Sunucuya kurulum

[`docs/dagitim.md`](docs/dagitim.md): VPS, DNS, Docker Compose, yedek ve geri yükleme.
Mimari: [`docs/02-mimari-plan.md`](docs/02-mimari-plan.md). Kod kuralları: [`CLAUDE.md`](CLAUDE.md).

## Bilinen eksikler

- Yazarkasa/ÖKC ve e-Fatura bağlantısı yok; çıktıların mali değeri yoktur.
- Abonelik ödemesi havale/EFT ile alınır ve admin panelinden elle işaretlenir; sanal POS yok.
- E-posta/SMS gönderilmez; şifre sıfırlama bağlantısını işletme sahibi ya da platform yöneticisi iletir.
- Kapanmış adisyon yeniden açılamaz, iade girilemez. Dönem ortası plan değişikliğinde fark hesaplanmaz.
- Android uygulaması henüz yazılmadı; API'si hazır.
- Docker imajları ve sunucu kurulumu gerçek bir VPS'te denenmedi.
- Tek API kopyası varsayılır (hız sınırı ve kiracı önbelleği bellekte tutulur).
- İptal edilen oturumun açık canlı bağlantısı en çok 15 dakika sürer; bağlantı yalnızca konu ve kayıt kimliği taşır.

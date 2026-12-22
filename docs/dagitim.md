# Dağıtım (tek VPS)

> Bu dosyalar geliştirme ortamında yalnızca `docker compose config` ile doğrulandı: Docker daemon olmadığından
> imajlar derlenmedi, Caddyfile/TLS ve yedek betikleri çalıştırılmadı. İlk kurulumu bir deneme alanında yapın.

## Gerekenler
- Docker Engine + Compose eklentisi olan bir Linux sunucu (80 ve 443 açık). KVKK için tercihen Türkiye'de.
- DNS Cloudflare'de: `A  alanadiniz.com` ve `A  *.alanadiniz.com` sunucu IP'sine, **DNS only** (gri bulut).
  Cloudflare proxy'si açılırsa istemci IP'si kaybolur ve hız sınırları herkes için ortak olur.
- Cloudflare API jetonu: yalnızca ilgili bölge için `Zone:DNS:Edit` (wildcard sertifika DNS-01 ister).
- Yedek için `age-keygen -o yedek.key` (kendi bilgisayarınızda). Açık anahtar sunucuya, özel anahtar kasaya.

## İlk kurulum
```sh
git clone <repo> sofra && cd sofra
cp infra/.env.example infra/.env && chmod 600 infra/.env   # tüm boş alanları doldurun (openssl rand -hex 32)
# sunucu dışı yedek: infra/backup/rclone/rclone.conf (rclone config ile üretin) ve RCLONE_REMOTE
alias dc='docker compose --env-file infra/.env -f infra/docker-compose.yml'
dc up -d --build
dc ps            # postgres, api: healthy; migrate: exited (0)
```
Veritabanı rolleri yalnızca **ilk** açılışta (`infra/postgres/init-roles.sh`) kurulur. Sonradan parola
değiştirmek için hem `ALTER ROLE` çalıştırın hem `infra/.env` dosyasını güncelleyin.

## İlk platform yöneticisi
```sh
dc exec api node apps/api/dist/cli/create-admin.js --email siz@alanadiniz.com --name "Ad Soyad"
```
Geçici şifre bir kez yazdırılır. Panel: `https://admin.alanadiniz.com`. Seed üretimde çalışmaz.

## Güncelleme
```sh
git pull && dc up -d --build      # migrate önce çalışır, sonra api yenilenir
```
Uygulanmış bir migration dosyası değiştirilemez; yeni `NNNN_*.sql` ekleyin. Güncellemeden önce yedek alın.

## Yedek ve geri yükleme
- Her gece 03:00'te `pg_dump -Fc`, `age` ile şifreli, `rclone` ile sunucu dışına (7 günlük, 4 haftalık, 6 aylık).
- Elle yedek: `dc exec backup backup.sh`. Hataları `dc logs backup` ile izleyin (ayrıca uyarı kurulmadı).
- **Aylık deneme:** yedeği özel anahtarın olduğu güvenli bir ortamda (sunucuda `age` kurulu olmalı) açın:
  ```sh
  docker cp "$(dc ps -q backup)":/backups/daily/<dosya> .
  infra/restore.sh <dosya> yedek.key            # sofra_restore veritabanına açar, sayıları yazdırır
  dc exec postgres dropdb -U postgres sofra_restore
  ```
  Anahtarı denemeden sonra sunucudan silin.
- Gerçek kurtarma: `dc stop api` → yedeği `sofra_restore`'a açın →
  `ALTER DATABASE sofra RENAME TO sofra_old; ALTER DATABASE sofra_restore RENAME TO sofra;` → `dc start api`.

## Ortam değişkenleri
`infra/.env.example` içinde. Uygulama açılışta doğrular; üretimde sır varsayılanı yoktur.
Havale/EFT bilgisi (`BILLING_*`) üçü birlikte verilirse abonelik ekranında görünür.

## Abonelik işletimi
- API açılışta ve saatte bir: faturayı dönem bitiminden 7 gün önce açar, 0 TL planların dönemini ilerletir,
  süresi dolan oturum/jetonları ve 48 saati geçen idempotency anahtarlarını siler.
- Ödeme havale/EFT ile alınır ve panelden işaretlenir; fatura yasal fatura değildir (e-Arşiv numarası ayrıca girilir).
- İptal edilen fatura, sonraki iş çalışmasında yeniden açılır (yeniden düzenleme).

## İşletim notları
- Tek API kopyası varsayılır: hız sınırı ve kiracı önbelleği bellektedir.
- Erişim logu 90 gün saklanmalı; Compose günlükleri boyuta göre döner, süreye göre değil.
- İzleme: `https://alanadiniz.com/api/v1/health` adresini dışarıdan yoklayın.

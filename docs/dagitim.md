# Dağıtım (tek VPS)

## Betikle kurulum (önerilen)

Taze bir **Ubuntu 22.04 / 24.04** sunucu yeterli (en az 2 GB bellek önerilir; 80 ve 443 portları açık).
Komutlarda `alanadiniz.com` yerine kendi alan adınızı, `SUNUCU_IP` yerine sunucunuzun IP adresini yazın.
Sunucuya bağlanmak için bilgisayarınızda: `ssh root@SUNUCU_IP`

### 1. Cloudflare: DNS kayıtları
Alan adınız Cloudflare'de olmalı. <https://dash.cloudflare.com> → alan adınız → **DNS → Records → Add record**, iki kayıt:

| Type | Name | IPv4 address | Proxy status |
|---|---|---|---|
| A | `@` | SUNUCU_IP | **DNS only** (gri bulut) |
| A | `*` | SUNUCU_IP | **DNS only** (gri bulut) |

Turuncu bulut (proxy) açık kalmasın: ziyaretçi IP'leri kaybolur ve hız sınırları herkes için ortak olur.
Uygulamayı bir alt alan adında yayınlayacaksanız (ör. `app.alanadiniz.com`) Name alanlarına `app` ve `*.app` yazın.

### 2. Cloudflare: API jetonu
Tüm alt alan adları için geçerli (wildcard) HTTPS sertifikası bu jetonla alınır.

1. Sağ üstteki profil → **My Profile → API Tokens → Create Token**.
2. **Create Custom Token → Get started**.
3. Permissions: `Zone` · `Zone` · `Read` satırı, **+ Add more** ile `Zone` · `DNS` · `Edit` satırı.
4. Zone Resources: `Include` · `Specific zone` · alan adınız.
5. **Continue to summary → Create Token**. Jetonu kopyalayın; bir daha gösterilmez.

"Global API Key" kullanmayın.

### 3. Sunucu: depoyu indirme
Depo özel (private) ise sunucuya yalnızca okuma yetkili bir anahtar (deploy key) tanımlayın:

```sh
sudo apt-get update && sudo apt-get install -y git
ssh-keygen -t ed25519 -f ~/.ssh/sofra_deploy -N ""
cat ~/.ssh/sofra_deploy.pub        # çıkan tek satırı kopyalayın
```
GitHub'da depo → **Settings → Deploy keys → Add deploy key** → satırı yapıştırın; **Allow write access işaretlenmesin**.
Sonra sunucuda:

```sh
printf 'Host github.com\n  IdentityFile ~/.ssh/sofra_deploy\n  IdentitiesOnly yes\n' >> ~/.ssh/config
git clone -b claude/ecstatic-archimedes-2vmado git@github.com:erhnypt/restaurant.git sofra
cd sofra
```
İlk bağlantıda "Are you sure you want to continue connecting" sorusunda, gösterilen parmak izini
[GitHub'ın yayımladığıyla](https://docs.github.com/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints)
karşılaştırıp `yes` yazın. **`-b ...` gerekli:** `main` dalında yalnızca README var. Depo herkese açıksa anahtar
gerekmez: `git clone -b claude/ecstatic-archimedes-2vmado https://github.com/erhnypt/restaurant.git sofra`

### 4. Kurulum betiği
```sh
sudo infra/kurulum.sh
```
Betik sırasıyla: Docker yoksa (onayınızla) kurar; alan adı, e-posta, Cloudflare jetonu (yazarken görünmez) ve isteğe bağlı
havale bilgisini sorar; DNS'i ve jetonu kontrol eder; sırları üretip `infra/.env` dosyasına yazar; yedek anahtarını
üretir; uygulamayı başlatır; ilk yönetici hesabını açar ve ilk yedeği alır.

İki şey **yalnızca bir kez** gösterilir, hemen saklayın:
- **Özel yedek anahtarı** — `KAYDETTIM` yazınca sunucudan silinir. Kaybolursa yedekler açılamaz.
- **Yönetici geçici şifresi** — `https://admin.alanadiniz.com` girişi.

Betiği tekrar çalıştırmak güvenlidir: mevcut ayarlar ve parolalar korunur. Yarıda kalırsa yeniden çalıştırın.
**`infra/.env` dosyasının bir kopyasını güvenli bir yerde saklayın**; veritabanı parolaları oradadır.
Bir değeri değiştirmek için `sudo nano infra/.env`, sonra `sudo infra/kurulum.sh`
(veritabanı parolalarını böyle değiştirmeyin; aşağıdaki nota bakın).

### 5. Sunucu dışı yedek
Ayarlanmadıkça yedekler **yalnızca sunucuda** durur. Sunucu kaybolursa yedek de gider.

1. [rclone](https://rclone.org/install/) ile (kendi bilgisayarınızda) `rclone config` çalıştırıp bir hedef tanımlayın
   (ör. adı `uzak` olan bir S3, Backblaze B2 ya da SFTP hedefi). `rclone config file` dosyanın yerini gösterir.
2. O dosyanın içeriğini sunucuda `infra/backup/rclone/rclone.conf` dosyasına yapıştırın (`sudo nano ...`).
3. `sudo nano infra/.env` → `RCLONE_REMOTE=uzak:sofra-yedek`, sonra `sudo infra/kurulum.sh`.
4. Deneyin: `sudo docker compose --env-file infra/.env -f infra/docker-compose.yml exec backup backup.sh`
   — "RCLONE_REMOTE boş" uyarısı çıkmamalı ve dosya hedefte görünmeli.

---

## Denenenler ve denenmeyenler

> **Ne denendi (Aralık 2026, x86_64 Linux, Docker 29 / Compose 5):** imajların derlenmesi, yığının boş veritabanından
> açılması, wildcard alt alan adları, kayıt → giriş (kayıt o sırada her zaman açıktı), `create-admin`, Caddy üzerinden SSE, güvenlik başlıkları/CSP
> altında web (konsol hatasız), `backup.sh`, `restore.sh` ve aşağıdaki kurtarma adımları. TLS, Caddy'nin iç sertifika
> otoritesiyle (`tls internal`) denendi. `infra/kurulum.sh`: aynı ortamda baştan sona ve tekrar çalıştırma;
> Cloudflare API ve DNS kontrolleri taklit yanıtlarla; Docker kurulum adımı Ubuntu 22.04/24.04 kapsayıcılarında.
> **Denenmedi:** Cloudflare DNS-01 ile gerçek sertifika, gerçek alan adı/VPS, gerçek bir `rclone` uzak hedefi
> (yalnızca yerel klasörle), 03:00 zamanlayıcısının tetiklenmesi. İlk kurulumda bunları kontrol edin.
> Kendi bilgisayarınızda denemek için `infra/local.sh start` (README); o dosyalar sunucuda kullanılmaz.

---

# Ayrıntılar ve elle kurulum

## Gerekenler
- Docker Engine + Compose eklentisi olan bir Linux sunucu (80 ve 443 açık). KVKK için tercihen Türkiye'de.
- DNS Cloudflare'de: `A  alanadiniz.com` ve `A  *.alanadiniz.com` sunucu IP'sine, **DNS only** (gri bulut).
  Cloudflare proxy'si açılırsa istemci IP'si kaybolur ve hız sınırları herkes için ortak olur.
- Cloudflare API jetonu: yalnızca ilgili bölge için `Zone:Zone:Read` ve `Zone:DNS:Edit` (wildcard sertifika DNS-01 ister).
- Yedek için `age-keygen -o yedek.key` (kendi bilgisayarınızda). Açık anahtar sunucuya, özel anahtar kasaya.

## İlk kurulum
```sh
git clone <repo> sofra && cd sofra
cp infra/.env.example infra/.env && chmod 600 infra/.env   # tüm boş alanları doldurun (openssl rand -hex 32)
# sunucu dışı yedek: infra/backup/rclone/rclone.conf (rclone config ile üretin) ve RCLONE_REMOTE
alias dc='docker compose --env-file infra/.env -f infra/docker-compose.yml'
dc up -d --build
dc ps -a         # postgres, api: healthy; migrate: exited (0)
dc logs caddy    # "certificate obtained successfully" görülmeli (ilk sertifika 1-2 dakika sürebilir)
curl https://alanadiniz.com/api/v1/health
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
- **Aylık deneme:** yedeği özel anahtarın olduğu güvenli bir ortamda açın. `restore.sh` sunucuda `age` ister
  (`apt install age`; `kurulum.sh` kurar).
  Komutlar root ister (`sudo -i` ile oturum açın; `dc` için yukarıdaki `alias` satırını girin):
  ```sh
  docker cp "$(dc ps -q backup)":/backups/daily/<dosya> .
  infra/restore.sh <dosya> yedek.key            # sofra_restore veritabanına açar, sayıları yazdırır
  dc exec postgres dropdb -U postgres sofra_restore
  ```
  Anahtarı denemeden sonra sunucudan silin.
- Gerçek kurtarma: `dc stop api` → yedeği `sofra_restore`'a açın →
  adlarını değiştirin → `dc start api`. Girişi denedikten sonra eskisini silin.
  ```sh
  dc stop api
  infra/restore.sh <dosya> yedek.key
  dc exec postgres psql -U postgres -c 'ALTER DATABASE sofra RENAME TO sofra_old' -c 'ALTER DATABASE sofra_restore RENAME TO sofra'
  dc start api
  dc exec postgres dropdb -U postgres sofra_old
  ```

## Ortam değişkenleri
`infra/.env.example` içinde. Uygulama açılışta doğrular; üretimde sır varsayılanı yoktur.
Havale/EFT bilgisi (`BILLING_*`) üçü birlikte verilirse abonelik ekranında görünür.

`PUBLIC_SIGNUP` (varsayılan `false`): kapalıyken `POST /public/signup` 403 döner ve tanıtım sitesinde kayıt bağlantıları
gizlenir; işletmeler yönetim panelinden açılır. Değiştirmek için `sudo nano infra/.env`, sonra `sudo infra/kurulum.sh`.
Bu ayarı ekleyen sürüme güncelleyen kurulumlarda da varsayılan kapalıdır.

## İşletme açma
`https://admin.alanadiniz.com` → **İşletmeler → Yeni işletme**. Sahibin geçici şifresi yalnızca o ekranda görünür; güvenli bir
kanaldan iletin. Ekran kapandıysa işletme detayındaki **Sahip şifre bağlantısı** ile yeni bağlantı üretin.

## Abonelik işletimi
- API açılışta ve saatte bir: faturayı dönem bitiminden 7 gün önce açar, 0 TL planların dönemini ilerletir,
  süresi dolan oturum/jetonları ve 48 saati geçen idempotency anahtarlarını siler.
- Ödeme havale/EFT ile alınır ve panelden işaretlenir; fatura yasal fatura değildir (e-Arşiv numarası ayrıca girilir).
- İptal edilen fatura, sonraki iş çalışmasında yeniden açılır (yeniden düzenleme).

## İşletim notları
- Güvenlik başlıkları ve yönlendirme `infra/sofra.caddy` içindedir (üretim ve yerel deneme ortak); TLS ve log `infra/Caddyfile`.
- Tek API kopyası varsayılır: hız sınırı ve kiracı önbelleği bellektedir.
- Erişim logu 90 gün saklanmalı; Compose günlükleri boyuta göre döner, süreye göre değil.
- İzleme: `https://alanadiniz.com/api/v1/health` adresini dışarıdan yoklayın.

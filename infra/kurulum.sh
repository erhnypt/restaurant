#!/usr/bin/env bash
# Sunucuya tek komutla kurulum (Ubuntu 22.04 / 24.04). Depo klasöründe:  sudo infra/kurulum.sh
# Tekrar çalıştırmak güvenlidir: infra/.env içindeki değerler korunur, sırlar yeniden üretilmez.
#
# Kontrolleri atlamak için (yalnızca ne yaptığınızı biliyorsanız):
#   SOFRA_DNS_ATLA=1        DNS kontrolünü atlar
#   SOFRA_CF_ATLA=1         Cloudflare jetonunu internetten sınamaz
#   SOFRA_COMPOSE_EK=dosya  ek bir Compose dosyası kullanır (deneme ortamları için)
set -euo pipefail
export LC_ALL=C.UTF-8 # tr_TR yerelinde büyük/küçük harf dönüşümü şaşırtmasın

here="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
env_file="$here/.env"
tmp_dir="" cevap="" yonetici="" yonetici_adi=""

bilgi() { printf '\n== %s\n' "$*"; }
uyari() { printf 'UYARI: %s\n' "$*" >&2; }
hata() {
  printf 'HATA: %s\n' "$*" >&2
  exit 1
}
temizle() { [[ -z "$tmp_dir" ]] || rm -rf "$tmp_dir"; }
trap temizle EXIT
trap 'exit 130' INT TERM

sor() { # değişken, soru, [varsayılan]
  local _cevap
  read -r -p "$2${3:+ [$3]}: " _cevap || hata "Girdi alınamadı; kurulum durduruldu."
  _cevap="${_cevap#"${_cevap%%[![:space:]]*}"}"
  _cevap="${_cevap%"${_cevap##*[![:space:]]}"}"
  printf -v "$1" '%s' "${_cevap:-${3:-}}"
}
onay() { # soru, varsayılan (e|h)
  local c
  if [[ "${2:-h}" == e ]]; then
    sor c "$1 (E/h)"
    [[ "${c:-e}" == [eE]* ]]
  else
    sor c "$1 (e/H)"
    [[ "$c" == [eE]* ]]
  fi
}

# --- Ön koşullar -------------------------------------------------------------

[[ $EUID -eq 0 ]] || exec sudo --preserve-env=SOFRA_DNS_ATLA,SOFRA_CF_ATLA,SOFRA_COMPOSE_EK,CURL_CA_BUNDLE bash "$here/kurulum.sh" "$@"
[[ -t 0 ]] || hata "Betik soru sorar; bir terminalde doğrudan çalıştırın (boru ile değil)."

. /etc/os-release
[[ "${ID:-}" == ubuntu && ("${VERSION_ID:-}" == 22.04 || "${VERSION_ID:-}" == 24.04) ]] ||
  uyari "Bu betik Ubuntu 22.04/24.04 için yazıldı (bulunan: ${PRETTY_NAME:-bilinmiyor})."

eksik=()
for p in curl openssl age; do command -v "$p" >/dev/null || eksik+=("$p"); done
[[ -e /etc/ssl/certs/ca-certificates.crt ]] || eksik+=(ca-certificates)
if ((${#eksik[@]})); then
  bilgi "Gerekli paketler kuruluyor: ${eksik[*]}"
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "${eksik[@]}" >/dev/null
fi

docker_kur() { # Docker'ın resmi apt deposu: https://docs.docker.com/engine/install/ubuntu/
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ca-certificates curl >/dev/null
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $VERSION_CODENAME stable" \
    >/etc/apt/sources.list.d/docker.list
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
}

if ! command -v docker >/dev/null; then
  bilgi "Docker kurulu değil."
  onay "Docker'ın resmi deposundan şimdi kurulsun mu?" e || hata "Docker olmadan devam edilemez."
  docker_kur
fi
if ! docker info >/dev/null 2>&1; then
  systemctl enable --now docker >/dev/null 2>&1 || true
  docker info >/dev/null 2>&1 || hata "Docker çalışmıyor. 'systemctl status docker' çıktısına bakın."
fi
docker compose version >/dev/null 2>&1 ||
  hata "'docker compose' eklentisi yok. Kurun: apt-get install docker-compose-v2 docker-buildx (Docker'ın resmi deposunda: docker-compose-plugin)."

bellek_mb=$(awk '/^(MemTotal|SwapTotal):/ { t += $2 } END { print int(t / 1024) }' /proc/meminfo)
((bellek_mb >= 1900)) || uyari "Bellek + takas alanı ${bellek_mb} MB. Derleme yarıda kalabilir; en az 2 GB önerilir (ya da takas alanı ekleyin)."

# --- infra/.env --------------------------------------------------------------

oku() { # anahtar → değeri (tırnaksız)
  local v
  [[ -f "$env_file" ]] || return 0
  v="$(sed -n "s/^$1=//p" "$env_file" | tail -n 1)"
  v="${v%$'\r'}"
  if [[ "$v" == \'*\' && ${#v} -ge 2 ]]; then
    v="${v:1:${#v}-2}"
    v="${v//\\\'/\'}"
  elif [[ "$v" == \"*\" && ${#v} -ge 2 ]]; then
    v="${v:1:${#v}-2}"
  fi
  printf '%s' "$v"
}
yaz() { # anahtar, dosyaya yazılacak ham değer
  local gecici
  gecici="$(mktemp "$env_file.XXXXXX")" # .gitignore: .env.*
  K="$1" V="$2" awk '
    index($0, ENVIRON["K"] "=") == 1 { if (!ok) print ENVIRON["K"] "=" ENVIRON["V"]; ok = 1; next }
    { print }
    END { if (!ok) print ENVIRON["K"] "=" ENVIRON["V"] }' "$env_file" >"$gecici"
  chmod 600 "$gecici"
  mv "$gecici" "$env_file"
}
tirnakla() { printf "'%s'" "${1//\'/\\\'}"; }

db_anahtarlari=(POSTGRES_PASSWORD SOFRA_OWNER_PASSWORD SOFRA_APP_PASSWORD SOFRA_PLATFORM_PASSWORD SOFRA_BACKUP_PASSWORD)

# Veritabanı parolaları yalnızca ilk açılışta kurulur: veri varken yeni parola üretmek sistemi kilitler.
if docker volume inspect sofra_pgdata >/dev/null 2>&1; then
  for k in "${db_anahtarlari[@]}"; do
    [[ -n "$(oku "$k")" ]] ||
      hata "Veritabanı verisi (sofra_pgdata) var ama infra/.env içinde $k yok. Eski infra/.env dosyasını geri koyun.
      (Verileri SİLEREK sıfırdan kurmak isterseniz: docker volume rm sofra_pgdata)"
  done
fi

alan_gecerli() {
  [[ ${#1} -le 253 && "$1" =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]+)$ ]]
}
eposta_gecerli() { [[ "$1" =~ ^[^[:space:]@\'\"\$\\#]+@[^[:space:]@\'\"\$\\#]+\.[^[:space:]@\'\"\$\\#]+$ ]]; }
# Cloudflare eklentisinin (caddy-dns/cloudflare) kabul ettiği biçimler.
jeton_gecerli() { [[ "$1" =~ ^([A-Za-z0-9_-]{35,50}|cf(ut|at)_[A-Za-z0-9_-]{32,256})$ ]]; }
iban_gecerli() { # TR IBAN, mod 97
  [[ "$1" =~ ^TR[0-9]{24}$ ]] || return 1
  local s="${1:4}2927${1:2:2}" r=0 i
  for ((i = 0; i < ${#s}; i++)); do r=$(((r * 10 + ${s:i:1}) % 97)); done
  ((r == 1))
}

yeni_env=0
[[ -f "$env_file" ]] || yeni_env=1

alan="$(oku BASE_DOMAIN)"
[[ "$alan" != sofra.example ]] || alan=""
if [[ -z "$alan" ]]; then
  bilgi "Alan adı"
  echo "Uygulamanın yayınlanacağı alan adı (ör. alanadiniz.com). İşletmeler isletme.alanadiniz.com adresinde çalışır."
  while :; do
    sor alan "Alan adı"
    alan="${alan,,}"
    alan="${alan#http://}"
    alan="${alan#https://}"
    alan="${alan%%/*}"
    alan="${alan%.}"
    alan_gecerli "$alan" && break
    echo "Geçersiz alan adı. Örnek: alanadiniz.com"
  done
fi
alan_gecerli "$alan" || hata "infra/.env içindeki BASE_DOMAIN geçersiz: $alan"

eposta="$(oku ACME_EMAIL)"
if [[ -z "$eposta" ]]; then
  while :; do
    sor eposta "Sertifika bildirimleri için e-posta (Let's Encrypt)"
    eposta_gecerli "$eposta" && break
    echo "Geçersiz e-posta."
  done
fi

jeton_sor() {
  echo "Cloudflare API jetonu (izinler: Zone / Zone / Read ve Zone / DNS / Edit). Yazarken ekranda GÖRÜNMEZ."
  while :; do
    read -r -s -p "Cloudflare API jetonu: " jeton || hata "Girdi alınamadı."
    echo
    jeton="${jeton//[[:space:]]/}"
    jeton_gecerli "$jeton" && break
    echo "Bu bir API jetonuna benzemiyor (Global API Key değil, 'API Token' olmalı). Tekrar yapıştırın."
  done
}
jeton="$(oku CLOUDFLARE_API_TOKEN)"
[[ -n "$jeton" ]] || jeton_sor

fatura_adi="" banka="" iban=""
if ((yeni_env)); then
  bilgi "Havale/EFT bilgisi (isteğe bağlı)"
  echo "İşletmelerin abonelik ekranında görünür. Atlamak için boş bırakıp Enter'a basın."
  while :; do
    sor fatura_adi "Hesap sahibi"
    [[ -n "$fatura_adi" ]] || break
    sor banka "Banka adı"
    sor iban "IBAN"
    iban="${iban//[[:space:]]/}"
    iban="${iban^^}"
    if [[ -n "$banka" && "$fatura_adi$banka" != *\\* ]] && iban_gecerli "$iban"; then break; fi
    echo "Banka adı boş ya da IBAN hatalı (TR + 24 rakam). Baştan girin; vazgeçmek için hesap sahibini boş bırakın."
    fatura_adi="" banka="" iban=""
  done
fi

# --- Cloudflare jetonu -------------------------------------------------------

cf_api() { # yol. Jeton komut satırında (ps çıktısında) görünmesin diye stdin'den verilir.
  printf 'header = "Authorization: Bearer %s"\n' "$jeton" |
    curl -sS --max-time 20 -K - "https://api.cloudflare.com/client/v4$1"
}
cf_sina() { # 0: uygun, 1: jeton/izin sorunu, 2: Cloudflare'e ulaşılamadı
  local ad="$alan" yanit kimlik
  while [[ "$ad" == *.* ]]; do
    yanit="$(cf_api "/zones?name=$ad")" || return 2
    [[ "$yanit" == *'"success":true'* ]] || { echo "Cloudflare jetonu reddetti." >&2; return 1; }
    kimlik="$(sed -n 's/.*"result":\[{"id":"\([0-9a-f]*\)".*/\1/p' <<<"$yanit")"
    if [[ -n "$kimlik" ]]; then
      yanit="$(cf_api "/zones/$kimlik/dns_records?per_page=5")" || return 2
      [[ "$yanit" == *'"success":true'* ]] || { echo "Jeton $ad bölgesinin DNS kayıtlarına erişemiyor." >&2; return 1; }
      echo "Jeton $ad bölgesini görüyor. (Yazma izni ancak sertifika alınırken belli olur.)"
      return 0
    fi
    ad="${ad#*.}"
  done
  echo "Jeton $alan için bir Cloudflare bölgesi göremiyor (Zone:Read izni ve bölge seçimi doğru mu?)." >&2
  return 1
}

if [[ -n "${SOFRA_CF_ATLA:-}" ]]; then
  uyari "Cloudflare jeton sınaması atlandı (SOFRA_CF_ATLA)."
else
  bilgi "Cloudflare jetonu sınanıyor"
  while :; do
    sonuc=0
    cf_sina || sonuc=$?
    ((sonuc != 0)) || break
    if ((sonuc == 2)); then
      onay "Cloudflare'e ulaşılamadı. Sınamadan devam edilsin mi?" h && break
      hata "Ağ bağlantısını kontrol edip tekrar çalıştırın."
    fi
    if onay "Başka bir jeton girmek ister misiniz?" e; then jeton_sor; continue; fi
    onay "Bu jetonla yine de devam edilsin mi?" h && break
    hata "Jetonu düzeltip tekrar çalıştırın."
  done
fi

# --- infra/.env yazımı -------------------------------------------------------

if ((yeni_env)); then
  (umask 077 && cp "$here/.env.example" "$env_file")
  if [[ -n "$fatura_adi" ]]; then
    yaz BILLING_ACCOUNT_NAME "$(tirnakla "$fatura_adi")"
    yaz BILLING_BANK_NAME "$(tirnakla "$banka")"
    yaz BILLING_IBAN "$iban"
  fi
fi
chmod 600 "$env_file"
yaz BASE_DOMAIN "$alan"
yaz ACME_EMAIL "$eposta"
yaz CLOUDFLARE_API_TOKEN "$jeton"
for k in JWT_SECRET "${db_anahtarlari[@]}"; do
  [[ -n "$(oku "$k")" ]] || yaz "$k" "$(openssl rand -hex 32)"
done
echo "Ayarlar: $env_file (yalnızca root okuyabilir)"

# --- DNS ---------------------------------------------------------------------

doh() { # ad, tür → yanıt adresleri. Yerel önbellek ve /etc/hosts yanıltmasın diye doğrudan 1.1.1.1.
  curl -fsS --max-time 10 -H 'accept: application/dns-json' "https://cloudflare-dns.com/dns-query?name=$1&type=$2" |
    grep -o '"data":"[0-9a-fA-F.:]*"' | cut -d'"' -f4 || true
}
dns_kontrol() {
  local ip ad adresler sorun=0
  ip="$(curl -4 -fsS --max-time 10 https://api.ipify.org || true)"
  [[ "$ip" =~ ^[0-9.]+$ ]] || { uyari "Sunucunun dış IP adresi öğrenilemedi; DNS kontrol edilemedi."; return 0; }
  echo "Bu sunucunun IP adresi: $ip"
  for ad in "$alan" "deneme-$(openssl rand -hex 3).$alan"; do
    adresler="$(doh "$ad" A | tr '\n' ' ')"
    if [[ "$adresler" != "$ip " ]]; then
      uyari "$ad → ${adresler:-kayıt yok}(beklenen: $ip)"
      sorun=1
    fi
    adresler="$(doh "$ad" AAAA | tr '\n' ' ')"
    [[ -z "$adresler" ]] || uyari "$ad için AAAA (IPv6) kaydı var: $adresler— bu sunucunun IPv6 adresi değilse silin."
  done
  if ((sorun)); then
    cat >&2 <<MSG
Cloudflare > DNS bölümünde iki kayıt olmalı (bulut simgesi GRİ, "DNS only"):
  A   $alan     $ip
  A   *.$alan   $ip
MSG
    onay "DNS hazır değil. Yine de devam edilsin mi? (kayıtları sonra da ekleyebilirsiniz)" h ||
      hata "DNS kayıtlarını ekleyip betiği yeniden çalıştırın; girdiğiniz bilgiler saklandı."
  else
    echo "DNS doğru: kök ve alt alan adları bu sunucuya çözülüyor."
  fi
}
if [[ -n "${SOFRA_DNS_ATLA:-}" ]]; then
  uyari "DNS kontrolü atlandı (SOFRA_DNS_ATLA)."
else
  bilgi "DNS kontrol ediliyor"
  dns_kontrol
fi

# --- Yedek anahtarı ----------------------------------------------------------

alici="$(oku BACKUP_AGE_RECIPIENT)"
if [[ -z "$alici" ]]; then
  bilgi "Yedek şifreleme anahtarı"
  echo "Yedekler şifrelenir. Açmak için gereken ÖZEL anahtar sunucuda tutulmaz; siz saklarsınız."
  echo "Kendi age açık anahtarınız (age1...) varsa yapıştırın; yoksa boş bırakın, şimdi üretilsin."
  while :; do
    sor alici "Açık anahtar"
    [[ -z "$alici" || "$alici" =~ ^age1[0-9a-z]{58}$ ]] && break
    echo "Geçersiz. 'age1' ile başlayan açık anahtar olmalı."
  done
  if [[ -z "$alici" ]]; then
    command -v age-keygen >/dev/null || hata "age-keygen bulunamadı: apt-get install age"
    { : >/dev/tty; } 2>/dev/null || hata "Özel anahtarı gösterecek terminal yok."
    # Bellekteki dizin: anahtar diske yazılmaz.
    tmp_dir="$(mktemp -d -p "$([[ -d /dev/shm ]] && echo /dev/shm || echo /tmp)")"
    (umask 077 && age-keygen -o "$tmp_dir/yedek.key" 2>/dev/null)
    alici="$(age-keygen -y "$tmp_dir/yedek.key")"
    # /dev/tty: çıktı bir dosyaya kaydediliyorsa bile özel anahtar oraya düşmesin.
    {
      echo
      echo "---------------- ÖZEL YEDEK ANAHTARI (yalnızca şimdi gösterilir) ----------------"
      cat "$tmp_dir/yedek.key"
      echo "---------------------------------------------------------------------------------"
      echo "Bu satırların TAMAMINI parola yöneticinize ya da güvenli bir yere kaydedin."
      echo "Kaybederseniz yedekler AÇILAMAZ."
    } >/dev/tty
    while :; do
      sor cevap "Kaydettiyseniz KAYDETTIM yazın"
      [[ "${cevap^^}" == KAYDETT[Iİ]M ]] && break
    done
    command -v shred >/dev/null && shred -u "$tmp_dir/yedek.key"
    rm -rf "$tmp_dir"
    tmp_dir=""
    printf '\033[2J\033[3J\033[H' >/dev/tty # ekranı ve kaydırma geçmişini temizle
    echo "Özel anahtar sunucudan silindi."
  fi
  yaz BACKUP_AGE_RECIPIENT "$alici"
fi

# --- Başlatma ----------------------------------------------------------------

# Kabuktaki aynı adlı değişkenler infra/.env değerlerini ezmesin.
while IFS='=' read -r k _; do
  [[ "$k" =~ ^[A-Z_][A-Z0-9_]*$ ]] && unset "$k"
done <"$env_file"

dosyalar=(-f "$here/docker-compose.yml")
[[ -z "${SOFRA_COMPOSE_EK:-}" ]] || dosyalar+=(-f "$SOFRA_COMPOSE_EK")
dc() { docker compose --env-file "$env_file" "${dosyalar[@]}" "$@"; }

if [[ -z "$(dc ps -q caddy 2>/dev/null)" ]] && command -v ss >/dev/null; then
  for p in 80 443; do
    [[ -z "$(ss -ltnH "sport = :$p")" ]] ||
      hata "$p portunu başka bir program kullanıyor (ör. nginx/apache). Durdurun: systemctl disable --now nginx apache2"
  done
fi
if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q '^Status: active'; then
  if onay "Güvenlik duvarı (ufw) açık. 80 ve 443 portlarına izin verilsin mi?" e; then
    ufw allow 80/tcp >/dev/null
    ufw allow 443 >/dev/null
  fi
fi

sorun_goster() {
  dc ps -a >&2 || true
  dc logs --tail=40 postgres migrate api caddy >&2 || true
}

bilgi "Derleniyor ve başlatılıyor (ilk seferde 5-15 dakika sürebilir)"
dc up -d --build || { sorun_goster; hata "Başlatılamadı. Yukarıdaki günlüklere bakın; sorunu giderip betiği yeniden çalıştırın."; }

bilgi "Uygulamanın hazır olması bekleniyor"
hazir=0
for _ in $(seq 60); do
  id="$(dc ps -q api)"
  if [[ -n "$id" && "$(docker inspect -f '{{.State.Health.Status}}' "$id")" == healthy &&
    -n "$(dc ps -q --status running caddy)" && -n "$(dc ps -q --status running backup)" ]]; then
    hazir=1
    break
  fi
  sleep 3
done
((hazir)) || { sorun_goster; hata "Uygulama 3 dakika içinde hazır olmadı."; }
echo "Uygulama çalışıyor."

echo "HTTPS sertifikası bekleniyor (ilk seferde 1-3 dakika)..."
sertifika=0
for _ in $(seq 48); do
  if curl -fsS --max-time 5 --resolve "$alan:443:127.0.0.1" "https://$alan/api/v1/health" >/dev/null 2>&1; then
    sertifika=1
    break
  fi
  sleep 5
done
if ((sertifika)); then
  echo "HTTPS hazır."
else
  uyari "Sertifika henüz alınamadı. Günlüğe bakın:  sudo docker compose --env-file infra/.env -f infra/docker-compose.yml logs caddy
       Sık nedenler: jetonda DNS Edit izni yok, alan adı bu Cloudflare hesabında değil. Caddy kendiliğinden yeniden dener."
fi

# --- İlk platform yöneticisi --------------------------------------------------

sayi="$(dc exec -T postgres psql -U postgres -d sofra -Atc 'select count(*) from platform_admins' </dev/null)"
if [[ "$sayi" == 0 ]]; then
  bilgi "İlk platform yöneticisi (işletmeleri ve abonelikleri yöneteceğiniz hesap)"
  while :; do
    sor yonetici "Yönetici e-postası" "$eposta"
    eposta_gecerli "$yonetici" && break
    echo "Geçersiz e-posta."
  done
  sor yonetici_adi "Ad Soyad" "Yönetici"
  dc exec -T api node apps/api/dist/cli/create-admin.js --email "$yonetici" --name "$yonetici_adi" </dev/null ||
    hata "Yönetici oluşturulamadı; betiği yeniden çalıştırın."
  echo "Geçici şifreyi ŞİMDİ kaydedin."
  sor cevap "Devam etmek için Enter"
else
  echo "Platform yöneticisi zaten var; yenisi oluşturulmadı."
fi

# --- İlk yedek -----------------------------------------------------------------

# Yalnızca hiç yedek yoksa: her çalıştırmada almak, 7 günlük geçmişi aynı günün kopyalarıyla doldururdu.
yedek_durumu=ok
if [[ -z "$(dc exec -T backup sh -c 'ls -A /backups/daily 2>/dev/null' </dev/null)" ]]; then
  bilgi "İlk yedek alınıyor"
  dc exec -T backup backup.sh </dev/null || yedek_durumu=hata
fi

# --- Özet ----------------------------------------------------------------------

komut="sudo docker compose --env-file infra/.env -f infra/docker-compose.yml"
cat <<MSG

==================== KURULUM TAMAM ====================
Tanıtım sitesi           : https://$alan
Yönetim paneli           : https://admin.$alan
İşletme adresleri        : https://<isletme>.$alan
API (Android)            : https://api.$alan/api/v1
Sağlık kontrolü          : https://$alan/api/v1/health

Sonraki adımlar
  1. Yönetim paneline geçici şifreyle girin.
  2. İşletmeler > Yeni işletme ile ilk işletmeyi açın
     (herkese açık kayıt kapalıdır; açmak için infra/.env içinde PUBLIC_SIGNUP=true).
  3. Sağlık adresini bir izleme hizmetiyle (ör. UptimeRobot) yoklayın.
  4. Özel yedek anahtarını sakladığınızdan emin olun.

Komutlar (depo klasöründe)
  Durum     : $komut ps
  Günlükler : $komut logs -f
  Elle yedek: $komut exec backup backup.sh
  Güncelleme: önce yedek alın, sonra: git pull && sudo infra/kurulum.sh
MSG

[[ "$yedek_durumu" == ok ]] || uyari "İLK YEDEK BAŞARISIZ. 'Elle yedek' komutuyla deneyip çıktıya bakın."
if [[ -z "$(oku RCLONE_REMOTE)" ]]; then
  cat >&2 <<MSG

!!! DİKKAT: Sunucu dışı yedek AYARLANMADI. Yedekler yalnızca bu sunucuda duruyor;
    disk bozulur ya da sunucu silinirse veriler de yedekler de gider.
    Ayarlamak için: docs/dagitim.md > "Sunucu dışı yedek".
MSG
elif [[ ! -s "$here/backup/rclone/rclone.conf" ]]; then
  uyari "RCLONE_REMOTE dolu ama infra/backup/rclone/rclone.conf yok; sunucu dışı yedek çalışmaz."
fi

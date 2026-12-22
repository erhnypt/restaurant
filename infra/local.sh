#!/usr/bin/env bash
# Kendi bilgisayarında tek komutla deneme (yalnızca Docker gerekir).
#   infra/local.sh start | stop | reset | status | logs
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
port="${SOFRA_PORT:-8080}"
dc() { docker compose -f "$here/docker-compose.local.yml" "$@"; }

command -v docker >/dev/null || { echo "Docker bulunamadı. Docker Desktop kurun." >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker çalışmıyor. Docker Desktop'ı açıp tekrar deneyin." >&2; exit 1; }

start() {
  echo "Başlatılıyor (ilk seferde imajlar derlenir, birkaç dakika sürebilir)..."
  dc up -d --build
  cat <<MSG

Hazır. Chrome, Edge veya Firefox ile açın:
  Tanıtım          : http://localhost:$port
  Demo işletme     : http://demo.localhost:$port     sahip@demo.test / demo-parola-2026
                     (mudur@ kasa@ garson@ mutfak@demo.test, aynı şifre)
  İkinci işletme   : http://ikinci.localhost:$port   sahip@ikinci.test / demo-parola-2026
  Yönetim paneli   : http://admin.localhost:$port    admin@sofra.local / sofra-admin-2026

Yeni işletme: Yönetim paneli > İşletmeler > Yeni işletme
Durdurmak: infra/local.sh stop    Sıfırlamak: infra/local.sh reset
MSG
}

case "${1:-start}" in
  start) start ;;
  stop) dc down ;;             # veriler kalır
  reset) dc down -v; start ;;  # veritabanını siler, demo verisini yeniden kurar
  status) dc ps -a ;;
  logs) dc logs -f --tail=100 ;;
  *) echo "Kullanım: infra/local.sh start | stop | reset | status | logs" >&2; exit 1 ;;
esac

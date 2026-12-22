#!/usr/bin/env bash
# Şifreli yedeği AYRI bir veritabanına açar (çalışan `sofra` veritabanına dokunmaz).
#   infra/restore.sh <yedek.dump.age> <age-anahtar-dosyası> [hedef-db]
set -euo pipefail
file="${1:?yedek dosyası gerekli}"
identity="${2:?age kimlik (private key) dosyası gerekli}"
db="${3:-sofra_restore}"
[[ "$db" =~ ^[a-z][a-z0-9_]*$ && "$db" != sofra && "$db" != postgres ]] || { echo "Geçersiz hedef: $db" >&2; exit 1; }

here="$(cd "$(dirname "$0")" && pwd)"
pg() { docker compose --env-file "$here/.env" -f "$here/docker-compose.yml" exec -T postgres "$@"; }

pg createdb -U postgres -O sofra_owner -T template0 -E UTF8 "$db"
age -d -i "$identity" "$file" | pg pg_restore -U postgres -d "$db" --exit-on-error
# Geri yükleme planlayıcı istatistiklerini getirmez; onsuz ilk sorgular çok yavaş olur.
pg psql -U postgres -d "$db" -qc "analyze"

echo "Geri yüklendi: $db"
pg psql -U postgres -d "$db" -Atc "select 'işletme=' || (select count(*) from tenants) || ' kullanıcı=' || (select count(*) from users) || ' adisyon=' || (select count(*) from checks)"

#!/usr/bin/env bash
# Geliştirme veritabanı: cluster'ı açar, rolleri ve DB'yi kurar. İdempotent.
# Uzak/CI Postgres için: PGADMIN_URL=postgres://postgres:...@host:5432/postgres
set -euo pipefail

DB_NAME="${DB_NAME:-sofra}"

run_psql() {
  if [[ -n "${PGADMIN_URL:-}" ]]; then
    psql "$PGADMIN_URL" -v ON_ERROR_STOP=1 -qAt "$@"
  elif [[ "$(id -u)" == "0" ]]; then
    su postgres -c "psql -v ON_ERROR_STOP=1 -qAt $(printf '%q ' "$@")"
  else
    sudo -u postgres psql -v ON_ERROR_STOP=1 -qAt "$@"
  fi
}

if [[ -z "${PGADMIN_URL:-}" ]] && command -v pg_lsclusters >/dev/null; then
  read -r ver name status < <(pg_lsclusters -h | awk 'NR==1 {print $1, $2, $4}')
  if [[ "$status" != online* ]]; then
    if [[ "$(id -u)" == "0" ]]; then pg_ctlcluster "$ver" "$name" start; else sudo pg_ctlcluster "$ver" "$name" start; fi
  fi
fi

for _ in $(seq 1 30); do run_psql -c 'select 1' >/dev/null 2>&1 && break; sleep 0.5; done

ensure_role() { # ad, parola, ek öznitelik
  if [[ "$(run_psql -c "select 1 from pg_roles where rolname='$1'")" != "1" ]]; then
    run_psql -c "create role $1 login password '$2'"
  fi
  run_psql -c "alter role $1 with login password '$2' nosuperuser nobypassrls nocreaterole $3"
}

# CREATEDB yalnızca geliştirme/test içindir (test DB'leri). Üretimde verilmez.
ensure_role sofra_owner "${SOFRA_OWNER_PASSWORD:-sofra_owner}" createdb
ensure_role sofra_app "${SOFRA_APP_PASSWORD:-sofra_app}" nocreatedb
ensure_role sofra_platform "${SOFRA_PLATFORM_PASSWORD:-sofra_platform}" nocreatedb

if [[ "$(run_psql -c "select 1 from pg_database where datname='$DB_NAME'")" != "1" ]]; then
  run_psql -c "create database $DB_NAME owner sofra_owner encoding 'UTF8' template template0"
fi

echo "Veritabanı hazır: $DB_NAME"

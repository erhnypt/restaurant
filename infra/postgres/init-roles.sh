#!/bin/bash
# İlk kurulumda (boş veri dizini) bir kez çalışır. Uygulama rolleri superuser ve BYPASSRLS değildir;
# yalnızca yedek rolü BYPASSRLS + salt okurdur ve parolası sadece backup kapsayıcısındadır.
set -euo pipefail

psql -v ON_ERROR_STOP=1 -U "${POSTGRES_USER:-postgres}" -d postgres \
  -v owner_pw="$SOFRA_OWNER_PASSWORD" -v app_pw="$SOFRA_APP_PASSWORD" \
  -v platform_pw="$SOFRA_PLATFORM_PASSWORD" -v backup_pw="$SOFRA_BACKUP_PASSWORD" <<'SQL'
CREATE ROLE sofra_owner    LOGIN PASSWORD :'owner_pw'    NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE ROLE sofra_app      LOGIN PASSWORD :'app_pw'      NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE ROLE sofra_platform LOGIN PASSWORD :'platform_pw' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE ROLE sofra_backup   LOGIN PASSWORD :'backup_pw'   NOSUPERUSER BYPASSRLS   NOCREATEDB NOCREATEROLE;
GRANT pg_read_all_data TO sofra_backup;
ALTER ROLE sofra_backup SET default_transaction_read_only = on;
CREATE DATABASE sofra OWNER sofra_owner ENCODING 'UTF8' TEMPLATE template0;
SQL

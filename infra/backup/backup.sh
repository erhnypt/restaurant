#!/bin/bash
# pg_dump -Fc → age ile şifrele → sunucu dışına kopyala. 7 günlük, 4 haftalık, 6 aylık saklanır.
set -euo pipefail
: "${BACKUP_AGE_RECIPIENT:?}"
root="${BACKUP_DIR:-/backups}"
mkdir -p "$root/daily" "$root/weekly" "$root/monthly"
file="sofra-$(date +%Y%m%d-%H%M%S).dump.age"

pg_dump -Fc | age -r "$BACKUP_AGE_RECIPIENT" >"$root/daily/$file.tmp"
mv "$root/daily/$file.tmp" "$root/daily/$file"
[[ "$(date +%u)" != 7 ]] || cp "$root/daily/$file" "$root/weekly/"
[[ "$(date +%d)" != 01 ]] || cp "$root/daily/$file" "$root/monthly/"

prune() { # klasör, saklanacak adet
  find "$root/$1" -maxdepth 1 -name '*.dump.age' | sort -r | tail -n +"$(($2 + 1))" | xargs -r rm --
}
prune daily 7
prune weekly 4
prune monthly 6

if [[ -n "${RCLONE_REMOTE:-}" ]]; then
  # sync değil copy: yerel disk kaybolursa uzak kopyalar silinmesin.
  rclone copy "$root" "$RCLONE_REMOTE"
  for tier in daily:7d weekly:28d monthly:184d; do
    rclone delete "$RCLONE_REMOTE/${tier%:*}" --min-age "${tier#*:}" 2>/dev/null || true
  done
else
  echo "UYARI: RCLONE_REMOTE boş; yedek yalnızca bu sunucuda." >&2
fi
echo "Yedek alındı: $file"

#!/bin/bash
# Her gece 03:00 (TZ) yedek. Elle: docker compose ... exec backup backup.sh
set -uo pipefail
while true; do
  now=$(date +%s)
  next=$(date -d 'today 03:00' +%s)
  ((next > now)) || next=$(date -d 'tomorrow 03:00' +%s)
  sleep $((next - now))
  backup.sh || echo "YEDEK BAŞARISIZ $(date -Iseconds)" >&2
done

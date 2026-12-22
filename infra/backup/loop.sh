#!/bin/bash
# Her gece 03:00 (TZ) yedek. Elle: docker compose ... exec backup backup.sh
set -uo pipefail
trap 'exit 0' TERM INT # PID 1: yakalanmazsa `docker stop` 10 sn bekleyip öldürür
while true; do
  now=$(date +%s)
  next=$(date -d 'today 03:00' +%s)
  ((next > now)) || next=$(date -d 'tomorrow 03:00' +%s)
  sleep $((next - now)) &
  wait $!
  backup.sh || echo "YEDEK BAŞARISIZ $(date -Iseconds)" >&2
done

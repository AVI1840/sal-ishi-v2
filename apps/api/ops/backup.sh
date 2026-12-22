#!/usr/bin/env bash
# גיבוי מוצפן. להריץ מתזמון, ולהעתיק את הקובץ לאחסון נפרד. בלי BACKUP_KEY הקובץ לא נפתח.
set -euo pipefail
: "${DATABASE_URL:?}" "${BACKUP_KEY:?}"
dir="${BACKUP_DIR:-./backups}"; mkdir -p "$dir"
out="$dir/sal-$(date -u +%Y%m%dT%H%M%SZ).dump.enc"
pg_dump --format=custom --no-owner "$DATABASE_URL" | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_KEY -out "$out"
echo "$out"

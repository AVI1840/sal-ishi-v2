#!/usr/bin/env bash
# שחזור למסד ריק. אחריו: node server.mjs --verify מול שני המסדים, ולוודא שטביעת האצבע זהה.
set -euo pipefail
: "${RESTORE_URL:?}" "${BACKUP_KEY:?}" "${1:?קובץ גיבוי}"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_KEY -in "$1" | pg_restore --no-owner --exit-on-error --dbname="$RESTORE_URL"

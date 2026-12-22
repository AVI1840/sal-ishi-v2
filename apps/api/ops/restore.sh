#!/usr/bin/env bash
# שחזור למסד ריק. אחריו: node server.mjs --verify מול שני המסדים, ולוודא שטביעת האצבע זהה.
set -euo pipefail
: "${RESTORE_URL:?}" "${BACKUP_KEY:?}" "${1:?קובץ גיבוי}"
# כלי הגיבוי יכול להיות חדש מהמסד, ואז הוא כותב הגדרה שהמסד לא מכיר. מסירים רק אותה, והכול בעסקה אחת.
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_KEY -in "$1" | pg_restore --no-owner --file=- | sed '/^SET transaction_timeout = /d' | psql --quiet --set=ON_ERROR_STOP=1 --single-transaction --output=/dev/null "$RESTORE_URL"

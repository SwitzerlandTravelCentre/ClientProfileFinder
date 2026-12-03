#!/usr/bin/env bash
set -euo pipefail
umask 077

# The operator provisions these directories and the libpq connection profile.
: "${BACKUP_DIR:?set the backup destination}" "${BACKUP_LOG_DIR:?set the log directory}"
run=$(date -u +%Y%m%dT%H%M%SZ)
log=$(mktemp "$BACKUP_LOG_DIR/backup-$run.XXXXXXXX")
log_event() {
  printf '%s %s\n' "$(date -u +%FT%TZ)" "$1" >> "$log"
}
stage=
finish() {
  result=$?
  if [[ -n "$stage" ]]; then rm -f -- "$stage"; fi
  if (( result != 0 )); then log_event failed; fi
  exit "$result"
}
trap finish EXIT
trap 'exit 1' HUP INT TERM
log_event started
: "${PGSERVICE:?set the source connection profile}" "${AGE_RECIPIENT:?set the recovery public key}"
stage=$(mktemp "$BACKUP_DIR/.partial-$run.XXXXXXXX")
archive="$BACKUP_DIR/${log##*/}.dump.age"
pg_dump --no-password --format=custom --schema=auth --schema=public --strict-names |
  age --recipient "$AGE_RECIPIENT" > "$stage"
test -s "$stage"
# Publish only a complete pipeline result, without replacing an existing copy.
ln -- "$stage" "$archive"
log_event "completed ${archive##*/}"

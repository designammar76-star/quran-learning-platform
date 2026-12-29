#!/usr/bin/env bash
set -euo pipefail

if [[ "${NODE_ENV:-}" != "test" || "${RUN_DATABASE_BACKUP_RESTORE_TESTS:-}" != "true" ]]; then
  echo "Backup/restore verification is restricted to an explicitly enabled test environment." >&2
  exit 1
fi

: "${DATABASE_URL:?DATABASE_URL is required for the isolated restore verification.}"

DATABASE_NAME="$(node -e 'const url = new URL(process.argv[1]); process.stdout.write(decodeURIComponent(url.pathname.slice(1)));' "$DATABASE_URL")"
DATABASE_HOST="$(node -e 'const url = new URL(process.argv[1]); process.stdout.write(url.hostname.toLowerCase());' "$DATABASE_URL")"
if [[ "$DATABASE_NAME" != *_test ]]; then
  echo "Refusing backup/restore verification unless the database name ends in _test." >&2
  exit 1
fi
if [[ "$DATABASE_HOST" != "127.0.0.1" && "$DATABASE_HOST" != "localhost" && "$DATABASE_HOST" != "::1" ]]; then
  echo "Refusing backup/restore verification unless PostgreSQL is on a loopback host." >&2
  exit 1
fi

command -v docker >/dev/null 2>&1 || {
  echo "Docker is required to run the pinned PostgreSQL 17 client tools." >&2
  exit 1
}

POSTGRES_CLIENT_IMAGE="${POSTGRES_CLIENT_IMAGE:-postgres:17}"
RUN_SUFFIX="${GITHUB_RUN_ID:-local}"
RUN_SUFFIX="${RUN_SUFFIX//[^a-zA-Z0-9_]/_}"
RESTORE_DATABASE="quran_restore_verify_${RUN_SUFFIX}_$$"
BACKUP_ROOT="${RUNNER_TEMP:-${TMPDIR:-/tmp}}"
mkdir -p "$BACKUP_ROOT"
BACKUP_DIRECTORY="$(mktemp -d "$BACKUP_ROOT/hifzroom-db-restore.XXXXXX")"
chmod 700 "$BACKUP_DIRECTORY"
RESTORE_CREATED=false

export RESTORE_URL
RESTORE_URL="$(DATABASE_URL="$DATABASE_URL" RESTORE_DATABASE="$RESTORE_DATABASE" node -e '
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = "/" + process.env.RESTORE_DATABASE;
  process.stdout.write(url.toString());
')"

pg17() {
  docker run --rm --network host \
    --volume "$BACKUP_DIRECTORY:/backup" \
    --env DATABASE_URL \
    --env RESTORE_URL \
    "$POSTGRES_CLIENT_IMAGE" "$@"
}

cleanup() {
  if [[ "$RESTORE_CREATED" == "true" ]]; then
    pg17 psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
      -c "DROP DATABASE IF EXISTS \"$RESTORE_DATABASE\" WITH (FORCE)" >/dev/null || \
      echo "Warning: disposable restore database cleanup failed." >&2
  fi
  rm -rf "$BACKUP_DIRECTORY"
}
trap cleanup EXIT

pg17 pg_dump --version | grep -Eq 'PostgreSQL\) 17([.]|$)' || {
  echo "The backup verification requires PostgreSQL 17 client tools." >&2
  exit 1
}

pg17 pg_dump --format=custom --no-owner --no-acl \
  --dbname="$DATABASE_URL" --file=/backup/hifzroom-database.dump

test -s "$BACKUP_DIRECTORY/hifzroom-database.dump"
pg17 pg_restore --list /backup/hifzroom-database.dump > "$BACKUP_DIRECTORY/restore-toc.txt"
grep -q 'TABLE DATA public schema_migrations' "$BACKUP_DIRECTORY/restore-toc.txt"

DUMP_BYTES="$(wc -c < "$BACKUP_DIRECTORY/hifzroom-database.dump" | tr -d '[:space:]')"
DUMP_SHA256="$(sha256sum "$BACKUP_DIRECTORY/hifzroom-database.dump" | cut -d ' ' -f 1)"
echo "PostgreSQL custom backup created: bytes=$DUMP_BYTES sha256=$DUMP_SHA256"

pg17 psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
  -c "CREATE DATABASE \"$RESTORE_DATABASE\""
RESTORE_CREATED=true

pg17 pg_restore --exit-on-error --no-owner --no-acl \
  --dbname="$RESTORE_URL" /backup/hifzroom-database.dump

MIGRATION_COUNT="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c 'SELECT count(*)::text FROM public.schema_migrations')"
HAS_FINAL_MIGRATION="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = '019_talent_review_transition_hardening')::text")"
RLS_TABLE_COUNT="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT count(*)::text FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity AND c.relforcerowsecurity")"
UNPROTECTED_TABLE_COUNT="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT count(*)::text FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname <> 'schema_migrations' AND NOT (c.relrowsecurity AND c.relforcerowsecurity)")"
REQUIRED_HELPERS="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT count(DISTINCT p.proname)::text FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'private' AND p.proname = ANY (ARRAY['current_actor_id', 'create_platform_account', 'transition_assigned_talent_review_request'])")"

[[ "$MIGRATION_COUNT" -ge "19" && "$HAS_FINAL_MIGRATION" == "true" ]] || {
  echo "Restore verification failed: expected the complete migration history through 019; found $MIGRATION_COUNT records." >&2
  exit 1
}
[[ "$RLS_TABLE_COUNT" -ge "24" && "$UNPROTECTED_TABLE_COUNT" == "0" ]] || {
  echo "Restore verification failed: one or more application tables are missing FORCE RLS (covered=$RLS_TABLE_COUNT, unprotected=$UNPROTECTED_TABLE_COUNT)." >&2
  exit 1
}
[[ "$REQUIRED_HELPERS" == "3" ]] || {
  echo "Restore verification failed: required security helper functions are missing." >&2
  exit 1
}

echo "PostgreSQL restore verified: migrations=$MIGRATION_COUNT force_rls_tables=$RLS_TABLE_COUNT unprotected_tables=$UNPROTECTED_TABLE_COUNT security_helpers=$REQUIRED_HELPERS"

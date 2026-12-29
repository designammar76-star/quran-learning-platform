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

# Preserve object ownership and database ACLs. Roles are cluster-scoped and are
# already provisioned by the migrations in this same disposable CI cluster.
pg17 pg_dump --format=custom \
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

pg17 pg_restore --exit-on-error \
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
  -c "SELECT count(DISTINCT p.proname)::text FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'private' AND p.proname = ANY (ARRAY['current_actor_id', 'create_platform_account', 'transition_assigned_talent_review_request']) AND p.prosecdef")"

# Validate database-level permissions after restore, not just object existence.
RUNTIME_PRIVATE_SCHEMA_USAGE="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT has_schema_privilege('hifzroom_runtime', 'private', 'USAGE')::text")"
WORKER_PRIVATE_SCHEMA_USAGE="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT has_schema_privilege('hifzroom_worker', 'private', 'USAGE')::text")"
RUNTIME_ACTOR_EXECUTE="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT has_function_privilege('hifzroom_runtime', 'private.current_actor_id()', 'EXECUTE')::text")"
RUNTIME_ACCOUNT_CREATE_EXECUTE="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT has_function_privilege('hifzroom_runtime', 'private.create_platform_account(uuid, public.user_role, text, text)', 'EXECUTE')::text")"
RUNTIME_TRANSITION_EXECUTE="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT has_function_privilege('hifzroom_runtime', 'private.transition_assigned_talent_review_request(uuid, integer, text)', 'EXECUTE')::text")"
RUNTIME_PURGE_EXECUTE="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT has_function_privilege('hifzroom_runtime', 'private.purge_recitation_audio_access_events(integer, integer)', 'EXECUTE')::text")"
WORKER_PURGE_EXECUTE="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT has_function_privilege('hifzroom_worker', 'private.purge_recitation_audio_access_events(integer, integer)', 'EXECUTE')::text")"
PUBLIC_TRANSITION_EXECUTE="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) acl WHERE n.nspname = 'private' AND p.oid = 'private.transition_assigned_talent_review_request(uuid, integer, text)'::regprocedure AND acl.grantee = 0 AND acl.privilege_type = 'EXECUTE')::text")"
PUBLIC_PURGE_EXECUTE="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) acl WHERE n.nspname = 'private' AND p.oid = 'private.purge_recitation_audio_access_events(integer, integer)'::regprocedure AND acl.grantee = 0 AND acl.privilege_type = 'EXECUTE')::text")"
PUBLIC_HELPER_EXECUTE_COUNT="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT count(DISTINCT p.proname)::text FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) acl WHERE n.nspname = 'private' AND p.proname = ANY (ARRAY['current_actor_id', 'create_platform_account', 'transition_assigned_talent_review_request', 'purge_recitation_audio_access_events']) AND acl.grantee = 0 AND acl.privilege_type = 'EXECUTE')")"
RUNTIME_PUBLIC_SCHEMA_CREATE="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT has_schema_privilege('hifzroom_runtime', 'public', 'CREATE')::text")"
RUNTIME_USER_ID_SELECT="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT has_column_privilege('hifzroom_runtime', 'public.users', 'id', 'SELECT')::text")"
RUNTIME_USER_AUTH_SUBJECT_SELECT="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT has_column_privilege('hifzroom_runtime', 'public.users', 'auth_subject', 'SELECT')::text")"
WORKER_AUDIT_DELETE="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT has_table_privilege('hifzroom_worker', 'public.recitation_audio_access_events', 'DELETE')::text")"
UNSAFE_ROLE_COUNT="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT count(*)::text FROM pg_roles WHERE rolname = ANY (ARRAY['hifzroom_runtime', 'hifzroom_worker', 'hifzroom_api_login', 'hifzroom_worker_login']) AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit)")"
UNSAFE_HELPER_OWNER_COUNT="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT count(DISTINCT p.oid)::text FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace JOIN pg_roles owner_role ON owner_role.oid = p.proowner WHERE n.nspname = 'private' AND p.proname = ANY (ARRAY['current_actor_id', 'create_platform_account', 'transition_assigned_talent_review_request']) AND NOT (owner_role.rolsuper OR owner_role.rolbypassrls)")"
ROLE_MEMBERSHIPS="$(pg17 psql "$RESTORE_URL" -Atq -v ON_ERROR_STOP=1 \
  -c "SELECT (pg_has_role('hifzroom_api_login', 'hifzroom_runtime', 'MEMBER') AND pg_has_role('hifzroom_worker_login', 'hifzroom_worker', 'MEMBER'))::text")"

[[ "$MIGRATION_COUNT" -ge "19" && "$HAS_FINAL_MIGRATION" == "true" ]] || {
  echo "Restore verification failed: expected the complete migration history through 019; found $MIGRATION_COUNT records." >&2
  exit 1
}
[[ "$RLS_TABLE_COUNT" -ge "24" && "$UNPROTECTED_TABLE_COUNT" == "0" ]] || {
  echo "Restore verification failed: one or more application tables are missing FORCE RLS (covered=$RLS_TABLE_COUNT, unprotected=$UNPROTECTED_TABLE_COUNT)." >&2
  exit 1
}
[[ "$REQUIRED_HELPERS" == "3" ]] || {
  echo "Restore verification failed: expected 3 SECURITY DEFINER helpers; found $REQUIRED_HELPERS." >&2
  exit 1
}
[[ "$RUNTIME_PRIVATE_SCHEMA_USAGE" == "true" && "$WORKER_PRIVATE_SCHEMA_USAGE" == "true" ]] || {
  echo "Restore verification failed: restricted roles lost private schema USAGE grants." >&2
  exit 1
}
[[ "$RUNTIME_ACTOR_EXECUTE" == "true" && "$RUNTIME_ACCOUNT_CREATE_EXECUTE" == "true" && "$RUNTIME_TRANSITION_EXECUTE" == "true" && "$RUNTIME_PURGE_EXECUTE" == "false" && "$WORKER_PURGE_EXECUTE" == "true" ]] || {
  echo "Restore verification failed: runtime/worker function EXECUTE grants do not match the least-privilege policy." >&2
  exit 1
}
[[ "$PUBLIC_TRANSITION_EXECUTE" == "false" && "$PUBLIC_PURGE_EXECUTE" == "false" && "$PUBLIC_HELPER_EXECUTE_COUNT" == "0" ]] || {
  echo "Restore verification failed: a restricted SECURITY DEFINER helper is executable by PUBLIC." >&2
  exit 1
}
[[ "$RUNTIME_PUBLIC_SCHEMA_CREATE" == "false" && "$RUNTIME_USER_ID_SELECT" == "true" && "$RUNTIME_USER_AUTH_SUBJECT_SELECT" == "false" ]] || {
  echo "Restore verification failed: runtime schema or user-column grants do not match the least-privilege policy." >&2
  exit 1
}
[[ "$WORKER_AUDIT_DELETE" == "false" && "$UNSAFE_ROLE_COUNT" == "0" && "$UNSAFE_HELPER_OWNER_COUNT" == "0" && "$ROLE_MEMBERSHIPS" == "true" ]] || {
  echo "Restore verification failed: worker table access, restricted role attributes, or login-role memberships are unsafe." >&2
  exit 1
}

echo "PostgreSQL restore verified: migrations=$MIGRATION_COUNT force_rls_tables=$RLS_TABLE_COUNT unprotected_tables=$UNPROTECTED_TABLE_COUNT security_helpers=$REQUIRED_HELPERS acl_checks=passed role_checks=passed"

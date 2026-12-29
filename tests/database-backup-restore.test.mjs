import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const script = path.join(root, 'scripts/database/verify-backup-restore.sh');
const source = await readFile(script, 'utf8');

function run(env) {
  return spawnSync('bash', [script], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

test('database backup/restore verification refuses production environments before invoking Docker', () => {
  const result = run({
    NODE_ENV: 'production',
    RUN_DATABASE_BACKUP_RESTORE_TESTS: 'true',
    DATABASE_URL: 'postgresql://quran:secret@127.0.0.1:5432/quran_test',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /restricted to an explicitly enabled test environment/);
});

test('database backup/restore verification refuses non-test database names', () => {
  const result = run({
    NODE_ENV: 'test',
    RUN_DATABASE_BACKUP_RESTORE_TESTS: 'true',
    DATABASE_URL: 'postgresql://quran:secret@127.0.0.1:5432/quran_production',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /database name ends in _test/);
});

test('database backup/restore verification refuses remote database hosts even when the database name looks like a test database', () => {
  const result = run({
    NODE_ENV: 'test',
    RUN_DATABASE_BACKUP_RESTORE_TESTS: 'true',
    DATABASE_URL: 'postgresql://quran:secret@db.example.invalid:5432/quran_test',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /PostgreSQL is on a loopback host/);
});

test('backup and restore retain database ownership and GRANT/REVOKE ACL entries', () => {
  assert.ok(source.includes('pg17 pg_dump --format=custom'));
  assert.ok(source.includes('pg17 pg_restore --exit-on-error'));
  assert.equal(source.includes('--no-acl'), false);
  assert.equal(source.includes('--no-owner'), false);
});

test('restore verification checks runtime/worker ACLs and denies PUBLIC execution of privileged helpers', () => {
  for (const assertion of [
    'has_schema_privilege',
    'has_function_privilege',
    'has_column_privilege',
    'has_table_privilege',
    'aclexplode',
    'PUBLIC_TRANSITION_EXECUTE',
    'PUBLIC_PURGE_EXECUTE',
    'PUBLIC_HELPER_EXECUTE_COUNT',
    'UNSAFE_HELPER_OWNER_COUNT',
    'UNSAFE_ROLE_COUNT',
    'ROLE_MEMBERSHIPS',
  ]) {
    assert.ok(source.includes(assertion), `Missing post-restore security assertion: ${assertion}`);
  }
});

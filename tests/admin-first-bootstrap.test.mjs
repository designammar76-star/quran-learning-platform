import assert from 'node:assert/strict';
import test from 'node:test';
import { bootstrapFirstAdmin, readBootstrapInput } from '../apps/api/scripts/bootstrap-first-admin.mjs';

const SUBJECT = '6b2e13e1-9af0-42ab-ae61-13a3bf5fc5a7';
const ADMIN_ID = '448a8d7a-7ac7-487f-96fc-910e0b238bc3';

function environment(overrides = {}) {
  return {
    DATABASE_URL: 'postgresql://quran:quran_test_password@127.0.0.1:5432/quran_test',
    BOOTSTRAP_ADMIN_SUPABASE_SUBJECT: SUBJECT,
    BOOTSTRAP_ADMIN_DISPLAY_NAME: 'First Platform Admin',
    BOOTSTRAP_ADMIN_CONFIRM: 'CREATE_FIRST_ADMIN:' + SUBJECT,
    ...overrides,
  };
}

function fakePool({ adminExists = false, identityExists = false } = {}) {
  const calls = [];
  let released = false;
  const client = {
    async query(statement, values = []) {
      calls.push({ statement, values });
      if (statement.includes('AS can_bypass_rls')) {
        return { rowCount: 1, rows: [{ can_bypass_rls: true }] };
      }
      if (statement.includes("SELECT id FROM users WHERE role = 'admin'")) {
        return { rowCount: adminExists ? 1 : 0, rows: adminExists ? [{ id: ADMIN_ID }] : [] };
      }
      if (statement.includes("SELECT id FROM users WHERE auth_provider = 'supabase'")) {
        return { rowCount: identityExists ? 1 : 0, rows: identityExists ? [{ id: ADMIN_ID }] : [] };
      }
      if (statement.includes('INSERT INTO users')) {
        return { rowCount: 1, rows: [{ id: ADMIN_ID }] };
      }
      return { rowCount: 0, rows: [] };
    },
    release() {
      released = true;
    },
  };
  return {
    calls,
    get released() { return released; },
    async connect() { return client; },
  };
}

test('first-admin bootstrap requires UUID-bound explicit operator confirmation', () => {
  const input = readBootstrapInput(environment());
  assert.equal(input.subject, SUBJECT);
  assert.equal(input.displayName, 'First Platform Admin');
  assert.equal(input.databaseUrl, environment().DATABASE_URL);
  const production = environment({
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://hifzroom_api_login:runtime@db.example:5432/postgres',
    DATABASE_MIGRATION_URL: 'postgresql://postgres:migration@db.example:5432/postgres',
  });
  assert.equal(readBootstrapInput(production).databaseUrl, production.DATABASE_MIGRATION_URL);
  assert.throws(
    () => readBootstrapInput({ ...production, DATABASE_MIGRATION_URL: production.DATABASE_URL }),
    /different from the API runtime role/,
  );
  assert.throws(
    () => readBootstrapInput({
      ...production,
      DATABASE_MIGRATION_URL: '',
      DATABASE_BOOTSTRAP_URL: '',
    }),
    /DATABASE_MIGRATION_URL/,
  );
  assert.throws(
    () => readBootstrapInput(environment({ BOOTSTRAP_ADMIN_CONFIRM: 'yes' })),
    /Explicit confirmation does not match/,
  );
  assert.throws(
    () => readBootstrapInput(environment({ BOOTSTRAP_ADMIN_SUPABASE_SUBJECT: 'not-a-uuid' })),
    /must be the UUID/,
  );
  assert.throws(
    () => readBootstrapInput(environment({ BOOTSTRAP_ADMIN_DISPLAY_NAME: 'x' })),
    /2–120 printable characters/,
  );
});

test('first-admin bootstrap creates one active admin and a durable audit event', async () => {
  const pool = fakePool();
  const result = await bootstrapFirstAdmin({
    input: {
      databaseUrl: environment().DATABASE_URL,
      subject: SUBJECT,
      displayName: 'First Platform Admin',
    },
    pool,
  });
  assert.deepEqual(result, { adminId: ADMIN_ID });
  assert.ok(pool.calls.some((call) => call.statement === 'BEGIN'));
  assert.ok(pool.calls.some((call) => call.statement === 'COMMIT'));
  assert.ok(pool.calls.some((call) => call.statement.includes('platform.admin.bootstrap.created')));
  assert.equal(pool.released, true);
});

test('bootstrap refuses to create a second platform administrator', async () => {
  const pool = fakePool({ adminExists: true });
  await assert.rejects(
    bootstrapFirstAdmin({
      input: {
        databaseUrl: environment().DATABASE_URL,
        subject: SUBJECT,
        displayName: 'First Platform Admin',
      },
      pool,
    }),
    /one-time only/,
  );
  assert.ok(pool.calls.some((call) => call.statement === 'ROLLBACK'));
  assert.equal(pool.calls.some((call) => call.statement === 'COMMIT'), false);
  assert.equal(pool.released, true);
});

test('bootstrap refuses an identity already linked to a student or teacher account', async () => {
  const pool = fakePool({ identityExists: true });
  await assert.rejects(
    bootstrapFirstAdmin({
      input: {
        databaseUrl: environment().DATABASE_URL,
        subject: SUBJECT,
        displayName: 'First Platform Admin',
      },
      pool,
    }),
    /already linked to a platform account/,
  );
  assert.ok(pool.calls.some((call) => call.statement === 'ROLLBACK'));
});

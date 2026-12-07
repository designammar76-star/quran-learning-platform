import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const enabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('PostgreSQL migrations are repeatable and onboarding is transactional', {
  skip: !enabled,
}, async () => {
  const connectionString = process.env.DATABASE_URL;
  assert.ok(connectionString, 'DATABASE_URL is required for this integration test.');
  const databaseName = new URL(connectionString).pathname.replace(/^\//, '');
  assert.match(databaseName, /test/i, 'Refusing to run against a database without "test" in its name.');

  const { runMigrations } = await import('../apps/api/scripts/migrate.mjs');
  const firstMigrationRun = await runMigrations({ connectionString });
  const secondMigrationRun = await runMigrations({ connectionString });
  assert.equal(secondMigrationRun.applied.length, 0);
  assert.ok(firstMigrationRun.applied.length + secondMigrationRun.skipped.length >= 2);

  const apiRequire = createRequire(path.join(root, 'apps/api/package.json'));
  const ts = apiRequire('typescript');
  apiRequire.extensions['.ts'] = (module, filename) => {
    const fs = apiRequire('node:fs');
    const source = fs.readFileSync(filename, 'utf8');
    const compiled = ts.transpileModule(source, {
      fileName: filename,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        experimentalDecorators: true,
        emitDecoratorMetadata: true,
        esModuleInterop: true,
      },
    });
    module._compile(compiled.outputText, filename);
  };

  const { Pool } = apiRequire('pg');
  const { DatabaseService } = apiRequire(
    path.join(root, 'apps/api/src/database/database.service.ts'),
  );
  const { OnboardingService } = apiRequire(
    path.join(root, 'apps/api/src/modules/onboarding/onboarding.service.ts'),
  );

  const pool = new Pool({ connectionString, max: 2 });
  const database = new DatabaseService(pool);
  const service = new OnboardingService(database);
  const previousFlag = process.env.ACCOUNT_ONBOARDING_ENABLED;
  process.env.ACCOUNT_ONBOARDING_ENABLED = 'true';
  const subject = randomUUID();
  let accountId;

  try {
    const created = await service.createAccount(subject, {
      role: 'student',
      displayName: 'Integration Test Student',
      ageBand: '10-13',
    });
    accountId = created.id;
    assert.equal(created.created, true);
    assert.equal(created.accountStatus, 'pending');

    const retry = await service.createAccount(subject, {
      role: 'student',
      displayName: 'A later retry must not overwrite this',
      ageBand: '10-13',
    });
    assert.equal(retry.created, false);
    assert.equal(retry.id, accountId);

    const stored = await pool.query([
      'SELECT u.status::text AS status, u.display_name, sp.age_band,',
      'EXISTS (SELECT 1 FROM guardian_consents gc',
      "WHERE gc.student_id = u.id AND gc.consent_status = 'verified'",
      'AND gc.revoked_at IS NULL) AS has_verified_guardian_consent,',
      '(SELECT count(*)::int FROM audit_logs al',
      "WHERE al.target_id = u.id AND al.action = 'account.onboarding.created') AS onboarding_audit_count",
      'FROM users u JOIN student_profiles sp ON sp.user_id = u.id',
      'WHERE u.id = $1::uuid',
    ].join(' '), [accountId]);

    assert.equal(stored.rows[0].status, 'pending');
    assert.equal(stored.rows[0].display_name, 'Integration Test Student');
    assert.equal(stored.rows[0].age_band, '10-13');
    assert.equal(stored.rows[0].has_verified_guardian_consent, false);
    assert.equal(stored.rows[0].onboarding_audit_count, 1);

    await assert.rejects(
      service.createAccount(subject, {
        role: 'teacher',
        displayName: 'Role Change Attempt',
      }),
      (error) => error.getStatus() === 409,
    );
  } finally {
    if (accountId) {
      await pool.query('DELETE FROM audit_logs WHERE target_id = $1::uuid', [accountId]);
      await pool.query('DELETE FROM users WHERE id = $1::uuid', [accountId]);
    }
    if (previousFlag === undefined) delete process.env.ACCOUNT_ONBOARDING_ENABLED;
    else process.env.ACCOUNT_ONBOARDING_ENABLED = previousFlag;
    await pool.end();
  }
});

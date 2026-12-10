import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const enabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('platform access guard enforces account, consent, verification, and role state in PostgreSQL', {
  skip: !enabled,
}, async () => {
  const connectionString = process.env.DATABASE_URL;
  assert.ok(connectionString, 'DATABASE_URL is required for this integration test.');
  const databaseName = new URL(connectionString).pathname.replace(/^\//, '');
  assert.match(databaseName, /test/i, 'Refusing to run against a database without "test" in its name.');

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
  const { PlatformAccessGuard } = apiRequire(
    path.join(root, 'apps/api/src/modules/auth/platform-access.guard.ts'),
  );
  const { IS_PUBLIC_KEY } = apiRequire(
    path.join(root, 'apps/api/src/modules/auth/public.decorator.ts'),
  );
  const { PLATFORM_ACCESS_KEY } = apiRequire(
    path.join(root, 'apps/api/src/modules/auth/platform-access.decorator.ts'),
  );

  const pool = new Pool({ connectionString, max: 4 });
  const database = new DatabaseService(pool);
  const createdIds = [];
  const handler = () => undefined;
  const controller = function IntegrationController() {};

  function makeGuard(policy) {
    const reflector = {
      getAllAndOverride(key) {
        if (key === IS_PUBLIC_KEY) return false;
        if (key === PLATFORM_ACCESS_KEY) return policy;
        return undefined;
      },
    };
    return new PlatformAccessGuard(reflector, database);
  }

  function context(subject) {
    return {
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({
        getRequest: () => ({ auth: { subject } }),
      }),
    };
  }

  async function createUser(role, status, name) {
    const subject = randomUUID();
    const result = await pool.query(
      [
        'INSERT INTO users (role, status, display_name, auth_provider, auth_subject)',
        "VALUES ($1::user_role, $2::account_status, $3, 'supabase', $4)",
        'RETURNING id::text AS id',
      ].join(' '),
      [role, status, name, subject],
    );
    createdIds.push(result.rows[0].id);
    return { id: result.rows[0].id, subject };
  }

  async function expectCode(promise, code) {
    await assert.rejects(promise, (error) =>
      error.getStatus() === 403 && error.getResponse().code === code,
    );
  }

  try {
    const student = await createUser('student', 'active', 'Authorization Student');
    await pool.query(
      'INSERT INTO student_profiles (user_id, age_band) VALUES ($1::uuid, $2)',
      [student.id, '10-13'],
    );

    const studentGuard = makeGuard({ mode: 'roles', roles: ['student'] });
    await expectCode(
      studentGuard.canActivate(context(student.subject)),
      'GUARDIAN_CONSENT_REQUIRED',
    );

    await pool.query(
      [
        'INSERT INTO guardian_consents (student_id, policy_version, consent_method, consent_status, verified_at)',
        "VALUES ($1::uuid, 'test-policy-v1', 'integration-fixture', 'verified', now())",
      ].join(' '),
      [student.id],
    );
    assert.equal(await studentGuard.canActivate(context(student.subject)), true);

    await pool.query(
      'UPDATE guardian_consents SET revoked_at = now() WHERE student_id = $1::uuid',
      [student.id],
    );
    await expectCode(
      studentGuard.canActivate(context(student.subject)),
      'GUARDIAN_CONSENT_REQUIRED',
    );

    const teacher = await createUser('teacher', 'pending', 'Authorization Teacher');
    await pool.query(
      [
        'INSERT INTO teacher_profiles (user_id, verification_status)',
        "VALUES ($1::uuid, 'draft')",
      ].join(' '),
      [teacher.id],
    );
    const teacherGuard = makeGuard({ mode: 'roles', roles: ['teacher'] });
    await expectCode(
      teacherGuard.canActivate(context(teacher.subject)),
      'ACCOUNT_NOT_ACTIVE',
    );

    await pool.query(
      "UPDATE users SET status = 'active' WHERE id = $1::uuid",
      [teacher.id],
    );
    await expectCode(
      teacherGuard.canActivate(context(teacher.subject)),
      'TEACHER_VERIFICATION_PENDING',
    );

    await pool.query(
      [
        'UPDATE teacher_profiles',
        "SET verification_status = 'approved', verified_at = now()",
        'WHERE user_id = $1::uuid',
      ].join(' '),
      [teacher.id],
    );
    assert.equal(await teacherGuard.canActivate(context(teacher.subject)), true);

    const admin = await createUser('admin', 'active', 'Authorization Admin');
    const adminGuard = makeGuard({ mode: 'roles', roles: ['admin'] });
    assert.equal(await adminGuard.canActivate(context(admin.subject)), true);

    const missing = randomUUID();
    await expectCode(
      studentGuard.canActivate(context(missing)),
      'ACCOUNT_NOT_LINKED',
    );
  } finally {
    if (createdIds.length > 0) {
      await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdIds]);
    }
    await pool.end();
  }
});

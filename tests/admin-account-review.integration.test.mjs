import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const enabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('admin consent and teacher review workflows activate only verified accounts in PostgreSQL', {
  skip: !enabled,
}, async () => {
  const connectionString = process.env.DATABASE_URL;
  assert.ok(connectionString, 'DATABASE_URL is required for this integration test.');
  const databaseName = new URL(connectionString).pathname.replace(/^\/+/, '');
  assert.match(databaseName, /test/i, 'Refusing to run against a database without "test" in its name.');

  const apiRequire = createRequire(path.join(root, 'apps/api/package.json'));
  const ts = apiRequire('typescript');
  apiRequire('reflect-metadata');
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
  const { AdminService } = apiRequire(
    path.join(root, 'apps/api/src/modules/admin/admin.service.ts'),
  );
  const { UsersService } = apiRequire(
    path.join(root, 'apps/api/src/modules/users/users.service.ts'),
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

  const pool = new Pool({ connectionString, max: 5 });
  const database = new DatabaseService(pool);
  const adminService = new AdminService(database);
  const usersService = new UsersService(database);
  const createdIds = [];
  const previousFlag = process.env.ACCOUNT_ONBOARDING_ENABLED;
  process.env.ACCOUNT_ONBOARDING_ENABLED = 'true';

  async function createUser(role, status, displayName) {
    const subject = randomUUID();
    const result = await pool.query(
      [
        'INSERT INTO users (role, status, display_name, auth_provider, auth_subject)',
        'VALUES ($1::user_role, $2::account_status, $3, $4, $5)',
        'RETURNING id::text AS id',
      ].join(' '),
      [role, status, displayName, 'supabase', subject],
    );
    const id = result.rows[0].id;
    createdIds.push(id);
    return { id, subject };
  }

  function guardFor(role) {
    const handler = () => undefined;
    const controller = function AccountReviewIntegrationController() {};
    const reflector = {
      getAllAndOverride(key) {
        if (key === IS_PUBLIC_KEY) return false;
        if (key === PLATFORM_ACCESS_KEY) return { mode: 'roles', roles: [role] };
        return undefined;
      },
    };
    return {
      guard: new PlatformAccessGuard(reflector, database),
      context(subject) {
        return {
          getHandler: () => handler,
          getClass: () => controller,
          switchToHttp: () => ({
            getRequest: () => ({ auth: { subject } }),
          }),
        };
      },
    };
  }

  try {
    const admin = await createUser('admin', 'active', 'Integration Admin');
    const student = await createUser('student', 'pending', 'Integration Student');
    const approvedTeacher = await createUser('teacher', 'pending', 'Integration Teacher Approved');
    const rejectedTeacher = await createUser('teacher', 'pending', 'Integration Teacher Rejected');

    await pool.query(
      'INSERT INTO student_profiles (user_id, age_band) VALUES ($1::uuid, $2)',
      [student.id, '10-13'],
    );
    for (const teacher of [approvedTeacher, rejectedTeacher]) {
      await pool.query(
        "INSERT INTO teacher_profiles (user_id, verification_status) VALUES ($1::uuid, 'draft')",
        [teacher.id],
      );
    }

    const studentBefore = await usersService.getCurrentAccount(student.subject);
    assert.equal(studentBefore.accountStatus, 'pending');
    assert.equal(studentBefore.accountReadiness, 'guardian_consent_required');

    const teacherBefore = await usersService.getCurrentAccount(approvedTeacher.subject);
    assert.equal(teacherBefore.accountReadiness, 'teacher_verification_pending');

    const consent = await adminService.verifyStudentConsent(admin.subject, student.id, {
      policyVersion: 'integration-policy-v1',
      consentMethod: 'manual_review',
      evidenceReference: 'test-consent-record-0001',
    });
    assert.equal(consent.created, true);
    assert.equal(consent.accountStatus, 'active');

    const consentRetry = await adminService.verifyStudentConsent(admin.subject, student.id, {
      policyVersion: 'integration-policy-v1',
      consentMethod: 'manual_review',
      evidenceReference: 'test-consent-record-0001',
    });
    assert.equal(consentRetry.created, false);
    assert.equal(consentRetry.consentId, consent.consentId);

    const storedConsent = await pool.query(
      [
        'SELECT consent_status, policy_version, consent_method, evidence_reference,',
        'verified_by_user_id::text AS verified_by',
        'FROM guardian_consents WHERE id = $1::uuid',
      ].join(' '),
      [consent.consentId],
    );
    assert.equal(storedConsent.rows[0].consent_status, 'verified');
    assert.equal(storedConsent.rows[0].policy_version, 'integration-policy-v1');
    assert.equal(storedConsent.rows[0].consent_method, 'manual_review');
    assert.equal(storedConsent.rows[0].evidence_reference, 'test-consent-record-0001');
    assert.equal(storedConsent.rows[0].verified_by, admin.id);

    const studentGuard = guardFor('student');
    assert.equal(
      await studentGuard.guard.canActivate(studentGuard.context(student.subject)),
      true,
    );
    const studentAfter = await usersService.getCurrentAccount(student.subject);
    assert.equal(studentAfter.accountReadiness, 'ready_for_role_authorization');

    const teacherApproval = await adminService.reviewTeacher(admin.subject, approvedTeacher.id, {
      decision: 'approved',
      evidenceReference: 'test-teacher-review-0002',
      privateNotes: 'Integration approval fixture.',
    });
    assert.equal(teacherApproval.accountStatus, 'active');
    assert.equal(teacherApproval.verificationStatus, 'approved');

    const teacherGuard = guardFor('teacher');
    assert.equal(
      await teacherGuard.guard.canActivate(teacherGuard.context(approvedTeacher.subject)),
      true,
    );
    const teacherAfter = await usersService.getCurrentAccount(approvedTeacher.subject);
    assert.equal(teacherAfter.accountReadiness, 'ready_for_role_authorization');

    const rejected = await adminService.reviewTeacher(admin.subject, rejectedTeacher.id, {
      decision: 'rejected',
      evidenceReference: 'test-teacher-review-0003',
      privateNotes: 'Integration rejection fixture.',
    });
    assert.equal(rejected.accountStatus, 'suspended');
    await assert.rejects(
      teacherGuard.guard.canActivate(teacherGuard.context(rejectedTeacher.subject)),
      (error) => error.getStatus() === 403 &&
        error.getResponse().code === 'ACCOUNT_SUSPENDED',
    );

    const audit = await pool.query(
      [
        'SELECT count(*)::int AS count FROM audit_logs',
        'WHERE actor_id = $1::uuid AND target_id = ANY($2::uuid[])',
      ].join(' '),
      [admin.id, [student.id, approvedTeacher.id, rejectedTeacher.id]],
    );
    assert.equal(audit.rows[0].count, 4);
  } finally {
    if (createdIds.length > 0) {
      await pool.query(
        'DELETE FROM guardian_consents WHERE student_id = ANY($1::uuid[]) OR verified_by_user_id = ANY($1::uuid[])',
        [createdIds],
      );
      await pool.query(
        'DELETE FROM audit_logs WHERE actor_id = ANY($1::uuid[]) OR target_id = ANY($1::uuid[])',
        [createdIds],
      );
      await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdIds]);
    }
    if (previousFlag === undefined) delete process.env.ACCOUNT_ONBOARDING_ENABLED;
    else process.env.ACCOUNT_ONBOARDING_ENABLED = previousFlag;
    await pool.end();
  }
});

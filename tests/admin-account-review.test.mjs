import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiRequire = createRequire(path.join(root, 'apps/api/package.json'));
apiRequire('reflect-metadata');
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

const { AdminService } = apiRequire(
  path.join(root, 'apps/api/src/modules/admin/admin.service.ts'),
);
const { AdminController } = apiRequire(
  path.join(root, 'apps/api/src/modules/admin/admin.controller.ts'),
);
const { PLATFORM_ACCESS_KEY } = apiRequire(
  path.join(root, 'apps/api/src/modules/auth/platform-access.decorator.ts'),
);

const ADMIN_ID = 'abf0a29b-f201-4e16-a4cf-a204c8b10898';
const STUDENT_ID = '94c88e92-2f12-47f3-9359-5f5e944cb9ef';
const TEACHER_ID = '19e140f3-f20a-4a14-9f4e-c046ae154ed8';

function makeDatabase(options = {}) {
  const calls = [];
  return {
    calls,
    async query(statement, values = []) {
      calls.push({ statement, values });
      if (statement.includes('FROM users u JOIN student_profiles')) {
        return options.pendingStudents ?? [{ id: STUDENT_ID, displayName: 'Student', accountStatus: 'pending', ageBand: '10-13' }];
      }
      if (statement.includes('FROM users u JOIN teacher_profiles')) {
        return options.pendingTeachers ?? [{ id: TEACHER_ID, displayName: 'Teacher', accountStatus: 'pending', verificationStatus: 'draft' }];
      }
      return [];
    },
    async transaction(operation) {
      return operation({
        async query(statement, values = []) {
          calls.push({ statement, values });
          if (statement.includes('FROM users WHERE id = private.current_actor_id()')) {
            return options.adminRows ?? [{ id: ADMIN_ID, role: 'admin', account_status: 'active' }];
          }
          if (statement.includes('LEFT JOIN student_profiles')) {
            return options.studentRows ?? [{
              id: STUDENT_ID,
              role: 'student',
              account_status: 'pending',
              profile_exists: true,
            }];
          }
          if (statement.includes('LEFT JOIN teacher_profiles')) {
            return options.teacherRows ?? [{
              id: TEACHER_ID,
              role: 'teacher',
              account_status: 'pending',
              profile_exists: true,
            }];
          }
          if (statement.includes('FROM guardian_consents')) return options.consentRows ?? [];
          if (statement.includes('INSERT INTO guardian_consents')) {
            return [{ id: '2ca8394e-7c14-4bfc-b7a1-e80e0f9f2650' }];
          }
          return [];
        },
      });
    },
  };
}

async function withReviewEnabled(value, callback) {
  const previous = process.env.ACCOUNT_ONBOARDING_ENABLED;
  process.env.ACCOUNT_ONBOARDING_ENABLED = value;
  try {
    return await callback();
  } finally {
    if (previous === undefined) delete process.env.ACCOUNT_ONBOARDING_ENABLED;
    else process.env.ACCOUNT_ONBOARDING_ENABLED = previous;
  }
}

const consentInput = {
  policyVersion: 'policy-v1',
  consentMethod: 'manual_review',
  evidenceReference: 'external-consent-2026-001',
};

test('account review routes require platform administrator role', () => {
  const policy = Reflect.getMetadata(PLATFORM_ACCESS_KEY, AdminController);
  assert.deepEqual(policy, { mode: 'roles', roles: ['admin'] });
});

test('account review is disabled while account onboarding is disabled', async () => {
  await withReviewEnabled('false', async () => {
    const service = new AdminService(makeDatabase());
    await assert.rejects(
      service.verifyStudentConsent('verified-admin-subject', STUDENT_ID, consentInput),
      (error) => error.getStatus() === 503 &&
        error.getResponse().code === 'ACCOUNT_REVIEW_DISABLED',
    );
  });
});

test('only an active platform admin may verify guardian consent', async () => {
  await withReviewEnabled('true', async () => {
    const service = new AdminService(makeDatabase({
      adminRows: [{ id: ADMIN_ID, role: 'teacher', account_status: 'active' }],
    }));
    await assert.rejects(
      service.verifyStudentConsent('teacher-subject', STUDENT_ID, consentInput),
      (error) => error.getStatus() === 403 &&
        error.getResponse().code === 'ADMIN_ACCOUNT_REQUIRED',
    );
  });
});

test('verified consent is recorded by an admin and activates only the student account', async () => {
  await withReviewEnabled('true', async () => {
    const database = makeDatabase();
    const service = new AdminService(database);
    const result = await service.verifyStudentConsent('verified-admin-subject', STUDENT_ID, consentInput);

    assert.deepEqual(result, {
      studentId: STUDENT_ID,
      accountStatus: 'active',
      consentId: '2ca8394e-7c14-4bfc-b7a1-e80e0f9f2650',
      created: true,
    });

    const consentInsert = database.calls.find((call) => call.statement.includes('INSERT INTO guardian_consents'));
    assert.ok(consentInsert);
    assert.deepEqual(consentInsert.values, [
      STUDENT_ID,
      'policy-v1',
      'manual_review',
      'external-consent-2026-001',
      ADMIN_ID,
    ]);
    assert.ok(database.calls.some((call) => call.statement.includes("UPDATE users SET status = 'active'")));
    const audit = database.calls.find((call) => call.statement.includes('guardian_consent.verified'));
    assert.ok(audit);
    assert.equal(audit.values[0], ADMIN_ID);
    assert.equal(audit.values[1], STUDENT_ID);
  });
});

test('repeated consent review is idempotent and does not create another verified record', async () => {
  await withReviewEnabled('true', async () => {
    const database = makeDatabase({ consentRows: [{ id: 'verified-consent-id' }] });
    const service = new AdminService(database);
    const result = await service.verifyStudentConsent('verified-admin-subject', STUDENT_ID, consentInput);

    assert.deepEqual(result, {
      studentId: STUDENT_ID,
      accountStatus: 'active',
      consentId: 'verified-consent-id',
      created: false,
    });
    assert.equal(database.calls.some((call) => call.statement.includes('INSERT INTO guardian_consents')), false);
  });
});

test('student consent is refused for an incomplete or non-student account', async () => {
  await withReviewEnabled('true', async () => {
    const noProfile = new AdminService(makeDatabase({
      studentRows: [{ id: STUDENT_ID, role: 'student', account_status: 'pending', profile_exists: false }],
    }));
    await assert.rejects(
      noProfile.verifyStudentConsent('verified-admin-subject', STUDENT_ID, consentInput),
      (error) => error.getStatus() === 409 &&
        error.getResponse().code === 'STUDENT_PROFILE_INCOMPLETE',
    );

    const wrongRole = new AdminService(makeDatabase({
      studentRows: [{ id: STUDENT_ID, role: 'teacher', account_status: 'pending', profile_exists: true }],
    }));
    await assert.rejects(
      wrongRole.verifyStudentConsent('verified-admin-subject', STUDENT_ID, consentInput),
      (error) => error.getStatus() === 404 &&
        error.getResponse().code === 'STUDENT_ACCOUNT_NOT_FOUND',
    );
  });
});

test('teacher approval activates the account only after verified approval metadata is written', async () => {
  await withReviewEnabled('true', async () => {
    const database = makeDatabase();
    const service = new AdminService(database);
    const result = await service.reviewTeacher('verified-admin-subject', TEACHER_ID, {
      decision: 'approved',
      evidenceReference: 'teacher-review-2026-009',
      privateNotes: 'Identity and qualification review completed.',
    });

    assert.deepEqual(result, {
      teacherId: TEACHER_ID,
      accountStatus: 'active',
      verificationStatus: 'approved',
    });
    const update = database.calls.find((call) => call.statement.includes('UPDATE teacher_profiles'));
    assert.ok(update);
    assert.deepEqual(update.values, [
      TEACHER_ID,
      'approved',
      true,
      'Identity and qualification review completed.',
    ]);
    assert.ok(database.calls.some((call) =>
      call.statement.includes('UPDATE users SET status = $2::account_status'),
    ));
  });
});

test('teacher rejection suspends the account and does not grant teacher access', async () => {
  await withReviewEnabled('true', async () => {
    const database = makeDatabase();
    const service = new AdminService(database);
    const result = await service.reviewTeacher('verified-admin-subject', TEACHER_ID, {
      decision: 'rejected',
      evidenceReference: 'teacher-review-2026-010',
      privateNotes: 'Required verification was not completed.',
    });

    assert.deepEqual(result, {
      teacherId: TEACHER_ID,
      accountStatus: 'suspended',
      verificationStatus: 'rejected',
    });
    const update = database.calls.find((call) => call.statement.includes('UPDATE teacher_profiles'));
    assert.ok(update);
    assert.equal(update.values[1], 'rejected');
    assert.equal(update.values[2], false);
  });
});


test('admin can list pending review queues without retrieving identity documents or contact details', async () => {
  await withReviewEnabled('true', async () => {
    const database = makeDatabase();
    const service = new AdminService(database);
    const result = await service.listPendingReviews('verified-admin-subject', 25);
    assert.equal(result.students[0].id, STUDENT_ID);
    assert.equal(result.teachers[0].id, TEACHER_ID);
    assert.equal(database.calls.length, 2);
    assert.ok(database.calls.every((call) => call.values[0] === 25));
    assert.ok(database.calls.every((call) =>
      !/email|phone|document|identity_number/i.test(call.statement),
    ));
  });
});

test('admin review queue rejects unbounded page sizes', async () => {
  await withReviewEnabled('true', async () => {
    const service = new AdminService(makeDatabase());
    await assert.rejects(
      service.listPendingReviews('verified-admin-subject', 101),
      (error) => error.getStatus() === 400 &&
        error.getResponse().code === 'INVALID_REVIEW_PAGE_SIZE',
    );
  });
});

test('teacher approval requires an external verification reference', async () => {
  await withReviewEnabled('true', async () => {
    const service = new AdminService(makeDatabase());
    await assert.rejects(
      service.reviewTeacher('verified-admin-subject', TEACHER_ID, {
        decision: 'approved',
      }),
      (error) => error.getStatus() === 400 &&
        error.getResponse().code === 'TEACHER_EVIDENCE_REFERENCE_REQUIRED',
    );
  });
});

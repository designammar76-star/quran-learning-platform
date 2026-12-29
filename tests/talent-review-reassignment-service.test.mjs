import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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
      esModuleInterop: true,
    },
  });
  module._compile(compiled.outputText, filename);
};

const { BadRequestException, ConflictException, ForbiddenException } = apiRequire('@nestjs/common');
const { TalentReviewsService } = apiRequire(
  path.join(root, 'apps/api/src/modules/talent-reviews/talent-reviews.service.ts'),
);

function createHarness(handler) {
  const calls = [];
  const transactionSubjects = [];
  const database = {
    async transaction(operation, verifiedSubject) {
      transactionSubjects.push(verifiedSubject);
      return operation({
        async query(statement, values = []) {
          calls.push({ statement, values });
          return handler(statement, values, calls);
        },
      });
    },
  };
  return { service: new TalentReviewsService(database), calls, transactionSubjects };
}

test('reassignment serializes the request, locks the destination teacher profile, and records the admin actor', async () => {
  const { service, calls, transactionSubjects } = createHarness((sql, values) => {
    if (sql.includes("role = 'admin'")) return [{ id: 'admin-1' }];
    if (sql.includes('FROM talent_review_requests WHERE id = $1::uuid FOR UPDATE')) {
      return [{ id: 'request-1', status: 'assigned', version: 7 }];
    }
    if (sql.includes('SELECT assigned_teacher_id::text AS id')) return [{ id: 'teacher-a' }];
    if (sql.includes('FROM users u JOIN teacher_profiles tp')) {
      assert.match(sql, /FOR UPDATE OF u, tp/);
      return [{
        id: 'teacher-b',
        account_status: 'active',
        verification_status: 'approved',
        verified_at: new Date('2026-01-01T00:00:00Z'),
      }];
    }
    if (sql.startsWith('UPDATE talent_review_requests SET assigned_teacher_id')) {
      assert.deepEqual(values, ['request-1', 'teacher-b', 7]);
      return [{
        id: 'request-1', status: 'assigned', assigned_at: new Date(),
        version: 8, updated_at: new Date(),
      }];
    }
    throw new Error(`Unexpected SQL in reassignment test: ${sql}`);
  });

  const result = await service.reassignRequest('admin-subject', 'request-1', 'teacher-b', 7);
  assert.equal(result.status, 'assigned');
  assert.equal(result.version, 8);
  assert.deepEqual(transactionSubjects, ['admin-subject']);
  assert.ok(calls.some(call => call.statement.includes('private.current_actor_id()')));
  assert.ok(calls.some(call => call.statement.includes('FOR UPDATE OF u, tp')));
});

test('stale reassignment is rejected before changing assignment or actor audit context', async () => {
  const { service, calls } = createHarness(sql => {
    if (sql.includes("role = 'admin'")) return [{ id: 'admin-1' }];
    if (sql.includes('FROM talent_review_requests WHERE id = $1::uuid FOR UPDATE')) {
      return [{ id: 'request-1', status: 'assigned', version: 8 }];
    }
    throw new Error(`Unexpected SQL after stale request detection: ${sql}`);
  });

  await assert.rejects(
    service.reassignRequest('admin-subject', 'request-1', 'teacher-b', 7),
    ConflictException,
  );
  assert.equal(calls.some(call => call.statement.startsWith('UPDATE talent_review_requests')), false);
  assert.equal(calls.some(call => call.statement.startsWith('UPDATE talent_review_requests')), false);
});

test('teacher assignment lookup locks the verified teacher before reading only their assigned requests', async () => {
  const { service, calls } = createHarness(sql => {
    if (sql.includes("private.lock_current_actor('teacher'::user_role")) {
      assert.match(sql, /ARRAY\['active'\]::account_status\[\]/);
      assert.match(sql, /true, true/);
      return [{ id: 'teacher-a' }];
    }
    if (sql.includes('FROM talent_review_requests tr JOIN student_profiles')) return [];
    throw new Error(`Unexpected SQL in teacher queue test: ${sql}`);
  });
  const result = await service.listAssignedToTeacher('teacher-a-subject');
  assert.deepEqual(result, { requests: [] });
  const teacherLockIndex = calls.findIndex(call => call.statement.includes("private.lock_current_actor('teacher'::user_role"));
  const queueIndex = calls.findIndex(call => call.statement.includes('FROM talent_review_requests tr JOIN student_profiles'));
  assert.ok(teacherLockIndex >= 0 && teacherLockIndex < queueIndex);
  assert.match(calls[queueIndex].statement, /WHERE tr\.assigned_teacher_id = \$1::uuid/);
  assert.deepEqual(calls[queueIndex].values, ['teacher-a']);
});

test('a previously assigned teacher cannot submit an assessment after reassignment', async () => {
  const { service, calls } = createHarness(sql => {
    if (sql.includes('FROM talent_review_requests WHERE id = $1::uuid')) {
      return [{ id: 'request-1', status: 'assigned', assigned_teacher_id: 'teacher-b', version: 8 }];
    }
    if (sql.includes('private.is_active_verified_teacher(private.current_actor_id())')) {
      return [{ id: 'teacher-a' }];
    }
    throw new Error(`Unexpected SQL after reassignment ownership check: ${sql}`);
  });
  await assert.rejects(
    service.submitTeacherAssessment('teacher-a-subject', 'request-1', 8, {
      scores: { accuracy: 90, clarity: 90, performance: 90, etiquette: 90 },
      gates: { makharij: 'pass', tajweed: 'pass' },
      feedback: 'Assessment feedback',
      decision: 'technically_approved',
    }),
    ForbiddenException,
  );
  const requestRead = calls.findIndex(call => call.statement.includes('FROM talent_review_requests WHERE id = $1::uuid'));
  const teacherCheck = calls.findIndex(call => call.statement.includes('private.is_active_verified_teacher(private.current_actor_id())'));
  assert.ok(requestRead >= 0 && requestRead < teacherCheck, 'Assessment must read request ownership before checking the verified actor.');
  assert.equal(calls.some(call => call.statement.startsWith('INSERT INTO talent_review_assessments')), false);
});

test('assignment rejects an inactive or unverified teacher before setting the audit actor', async () => {
  const { service, calls } = createHarness(sql => {
    if (sql.includes("role = 'admin'")) return [{ id: 'admin-1' }];
    if (sql.includes('FROM talent_review_requests WHERE id = $1::uuid FOR UPDATE')) {
      return [{ id: 'request-1', status: 'submitted', version: 2 }];
    }
    if (sql.includes('FROM users u JOIN teacher_profiles tp')) {
      return [{ id: 'teacher-b', account_status: 'active', verification_status: 'under_review', verified_at: null }];
    }
    throw new Error(`Unexpected SQL in unverified teacher test: ${sql}`);
  });
  await assert.rejects(service.assignRequest('admin-subject', 'request-1', 'teacher-b', 2), ForbiddenException);
  assert.equal(calls.some(call => call.statement.startsWith('UPDATE talent_review_requests')), false);
  assert.equal(calls.some(call => call.statement.startsWith('UPDATE talent_review_requests')), false);
});

test('reassignment rejects the already assigned teacher without changing request state', async () => {
  const { service, calls } = createHarness(sql => {
    if (sql.includes("role = 'admin'")) return [{ id: 'admin-1' }];
    if (sql.includes('FROM talent_review_requests WHERE id = $1::uuid FOR UPDATE')) {
      return [{ id: 'request-1', status: 'assigned', version: 4 }];
    }
    if (sql.includes('SELECT assigned_teacher_id::text AS id')) return [{ id: 'teacher-a' }];
    throw new Error(`Unexpected SQL in same-teacher reassignment test: ${sql}`);
  });
  await assert.rejects(service.reassignRequest('admin-subject', 'request-1', 'teacher-a', 4), BadRequestException);
  assert.equal(calls.some(call => call.statement.includes('FROM users u JOIN teacher_profiles tp')), false);
  assert.equal(calls.some(call => call.statement.startsWith('UPDATE talent_review_requests')), false);
  assert.equal(calls.some(call => call.statement.startsWith('UPDATE talent_review_requests')), false);
});

test('technical approval is rejected before database access when either mandatory gate fails', async () => {
  const { service, calls } = createHarness(() => {
    throw new Error('Database must not be touched for an invalid technical approval.');
  });
  await assert.rejects(
    service.submitTeacherAssessment('teacher-subject', 'request-1', 1, {
      scores: { accuracy: 100, clarity: 100, performance: 100, etiquette: 100 },
      gates: { makharij: 'pass', tajweed: 'fail' },
      feedback: 'Tajweed gate did not pass.',
      decision: 'technically_approved',
    }),
    BadRequestException,
  );
  assert.equal(calls.length, 0);
});

test('assigned verified teacher submits an assessment through the scoped database transition', async () => {
  const { service, calls, transactionSubjects } = createHarness(sql => {
    if (sql.includes('FROM talent_review_requests WHERE id = $1::uuid')) {
      return [{ id: 'request-1', status: 'assigned', assigned_teacher_id: 'teacher-a', version: 3 }];
    }
    if (sql.includes('private.is_active_verified_teacher(private.current_actor_id())')) return [{ id: 'teacher-a' }];
    if (sql.includes('INSERT INTO talent_review_assessments')) {
      return [{
        id: 'assessment-1',
        request_version: 3,
        decision: 'needs_resubmission',
        created_at: new Date('2026-12-29T18:00:00Z'),
      }];
    }
    if (sql.includes('private.transition_assigned_talent_review_request')) {
      return [{
        id: 'request-1',
        status: 'needs_resubmission',
        version: 4,
        updated_at: new Date('2026-12-29T18:00:01Z'),
      }];
    }
    throw new Error(`Unexpected SQL in assigned teacher assessment test: ${sql}`);
  });

  const result = await service.submitTeacherAssessment('teacher-a-subject', 'request-1', 3, {
    scores: { accuracy: 68, clarity: 72, performance: 70, etiquette: 75 },
    gates: { makharij: 'fail', tajweed: 'pass' },
    feedback: 'Please repeat the passage and correct the articulation points.',
    decision: 'needs_resubmission',
  });

  assert.equal(result.status, 'needs_resubmission');
  assert.equal(result.version, 4);
  assert.deepEqual(transactionSubjects, ['teacher-a-subject']);
  const insertIndex = calls.findIndex(call => call.statement.includes('INSERT INTO talent_review_assessments'));
  const transitionIndex = calls.findIndex(call => call.statement.includes('private.transition_assigned_talent_review_request'));
  assert.ok(insertIndex >= 0 && transitionIndex > insertIndex);
  assert.deepEqual(calls[transitionIndex].values, ['request-1', 3, 'needs_resubmission']);
});

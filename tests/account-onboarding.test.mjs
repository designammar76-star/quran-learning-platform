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
      experimentalDecorators: true,
      emitDecoratorMetadata: true,
      esModuleInterop: true,
    },
  });
  module._compile(compiled.outputText, filename);
};

const { OnboardingService } = apiRequire(
  path.join(root, 'apps/api/src/modules/onboarding/onboarding.service.ts'),
);

function makeDatabase({ inserted = [], existing = [] } = {}) {
  const calls = [];
  return {
    calls,
    async transaction(operation, verifiedSubject) {
      let insertAttempted = false;
      let actorLookupCount = 0;
      const transaction = {
        async query(statement, values = []) {
          calls.push({ statement, values });
          if (statement.includes('private.current_subject()')) return [{ subject: verifiedSubject }];
          if (statement.includes('pg_advisory_xact_lock')) return [];
          if (statement.includes('INSERT INTO users')) {
            insertAttempted = true;
            return [];
          }
          if (statement.includes('FROM users WHERE id = private.current_actor_id()')) {
            actorLookupCount += 1;
            return insertAttempted ? inserted : existing;
          }
          if (statement.includes('INSERT INTO student_profiles') || statement.includes('INSERT INTO teacher_profiles')) return [];
          if (statement.includes('INSERT INTO audit_logs')) return [];
          return [];
        },
      };
      return operation(transaction);
    },
  };
}

function account(role = 'student', status = 'pending') {
  return {
    id: '2df4e4d7-a7e1-49d0-8d17-cb1a7b4b4d2f',
    role,
    account_status: status,
  };
}

async function withOnboardingEnabled(value, callback) {
  const previous = process.env.ACCOUNT_ONBOARDING_ENABLED;
  process.env.ACCOUNT_ONBOARDING_ENABLED = value;
  try {
    return await callback();
  } finally {
    if (previous === undefined) delete process.env.ACCOUNT_ONBOARDING_ENABLED;
    else process.env.ACCOUNT_ONBOARDING_ENABLED = previous;
  }
}

test('onboarding is closed unless explicitly enabled', async () => {
  await withOnboardingEnabled('false', async () => {
    const service = new OnboardingService(makeDatabase());
    await assert.rejects(
      service.createAccount('verified-subject', {
        role: 'student',
        displayName: 'طالب',
        ageBand: '10-13',
      }),
      (error) => error.getStatus() === 503 &&
        error.getResponse().code === 'ONBOARDING_DISABLED',
    );
  });
});

test('creates a pending student account and profile in one transaction', async () => {
  await withOnboardingEnabled('true', async () => {
    const database = makeDatabase({ inserted: [account()] });
    const service = new OnboardingService(database);
    const result = await service.createAccount('verified-subject', {
      role: 'student',
      displayName: '  طالب تجريبي  ',
      ageBand: '10-13',
    });

    assert.deepEqual(result, {
      id: account().id,
      role: 'student',
      accountStatus: 'pending',
      created: true,
    });
    const insert = database.calls.find((call) => call.statement.includes('INSERT INTO users'));
    assert.deepEqual(insert.values, [
      'student',
      'طالب تجريبي',
      'verified-subject',
    ]);
    assert.match(insert.statement, /ON CONFLICT DO NOTHING/);
    assert.equal(database.calls.some((call) => call.statement.includes('private.current_subject()')), true);
    assert.ok(database.calls.some((call) => call.statement.includes('INSERT INTO student_profiles')));
    assert.ok(database.calls.some((call) => call.statement.includes('INSERT INTO audit_logs')));
    assert.equal(database.calls.some((call) => call.statement.includes('INSERT INTO guardian_consents')), false);
  });
});

test('creates teachers in draft state and never activates them', async () => {
  await withOnboardingEnabled('true', async () => {
    const database = makeDatabase({ inserted: [account('teacher')] });
    const service = new OnboardingService(database);
    const result = await service.createAccount('teacher-subject', {
      role: 'teacher',
      displayName: 'معلم تجريبي',
    });

    assert.equal(result.accountStatus, 'pending');
    assert.equal(result.role, 'teacher');
    assert.equal(result.created, true);
    const profileInsert = database.calls.find((call) =>
      call.statement.includes('INSERT INTO teacher_profiles'),
    );
    assert.ok(profileInsert);
    assert.match(profileInsert.statement, /'draft'/);
  });
});

test('retries for the same identity and role return the existing account', async () => {
  await withOnboardingEnabled('true', async () => {
    const database = makeDatabase({ existing: [account('student', 'active')] });
    const service = new OnboardingService(database);
    const result = await service.createAccount('verified-subject', {
      role: 'student',
      displayName: 'اسم جديد لا يبدل السجل الحالي',
      ageBand: '10-13',
    });

    assert.deepEqual(result, {
      id: account('student', 'active').id,
      role: 'student',
      accountStatus: 'active',
      created: false,
    });
    assert.equal(database.calls.filter((call) => call.statement.includes('INSERT INTO users')).length, 0);
  });
});

test('rejects a role change for an already-linked identity', async () => {
  await withOnboardingEnabled('true', async () => {
    const database = makeDatabase({ existing: [account('student')] });
    const service = new OnboardingService(database);
    await assert.rejects(
      service.createAccount('verified-subject', {
        role: 'teacher',
        displayName: 'محاولة تغيير الدور',
      }),
      (error) => error.getStatus() === 409 &&
        error.getResponse().code === 'ACCOUNT_ROLE_CONFLICT',
    );
  });
});

test('requires a student age band and does not collect one for teachers', async () => {
  await withOnboardingEnabled('true', async () => {
    const service = new OnboardingService(makeDatabase());
    await assert.rejects(
      service.createAccount('student-subject', {
        role: 'student',
        displayName: 'طالب تجريبي',
      }),
      (error) => error.getStatus() === 400 &&
        error.getResponse().code === 'STUDENT_AGE_BAND_REQUIRED',
    );
    await assert.rejects(
      service.createAccount('teacher-subject', {
        role: 'teacher',
        displayName: 'معلم تجريبي',
        ageBand: '10-13',
      }),
      (error) => error.getStatus() === 400 &&
        error.getResponse().code === 'TEACHER_AGE_BAND_NOT_ALLOWED',
    );
  });
});

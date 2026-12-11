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

const { PlatformAccessGuard } = apiRequire(
  path.join(root, 'apps/api/src/modules/auth/platform-access.guard.ts'),
);
const { IS_PUBLIC_KEY } = apiRequire(
  path.join(root, 'apps/api/src/modules/auth/public.decorator.ts'),
);
const { PLATFORM_ACCESS_KEY } = apiRequire(
  path.join(root, 'apps/api/src/modules/auth/platform-access.decorator.ts'),
);

const handler = () => undefined;
const controller = function TestController() {};

function createContext(subject) {
  return {
    getHandler: () => handler,
    getClass: () => controller,
    switchToHttp: () => ({
      getRequest: () => subject ? { auth: { subject } } : { auth: undefined },
    }),
  };
}

function createGuard({ policy, row, queryError, isPublic = false } = {}) {
  const reflector = {
    getAllAndOverride(key) {
      if (key === IS_PUBLIC_KEY) return isPublic;
      if (key === PLATFORM_ACCESS_KEY) return policy;
      return undefined;
    },
  };
  const database = {
    calls: [],
    async query(statement, values) {
      this.calls.push({ statement, values });
      if (queryError) throw queryError;
      return row ? [row] : [];
    },
  };
  return { guard: new PlatformAccessGuard(reflector, database), database };
}

function account(overrides = {}) {
  return {
    id: '2df4e4d7-a7e1-49d0-8d17-cb1a7b4b4d2f',
    role: 'student',
    account_status: 'active',
    has_student_profile: true,
    guardian_consent_verified: true,
    has_teacher_profile: false,
    teacher_verified: false,
    ...overrides,
  };
}

async function expectCode(promise, code, status = 403) {
  await assert.rejects(promise, (error) =>
    error.getStatus() === status && error.getResponse().code === code,
  );
}

test('public routes bypass platform authorization', async () => {
  const { guard, database } = createGuard({ isPublic: true });
  assert.equal(await guard.canActivate(createContext(undefined)), true);
  assert.equal(database.calls.length, 0);
});

test('an unannotated protected route fails closed', async () => {
  const { guard, database } = createGuard({ row: account() });
  await expectCode(guard.canActivate(createContext('verified-subject')), 'PLATFORM_ACCESS_POLICY_MISSING');
  assert.equal(database.calls.length, 0);
});

test('identity-only routes permit account setup and readiness without a platform record', async () => {
  const { guard, database } = createGuard({
    policy: { mode: 'identity' },
  });
  assert.equal(await guard.canActivate(createContext('verified-subject')), true);
  assert.equal(database.calls.length, 0);
});

test('feature routes require a verified Supabase identity', async () => {
  const { guard, database } = createGuard({
    policy: { mode: 'roles', roles: ['student'] },
    row: account(),
  });
  await expectCode(
    guard.canActivate(createContext(undefined)),
    'AUTHENTICATION_REQUIRED',
    401,
  );
  assert.equal(database.calls.length, 0);
});

test('unlinked identities cannot access role-protected features', async () => {
  const { guard } = createGuard({
    policy: { mode: 'roles', roles: ['student'] },
  });
  await expectCode(guard.canActivate(createContext('unlinked-subject')), 'ACCOUNT_NOT_LINKED');
});

test('role restrictions prevent cross-role access', async () => {
  const { guard } = createGuard({
    policy: { mode: 'roles', roles: ['teacher'] },
    row: account(),
  });
  await expectCode(guard.canActivate(createContext('student-subject')), 'PLATFORM_ROLE_NOT_ALLOWED');
});

test('pending, suspended, and closed accounts cannot access features', async () => {
  for (const [status, expectedCode] of [
    ['pending', 'ACCOUNT_NOT_ACTIVE'],
    ['suspended', 'ACCOUNT_SUSPENDED'],
    ['closed', 'ACCOUNT_CLOSED'],
  ]) {
    const { guard } = createGuard({
      policy: { mode: 'roles', roles: ['student'] },
      row: account({ account_status: status }),
    });
    await expectCode(guard.canActivate(createContext('student-subject')), expectedCode);
  }
});

test('student access requires a complete profile and verified, non-revoked consent', async () => {
  const cases = [
    [account({ has_student_profile: false }), 'PROFILE_INCOMPLETE'],
    [account({ guardian_consent_verified: false }), 'GUARDIAN_CONSENT_REQUIRED'],
  ];

  for (const [row, code] of cases) {
    const { guard } = createGuard({
      policy: { mode: 'roles', roles: ['student'] },
      row,
    });
    await expectCode(guard.canActivate(createContext('student-subject')), code);
  }
});

test('teacher access requires an approved and verified teacher profile', async () => {
  const { guard } = createGuard({
    policy: { mode: 'roles', roles: ['teacher'] },
    row: account({
      role: 'teacher',
      has_student_profile: false,
      has_teacher_profile: true,
      teacher_verified: false,
    }),
  });
  await expectCode(guard.canActivate(createContext('teacher-subject')), 'TEACHER_VERIFICATION_PENDING');
});

test('ready students, approved teachers, and active admins can pass matching role policies', async () => {
  const scenarios = [
    ['student', account()],
    ['teacher', account({
      role: 'teacher',
      has_student_profile: false,
      has_teacher_profile: true,
      teacher_verified: true,
    })],
    ['admin', account({
      role: 'admin',
      has_student_profile: false,
      guardian_consent_verified: false,
    })],
  ];

  for (const [role, row] of scenarios) {
    const { guard } = createGuard({
      policy: { mode: 'roles', roles: [role] },
      row,
    });
    assert.equal(await guard.canActivate(createContext(role + '-subject')), true);
  }
});

test('the scoped talent-review request capability permits pending students without guardian consent', async () => {
  const policy = { mode: 'student_talent_review_request' };
  for (const status of ['pending', 'active']) {
    const { guard } = createGuard({
      policy,
      row: account({ account_status: status, guardian_consent_verified: false }),
    });
    assert.equal(await guard.canActivate(createContext('student-subject')), true);
  }
});

test('the scoped talent-review request capability still enforces role, profile, and account safety', async () => {
  const policy = { mode: 'student_talent_review_request' };
  const cases = [
    [account({ role: 'teacher', has_student_profile: false }), 'PLATFORM_ROLE_NOT_ALLOWED'],
    [account({ has_student_profile: false }), 'PROFILE_INCOMPLETE'],
    [account({ account_status: 'suspended', guardian_consent_verified: false }), 'ACCOUNT_SUSPENDED'],
    [account({ account_status: 'closed', guardian_consent_verified: false }), 'ACCOUNT_CLOSED'],
  ];

  for (const [row, code] of cases) {
    const { guard } = createGuard({ policy, row });
    await expectCode(guard.canActivate(createContext('student-subject')), code);
  }
});

test('ordinary student features still require active account and verified guardian consent', async () => {
  for (const overrides of [
    { account_status: 'pending', guardian_consent_verified: false },
    { account_status: 'active', guardian_consent_verified: false },
  ]) {
    const { guard } = createGuard({
      policy: { mode: 'roles', roles: ['student'] },
      row: account(overrides),
    });
    await expectCode(
      guard.canActivate(createContext('student-subject')),
      overrides.account_status === 'pending' ? 'ACCOUNT_NOT_ACTIVE' : 'GUARDIAN_CONSENT_REQUIRED',
    );
  }
});

test('database availability errors are not converted into authorization success', async () => {
  const unavailable = new Error('database unavailable');
  const { guard } = createGuard({
    policy: { mode: 'roles', roles: ['student'] },
    queryError: unavailable,
  });
  await assert.rejects(
    guard.canActivate(createContext('student-subject')),
    (error) => error === unavailable,
  );
});

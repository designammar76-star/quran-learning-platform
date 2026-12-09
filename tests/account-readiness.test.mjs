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
const { resolveReadiness } = apiRequire(
  path.join(root, 'apps/api/src/modules/users/users.service.ts'),
);

const base = {
  id: '00000000-0000-4000-8000-000000000001',
  display_name: 'Test',
  has_student_profile: true,
  age_band: '10-13',
  theme_key: null,
  has_teacher_profile: false,
  teacher_verification_status: null,
  teacher_verified: false,
  guardian_consent_verified: false,
};

test('pending students see the guardian-consent gate instead of a generic pending state', () => {
  assert.equal(
    resolveReadiness({ ...base, role: 'student', account_status: 'pending' }),
    'guardian_consent_required',
  );
});

test('verified student consent is not enough while the account remains pending', () => {
  assert.equal(
    resolveReadiness({
      ...base,
      role: 'student',
      account_status: 'pending',
      guardian_consent_verified: true,
    }),
    'pending_account',
  );
});

test('active students need a verified non-revoked guardian consent', () => {
  assert.equal(
    resolveReadiness({ ...base, role: 'student', account_status: 'active' }),
    'guardian_consent_required',
  );
  assert.equal(
    resolveReadiness({
      ...base,
      role: 'student',
      account_status: 'active',
      guardian_consent_verified: true,
    }),
    'ready_for_role_authorization',
  );
});

test('pending teachers see the verification gate and active approval is required', () => {
  const teacher = {
    ...base,
    role: 'teacher',
    account_status: 'pending',
    has_teacher_profile: true,
    teacher_verification_status: 'draft',
  };
  assert.equal(resolveReadiness(teacher), 'teacher_verification_pending');
  assert.equal(
    resolveReadiness({
      ...teacher,
      account_status: 'active',
      teacher_verification_status: 'approved',
      teacher_verified: true,
    }),
    'ready_for_role_authorization',
  );
});

test('suspended and closed accounts remain blocked regardless of profile state', () => {
  assert.equal(
    resolveReadiness({
      ...base,
      role: 'student',
      account_status: 'suspended',
      guardian_consent_verified: true,
    }),
    'suspended',
  );
  assert.equal(
    resolveReadiness({
      ...base,
      role: 'teacher',
      account_status: 'closed',
      has_teacher_profile: true,
      teacher_verification_status: 'approved',
      teacher_verified: true,
    }),
    'closed',
  );
});

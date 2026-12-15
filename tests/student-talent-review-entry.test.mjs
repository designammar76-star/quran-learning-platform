import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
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

const { resolveAppNavigationMode } = apiRequire(
  path.join(root, 'apps/mobile/src/auth/account-navigation.ts'),
);
const base = {
  hasSession: true,
  accountFlowState: 'linked',
  account: {
    role: 'student',
    accountStatus: 'pending',
    accountReadiness: 'guardian_consent_required',
  },
};

test('pending students with complete profiles can reach only the talent-review preview', () => {
  assert.equal(resolveAppNavigationMode(base), 'talentReview');
});

test('active students awaiting guardian consent can reach only the talent-review preview', () => {
  assert.equal(resolveAppNavigationMode({
    ...base,
    account: { ...base.account, accountStatus: 'active' },
  }), 'talentReview');
});

test('student profile incompleteness does not receive talent-review access', () => {
  assert.equal(resolveAppNavigationMode({
    ...base,
    account: { ...base.account, accountReadiness: 'profile_incomplete' },
  }), 'pending');
});

test('suspended and closed students remain in the restricted pending flow', () => {
  for (const status of ['suspended', 'closed']) {
    assert.equal(resolveAppNavigationMode({
      ...base,
      account: {
        ...base.account,
        accountStatus: status,
        accountReadiness: status,
      },
    }), 'pending');
  }
});

test('teachers never receive the student talent-review entry route', () => {
  assert.equal(resolveAppNavigationMode({
    ...base,
    account: {
      role: 'teacher',
      accountStatus: 'pending',
      accountReadiness: 'teacher_verification_pending',
    },
  }), 'pending');
});

test('ready active students and approved teachers retain their normal navigation', () => {
  assert.equal(resolveAppNavigationMode({
    ...base,
    account: {
      role: 'student',
      accountStatus: 'active',
      accountReadiness: 'ready_for_role_authorization',
    },
  }), 'student');
  assert.equal(resolveAppNavigationMode({
    ...base,
    account: {
      role: 'teacher',
      accountStatus: 'active',
      accountReadiness: 'ready_for_role_authorization',
    },
  }), 'teacher');
});

test('authentication and account-linking routes remain unchanged', () => {
  assert.equal(resolveAppNavigationMode({ ...base, hasSession: false }), 'auth');
  assert.equal(resolveAppNavigationMode({
    ...base,
    accountFlowState: 'not_linked',
    account: null,
  }), 'setup');
  assert.equal(resolveAppNavigationMode({
    ...base,
    accountFlowState: 'unavailable',
    account: null,
  }), 'unavailable');
});

test('the restricted entry screen is registered without exposing the student tab navigator', async () => {
  const app = await readFile(path.join(root, 'apps/mobile/App.tsx'), 'utf8');
  assert.match(app, /mode === 'talentReview'/);
  assert.match(app, /name="TalentReview" component={StudentTalentReviewEntryScreen}/);
  assert.ok(app.includes("navigation.replace('Pending')"));
  assert.match(app, /StudentTalentDiscoveryScreen onBack=/);
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rootRequire = createRequire(path.join(root, 'package.json'));
const ts = rootRequire('typescript');
rootRequire.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true, emitDecoratorMetadata: true, esModuleInterop: true },
  });
  module._compile(compiled.outputText, filename);
};
const { UsersService } = rootRequire(path.join(root, 'apps/api/src/modules/users/users.service.ts'));
function createService(rows) {
  const calls = [];
  const database = { async query(statement, values) { calls.push({ statement, values }); return rows; } };
  return { service: new UsersService(database), calls };
}
function baseRow(overrides = {}) {
  return {
    id: '2df4e4d7-a7e1-49d0-8d17-cb1a7b4b4d2f', role: 'student', account_status: 'active',
    display_name: 'طالب تجريبي', has_student_profile: true, age_band: '10-13', theme_key: 'default',
    has_teacher_profile: false, teacher_verification_status: null, teacher_verified: false,
    guardian_consent_verified: true, ...overrides,
  };
}

test('uses the verified Supabase subject as a parameterized lookup', async () => {
  const { service, calls } = createService([baseRow()]);
  const account = await service.getCurrentAccount('supabase-subject');
  assert.equal(account.role, 'student');
  assert.equal(account.accountReadiness, 'ready_for_role_authorization');
  assert.deepEqual(calls[0].values, ['supabase-subject']);
  assert.match(calls[0].statement, /u\.auth_subject\s*=\s*\$1/);
  assert.doesNotMatch(calls[0].statement, /auth_subject\s*=\s*['"]/);
});

test('returns ACCOUNT_NOT_LINKED when no internal mapping exists', async () => {
  const { service } = createService([]);
  await assert.rejects(service.getCurrentAccount('unknown'), (error) => {
    assert.equal(error.getStatus(), 404);
    assert.equal(error.getResponse().code, 'ACCOUNT_NOT_LINKED');
    return true;
  });
});

test('pending platform accounts remain pending', async () => {
  const { service } = createService([baseRow({ account_status: 'pending' })]);
  assert.equal((await service.getCurrentAccount('s')).accountReadiness, 'pending_account');
});

test('requires a student profile and verified guardian consent', async () => {
  const noProfile = createService([baseRow({ has_student_profile: false })]);
  const noConsent = createService([baseRow({ guardian_consent_verified: false })]);
  assert.equal((await noProfile.service.getCurrentAccount('s')).accountReadiness, 'profile_incomplete');
  assert.equal((await noConsent.service.getCurrentAccount('s')).accountReadiness, 'guardian_consent_required');
});

test('requires approved teacher verification and verified_at', async () => {
  const pending = createService([baseRow({ role: 'teacher', has_student_profile: false, has_teacher_profile: true, teacher_verification_status: 'under_review', teacher_verified: false })]);
  const approved = createService([baseRow({ role: 'teacher', has_student_profile: false, has_teacher_profile: true, teacher_verification_status: 'approved', teacher_verified: true })]);
  assert.equal((await pending.service.getCurrentAccount('s')).accountReadiness, 'teacher_verification_pending');
  assert.equal((await approved.service.getCurrentAccount('s')).accountReadiness, 'ready_for_role_authorization');
});

test('does not treat suspended, closed, or admin accounts as ordinary learners', async () => {
  const suspended = createService([baseRow({ account_status: 'suspended' })]);
  const closed = createService([baseRow({ account_status: 'closed' })]);
  const admin = createService([baseRow({ role: 'admin' })]);
  assert.equal((await suspended.service.getCurrentAccount('s')).accountReadiness, 'suspended');
  assert.equal((await closed.service.getCurrentAccount('s')).accountReadiness, 'closed');
  assert.equal((await admin.service.getCurrentAccount('s')).accountReadiness, 'unsupported_role');
});

test('does not expose teacher private verification notes or guardian evidence', async () => {
  const { service, calls } = createService([baseRow()]);
  const account = await service.getCurrentAccount('subject');
  assert.equal('verification_notes_private' in account, false);
  assert.equal('evidence_reference' in account, false);
  assert.doesNotMatch(calls[0].statement, /verification_notes_private|evidence_reference/);
});

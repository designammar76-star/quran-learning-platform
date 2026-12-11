import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const apiRequire = createRequire(path.join(root, 'apps/api/package.json'));
const ts = apiRequire('typescript');
apiRequire.extensions['.ts'] = (module, filename) => {
  const fs = apiRequire('node:fs');
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  module._compile(compiled.outputText, filename);
};
const { resolveAppNavigationMode } = apiRequire(path.join(root, 'apps/mobile/src/auth/account-navigation.ts'));

test('active administrator receives a dedicated admin navigation mode', () => {
  assert.equal(resolveAppNavigationMode({
    hasSession: true,
    accountFlowState: 'linked',
    account: { role: 'admin', accountStatus: 'active', accountReadiness: 'ready_for_role_authorization' },
  }), 'admin');
});

test('inactive administrators cannot enter the admin workspace', () => {
  for (const accountStatus of ['pending', 'suspended', 'closed']) {
    assert.notEqual(resolveAppNavigationMode({
      hasSession: true,
      accountFlowState: 'linked',
      account: { role: 'admin', accountStatus, accountReadiness: 'ready_for_role_authorization' },
    }), 'admin');
  }
});

test('admin readiness is explicit and requires an active account', async () => {
  const source = await read('../apps/api/src/modules/users/users.service.ts');
  assert.match(source, /if \(row\.role === 'admin'\)[\s\S]*?row\.account_status === 'active'[\s\S]*?'ready_for_role_authorization'/);
});

test('admin queue exposes only verified teacher identities and versioned assignment', async () => {
  const controller = await read('../apps/api/src/modules/talent-reviews/admin-talent-reviews.controller.ts');
  const service = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');
  assert.match(controller, /@RequirePlatformRoles\('admin'\)/);
  assert.match(controller, /@Get\('teachers'\)/);
  assert.match(controller, /listVerifiedTeachers\(auth\.subject\)/);
  assert.match(service, /tp\.verification_status = 'approved' AND tp\.verified_at IS NOT NULL/);
  assert.match(service, /u\.status = 'active'/);
  assert.match(service, /ORDER BY u\.display_name ASC LIMIT 100/);
});

test('admin mobile workflow uses authenticated API, optimistic version, and no media access', async () => {
  const screen = await read('../apps/mobile/screens/admin/TalentReviewsScreen.tsx');
  const api = await read('../apps/mobile/src/api/talent-reviews.ts');
  const app = await read('../apps/mobile/App.tsx');
  assert.match(screen, /fetchAdminTalentReviewQueue\(token\)/);
  assert.match(screen, /fetchVerifiedTalentReviewTeachers\(token\)/);
  assert.match(screen, /assignAdminTalentReview\(token,selectedRequest\.id,selectedTeacher\.id,selectedRequest\.version\)/);
  assert.match(screen, /reassignAdminTalentReview\(token,selectedRequest\.id,selectedTeacher\.id,selectedRequest\.version\)/);
  assert.match(screen, /لا توجد ملفات صوتية متاحة/);
  assert.doesNotMatch(screen + api, /storage_key|media_url|uploadBytes\(|audioUrl/i);
  assert.match(api, /\/admin\/talent-reviews\/teachers/);
  assert.match(api, /expectedVersion/);
  assert.match(app, /mode === 'admin'[\s\S]*?AdminTalentReviewsScreen/);
});

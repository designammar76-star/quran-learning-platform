import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

const { createAuthProviderLifecycleGuard } = apiRequire(
  path.join(root, 'apps/mobile/src/auth/auth-provider-lifecycle.ts'),
);

test('allows the initial session snapshot while no auth event has arrived', () => {
  const guard = createAuthProviderLifecycleGuard();
  const revision = guard.captureAuthEventRevision();
  assert.equal(guard.isActive(), true);
  assert.equal(guard.isInitialSessionCurrent(revision), true);
});

test('a newer auth event supersedes an older getSession result', () => {
  const guard = createAuthProviderLifecycleGuard();
  const revision = guard.captureAuthEventRevision();
  guard.markAuthEvent();
  assert.equal(guard.isInitialSessionCurrent(revision), false);
});

test('effect disposal blocks pending results and is idempotent', () => {
  const guard = createAuthProviderLifecycleGuard();
  const revision = guard.captureAuthEventRevision();
  guard.dispose();
  guard.dispose();
  assert.equal(guard.isActive(), false);
  assert.equal(guard.isInitialSessionCurrent(revision), false);
});

test('auth events received after disposal cannot revive the effect', () => {
  const guard = createAuthProviderLifecycleGuard();
  const revision = guard.captureAuthEventRevision();
  guard.dispose();
  guard.markAuthEvent();
  assert.equal(guard.isActive(), false);
  assert.equal(guard.isInitialSessionCurrent(revision), false);
});

test('AuthProvider guards startup snapshots, deep links and effect teardown', () => {
  const source = apiRequire('node:fs').readFileSync(
    path.join(root, 'apps/mobile/src/auth/auth-provider.tsx'),
    'utf8',
  );
  assert.match(source, /createAuthProviderLifecycleGuard\(\)/);
  assert.match(source, /lifecycle\.markAuthEvent\(\)/);
  assert.equal(
    (source.match(/isInitialSessionCurrent\(initialAuthEventRevision\)/g) ?? []).length,
    2,
  );
  assert.match(source, /lifecycle\.isActive\(\) && url/);
  assert.match(source, /lifecycle\.dispose\(\)/);
  assert.match(source, /accountSubjectRef\.current !== nextSubject/);
});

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
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  module._compile(compiled.outputText, filename);
};

const { isDevelopmentPreviewRoute } = rootRequire(
  path.join(root, 'apps/mobile/src/auth/development-preview.ts'),
);

test('allows the exact student preview route in development', () => {
  assert.equal(isDevelopmentPreviewRoute(true, 'preview/student'), true);
});

test('never allows the preview route in production builds', () => {
  assert.equal(isDevelopmentPreviewRoute(false, 'preview/student'), false);
});

test('does not allow a prefix, sibling, or nested route', () => {
  assert.equal(isDevelopmentPreviewRoute(true, 'preview'), false);
  assert.equal(isDevelopmentPreviewRoute(true, 'preview/teacher'), false);
  assert.equal(isDevelopmentPreviewRoute(true, 'preview/student/settings'), false);
  assert.equal(isDevelopmentPreviewRoute(true, '(student)/index'), false);
});

test('student preview is a local mock and contains no auth, network, or persistence client', () => {
  const screen = fs.readFileSync(
    path.join(root, 'apps/mobile/src/features/student-preview/student-preview-screen.tsx'),
    'utf8',
  );
  assert.match(screen, /وضع معاينة/);
  assert.match(screen, /بيانات وهمية/);
  assert.match(screen, /لا تحتوي هذه المعاينة على آيات قرآنية/);
  assert.doesNotMatch(screen, /fetch\s*\(|createClient|SecureStore|AsyncStorage|EXPO_PUBLIC_/);
});

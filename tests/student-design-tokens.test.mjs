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

const { studentAgeProfiles, studentDesignTokens } = rootRequire(
  path.join(root, 'apps/mobile/src/features/student-preview/student-design-tokens.ts'),
);

test('design tokens preserve the approved Quran platform color identity', () => {
  assert.equal(studentDesignTokens.color.brand, '#168B68');
  assert.equal(studentDesignTokens.color.sunshine, '#F7D65B');
  assert.equal(studentDesignTokens.color.coral, '#FF8A70');
  assert.equal(studentDesignTokens.color.sky, '#73BDEB');
  assert.equal(studentDesignTokens.color.lavender, '#A995E9');
  assert.equal(studentDesignTokens.color.canvas, '#FFF8E9');
});

test('all three approved age bands have progressively quieter density', () => {
  assert.deepEqual(Object.keys(studentAgeProfiles).sort(), ['advanced', 'explorer', 'junior']);
  assert.ok(studentAgeProfiles.junior.fontScale > studentAgeProfiles.explorer.fontScale);
  assert.ok(studentAgeProfiles.explorer.fontScale > studentAgeProfiles.advanced.fontScale);
  assert.ok(studentAgeProfiles.junior.minTouchTarget >= 48);
  assert.ok(studentAgeProfiles.explorer.minTouchTarget >= 48);
  assert.ok(studentAgeProfiles.advanced.minTouchTarget >= 44);
  assert.equal(studentAgeProfiles.junior.decoration, 'expressive');
  assert.equal(studentAgeProfiles.explorer.decoration, 'balanced');
  assert.equal(studentAgeProfiles.advanced.decoration, 'quiet');
});

test('Arabic interface font roles are explicit', () => {
  assert.match(studentDesignTokens.typography.regular, /IBMPlexSansArabic/);
  assert.match(studentDesignTokens.typography.medium, /IBMPlexSansArabic/);
  assert.match(studentDesignTokens.typography.semiBold, /IBMPlexSansArabic/);
  assert.match(studentDesignTokens.typography.bold, /IBMPlexSansArabic/);
});

test('student preview references only declared StyleSheet tokens', () => {
  const screen = fs.readFileSync(
    path.join(root, 'apps/mobile/src/features/student-preview/student-preview-screen.tsx'),
    'utf8',
  );
  const referenced = new Set([...screen.matchAll(/styles\.([A-Za-z0-9_]+)/g)].map((match) => match[1]));
  const styleBlock = screen.slice(screen.indexOf('const styles = StyleSheet.create({'));
  const declared = new Set(
    styleBlock.split('\n').flatMap((line) => {
      const match = line.match(/^  ([A-Za-z0-9_]+):/);
      return match ? [match[1]] : [];
    }),
  );
  const missing = [...referenced].filter((key) => !declared.has(key));
  assert.deepEqual(missing, []);
});

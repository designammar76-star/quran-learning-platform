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
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      strict: true,
      esModuleInterop: true,
    },
  });
  module._compile(compiled.outputText, filename);
};

const { mobileDesignTokens, studentAgeProfiles } = rootRequire(
  path.join(root, 'apps/mobile/src/theme/design-tokens.ts'),
);
const liveScreens = [
  'apps/mobile/app/(student)/classrooms.tsx',
  'apps/mobile/app/(student)/tasks.tsx',
  'apps/mobile/app/(teacher)/classrooms.tsx',
  'apps/mobile/app/(teacher)/tasks.tsx',
];

test('shared design tokens preserve the approved Playful Islamic palette', () => {
  assert.equal(mobileDesignTokens.color.brand, '#168B68');
  assert.equal(mobileDesignTokens.color.brandDeep, '#0F513D');
  assert.equal(mobileDesignTokens.color.sunshine, '#F7D65B');
  assert.equal(mobileDesignTokens.color.coral, '#FF8A70');
  assert.equal(mobileDesignTokens.color.sky, '#73BDEB');
  assert.equal(mobileDesignTokens.color.lavender, '#A995E9');
  assert.equal(mobileDesignTokens.color.canvas, '#FFF8E9');
});

test('age profiles retain their density differences and accessible tap targets', () => {
  assert.deepEqual(Object.keys(studentAgeProfiles).sort(), ['advanced', 'explorer', 'junior']);
  assert.ok(studentAgeProfiles.junior.fontScale > studentAgeProfiles.explorer.fontScale);
  assert.ok(studentAgeProfiles.explorer.fontScale > studentAgeProfiles.advanced.fontScale);
  assert.equal(studentAgeProfiles.junior.minTouchTarget, 54);
  assert.equal(studentAgeProfiles.explorer.minTouchTarget, 48);
  assert.equal(studentAgeProfiles.advanced.minTouchTarget, 44);
  assert.equal(mobileDesignTokens.touchTarget.universal, 54);
});

test('live classroom and task screens use shared typography and design tokens', () => {
  for (const relativePath of liveScreens) {
    const source = fs.readFileSync(path.join(root, relativePath), 'utf8');
    assert.match(source, /AppText as Text/);
    assert.match(source, /mobileDesignTokens as tokens/);
    assert.match(source, /lucide-react-native/);
    assert.doesNotMatch(source, /#[0-9A-Fa-f]{6}\b/, relativePath + ' contains a hard-coded UI color');
    assert.match(source, /minHeight:\s*tokens\.touchTarget\.universal/);
  }
});

test('root theme loads IBM Plex Arabic with a non-blocking system-font fallback', () => {
  const theme = fs.readFileSync(path.join(root, 'apps/mobile/src/theme/app-theme.tsx'), 'utf8');
  const layout = fs.readFileSync(path.join(root, 'apps/mobile/app/_layout.tsx'), 'utf8');
  assert.match(theme, /IBMPlexSansArabic_400Regular/);
  assert.match(theme, /IBMPlexSansArabic_700Bold/);
  assert.match(theme, /fontReady\s*\?/);
  assert.match(layout, /AppThemeProvider/);
});

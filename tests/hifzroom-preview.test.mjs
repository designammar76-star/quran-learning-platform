import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('mobile app uses Expo Router as its only entry point', () => {
  const pkg = JSON.parse(read('apps/mobile/package.json'));
  assert.equal(pkg.main, 'expo-router/entry');
});

test('the preview root is the Hifzroom role gateway, not the legacy placeholder', () => {
  const entry = read('apps/mobile/app/index.tsx');
  assert.match(entry, /BrandLogo/);
  assert.match(entry, /مساحة الطالب/);
  assert.match(entry, /مساحة المعلم/);
  assert.doesNotMatch(entry, /شاشة تأسيسية لاختيار المسار/);
});

test('student preview screen uses the Hifzroom logo, fixtures, and local journey art', () => {
  const screen = read('apps/mobile/app/(student)/index.tsx');
  assert.match(screen, /BrandLogo/);
  assert.match(screen, /STUDENT_HOME_PREVIEW/);
  assert.match(screen, /student-journey-landscape\.jpg/);
  assert.match(screen, /ProgressRing/);
});

test('teacher preview screen uses Hifzroom fixtures and Islamic architectural artwork', () => {
  const screen = read('apps/mobile/app/(teacher)/index.tsx');
  assert.match(screen, /BrandLogo/);
  assert.match(screen, /TEACHER_HOME_PREVIEW/);
  assert.match(screen, /TeacherIslamicArchitecture/);
});

test('student and teacher tab navigators suppress the default React Navigation header', () => {
  assert.match(read('apps/mobile/app/(student)/_layout.tsx'), /headerShown:\s*false/);
  assert.match(read('apps/mobile/app/(teacher)/_layout.tsx'), /headerShown:\s*false/);
});

test('all required Hifzroom preview visual assets are present', () => {
  for (const file of [
    'apps/mobile/assets/brand/dark/hifzroom-logo-horizontal.png',
    'apps/mobile/assets/illustrations/student/home/student-journey-landscape.jpg',
  ]) {
    assert.ok(fs.existsSync(path.join(root, file)), `Missing preview asset: ${file}`);
  }
});

test('APK workflow remains disabled during UI and backend development', () => {
  assert.equal(fs.existsSync(path.join(root, '.github/workflows/android-hifzroom-preview.yml')), false);
});

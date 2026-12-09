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
    assert.ok(fs.existsSync(path.join(root, file)), 'Missing preview asset: ' + file);
  }
});

test('APK workflow remains disabled during UI and backend development', () => {
  assert.equal(fs.existsSync(path.join(root, '.github/workflows/android-hifzroom-preview.yml')), false);
});

test('root npm mobile preview command uses the guarded Hifzroom launcher only', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['dev:mobile'], 'bash scripts/dev/preview-hifzroom.sh');
  assert.equal(pkg.scripts['dev:mobile:raw'], undefined);
});

test('preview launcher verifies repository, remote branch, and exact source commit', () => {
  const launcher = read('scripts/dev/preview-hifzroom.sh');
  assert.match(launcher, /main/);
  assert.match(launcher, /git remote get-url origin/);
  assert.match(launcher, /git rev-parse "origin\/\$EXPECTED_BRANCH"/);
  assert.match(launcher, /\[\[ "\$LOCAL_SHA" == "\$REMOTE_SHA" \]\]/);
  assert.match(launcher, /git status --porcelain/);
  assert.match(launcher, /EXPO_PUBLIC_HIFZROOM_PREVIEW_ID/);
  assert.match(launcher, /--clear --port "\$PREVIEW_PORT" --localhost/);
});

test('preview launcher rejects legacy student placeholder content', () => {
  const launcher = read('scripts/dev/preview-hifzroom.sh');
  assert.match(launcher, /Legacy placeholder student UI detected/);
  assert.match(launcher, /PreviewBuildStamp/);
});

test('preview source identity stamp is wired into all three visible entry surfaces', () => {
  for (const file of [
    'apps/mobile/app/index.tsx',
    'apps/mobile/app/(student)/index.tsx',
    'apps/mobile/app/(teacher)/index.tsx',
  ]) {
    assert.match(read(file), /PreviewBuildStamp/);
  }
});

test('secondary screens share one preview shell and carry a visible synthetic-data notice', () => {
  const screens = [
    'apps/mobile/app/(student)/classrooms.tsx',
    'apps/mobile/app/(student)/communication.tsx',
    'apps/mobile/app/(student)/journey.tsx',
    'apps/mobile/app/(student)/quran.tsx',
    'apps/mobile/app/(student)/profile.tsx',
    'apps/mobile/app/(teacher)/classrooms.tsx',
    'apps/mobile/app/(teacher)/students.tsx',
    'apps/mobile/app/(teacher)/tasks.tsx',
    'apps/mobile/app/(teacher)/recitations.tsx',
    'apps/mobile/app/(teacher)/profile.tsx',
  ];

  for (const screenPath of screens) {
    const source = read(screenPath);
    assert.match(source, /PreviewPage/, screenPath + ' must use the shared preview shell');
    assert.doesNotMatch(source, /\bfetch\s*\(|createClient|SecureStore|AsyncStorage|EXPO_PUBLIC_API_URL/, screenPath + ' must remain local-only');
  }

  const shell = read('apps/mobile/components/preview-ui.tsx');
  assert.match(shell, /if \(!__DEV__\)/);
  assert.match(shell, /لا تأتي من خادم ولا تُحفظ/);
});

test('the Quran directory is metadata-only and does not embed verse text', () => {
  const screen = read('apps/mobile/app/(student)/quran.tsx');
  assert.match(screen, /عدد آياتها/);
  assert.match(screen, /فهرس تجريبي/);
  assert.doesNotMatch(screen, /بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ|الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ/);
  assert.match(screen, /مصدر النص القرآني قيد الاعتماد/);
});

test('journey preview keeps the approved 114-stage order and does not claim learner completion', () => {
  const seed = JSON.parse(read('infra/database/seeds/journey-stage-map.json'));
  assert.equal(seed.length, 114);
  assert.deepEqual(seed.slice(0, 6).map((item) => [item.stageNumber, item.surahNumber]), [
    [1, 1], [2, 114], [3, 113], [4, 112], [5, 111], [6, 110],
  ]);
  const screen = read('apps/mobile/app/(student)/journey.tsx');
  assert.match(screen, /ليست سجلاً لإنجاز طالب/);
  assert.match(screen, /اجتياز الاختبار واعتماد المعلم/);
});

test('searchable local previews use component state only', () => {
  for (const screenPath of [
    'apps/mobile/app/(student)/quran.tsx',
    'apps/mobile/app/(teacher)/students.tsx',
  ]) {
    const source = read(screenPath);
    assert.match(source, /useState/);
    assert.match(source, /onChangeText/);
    assert.doesNotMatch(source, /AsyncStorage|SecureStore|fetch\s*\(/);
  }
});


test('all reusable preview icons are registered in the shared Lucide icon map', () => {
  const registry = read('apps/mobile/components/app-icon.tsx');
  for (const iconName of ['clock', 'lock', 'search', 'shield', 'clipboard', 'check']) {
    assert.match(registry, new RegExp('\\b' + iconName + ':'));
  }
  const preview = read('apps/mobile/components/preview-ui.tsx');
  assert.match(preview, /icon: 'users'.*'clipboard'/);
  assert.ok(preview.includes("icon?: 'calendar'") && preview.includes("'check';"));
});

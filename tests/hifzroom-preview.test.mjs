import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

test('mobile app uses React Native Community CLI and no Expo packages', () => {
  const pkg = JSON.parse(read('apps/mobile/package.json'));
  assert.equal(pkg.main, 'index.js');
  assert.equal(pkg.scripts.start, 'react-native start');
  assert.equal(pkg.dependencies['react-native'], '0.88.2');
  assert.equal(pkg.dependencies['@react-navigation/native'].split('.')[0], '7');
  assert.ok(!Object.keys(pkg.dependencies).some((name) => /^expo($|-)/i.test(name)));
});

test('App.tsx owns the typed native stack, tabs, and safe area provider', () => {
  const app = read('apps/mobile/App.tsx');
  for (const token of ['NavigationContainer', 'createNativeStackNavigator', 'createBottomTabNavigator', 'SafeAreaProvider']) {
    assert.ok(app.includes(token), 'Missing navigation feature: ' + token);
  }
  for (const screen of ['Entry', 'Student', 'Teacher', 'Room']) assert.ok(app.includes('name="' + screen + '"'));
});

test('role screens use typed React Navigation rather than file-based routing', () => {
  const screens = [
    'apps/mobile/screens/EntryScreen.tsx',
    'apps/mobile/screens/student/HomeScreen.tsx',
    'apps/mobile/screens/student/CommunicationScreen.tsx',
    'apps/mobile/screens/teacher/HomeScreen.tsx',
  ];
  for (const file of screens) assert.doesNotMatch(read(file), /expo-router|expo-status-bar|useRouter/);
  assert.match(read(screens[0]), /navigation\.replace\('Student'\)/);
  assert.match(read(screens[1]), /navigation\.navigate\('Journey'\)/);
  assert.match(read(screens[2]), /navigation\.navigate\('Classrooms'\)/);
  assert.match(read(screens[3]), /navigation\.navigate\('Recitations'\)/);
});

test('student and teacher tab sets preserve the current product navigation', () => {
  const app = read('apps/mobile/App.tsx');
  for (const name of ['Quran','Journey','Communication','Profile','Classrooms','Students','Recitations','Tasks']) {
    assert.ok(app.includes('name="' + name + '"'), 'Missing tab: ' + name);
  }
});

test('Hifzroom home visual system and preview fixtures are retained', () => {
  const student = read('apps/mobile/screens/student/HomeScreen.tsx');
  const teacher = read('apps/mobile/screens/teacher/HomeScreen.tsx');
  assert.match(student, /BrandLogo/);
  assert.match(student, /STUDENT_HOME_PREVIEW/);
  assert.match(student, /ProgressRing/);
  assert.match(student, /student-journey-landscape\.jpg/);
  assert.match(teacher, /BrandLogo/);
  assert.match(teacher, /TEACHER_HOME_PREVIEW/);
  assert.match(teacher, /TeacherIslamicArchitecture/);
});

test('native build setup is pinned and signing files stay outside the source tree', () => {
  const bootstrap = read('scripts/native/bootstrap-android-project.sh');
  const configure = read('scripts/native/configure-android-project.mjs');
  assert.match(bootstrap, /@react-native-community\/cli/);
  assert.match(bootstrap, /0\.88\.2/);
  assert.match(configure, /\.android\/debug\.keystore/);
  assert.match(configure, /includeBuild\\\(["']\\.\\.\\/\\.\\.\\/\\.\\.\\/node_modules\\\/@react-native\\\/gradle-plugin["']\\\)/);
  assert.match(configure, /pluginBuilds\.length !== 2/);
  assert.match(configure, /path\.resolve\(android, '\.\.\/\.\.\/\.\.\/node_modules/);
  assert.doesNotMatch(bootstrap, /expo prebuild|eas build/i);
});

test('preview launcher guards dirty/stale Git sources and runs native Metro', () => {
  const script = read('scripts/dev/preview-hifzroom.sh');
  assert.match(script, /git status --porcelain/);
  assert.match(script, /git rev-parse "origin\/\$EXPECTED_BRANCH"/);
  assert.match(script, /react-native start/);
  assert.doesNotMatch(script, /expo start|EXPO_PUBLIC/);
});

test('legacy router layouts and Expo typings have been removed', () => {
  for (const file of [
    'apps/mobile/app/_layout.tsx',
    'apps/mobile/app/(student)/_layout.tsx',
    'apps/mobile/app/(teacher)/_layout.tsx',
    'apps/mobile/expo-env.d.ts',
  ]) assert.equal(fs.existsSync(path.join(root, file)), false);
});

test('native CLI Metro, Babel, TypeScript, and app configuration are wired', () => {
  const config = JSON.parse(read('apps/mobile/app.json'));
  assert.deepEqual(config, {name:'Hifzroom',displayName:'Hifzroom'});
  assert.match(read('apps/mobile/metro.config.js'), /@react-native\/metro-config/);
  assert.match(read('apps/mobile/babel.config.js'), /@react-native\/babel-preset/);
  assert.match(read('apps/mobile/tsconfig.json'), /@react-native\/typescript-config/);
});

test('source preview label does not depend on Expo public environment variables', () => {
  const stamp = read('apps/mobile/components/preview-build-stamp.tsx');
  assert.match(stamp, /NATIVE PREVIEW/);
  assert.doesNotMatch(stamp, /EXPO_PUBLIC/);
  assert.doesNotMatch(stamp, /from ['"]expo/);
});

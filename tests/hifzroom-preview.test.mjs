import test from 'node:test';
import { normalizeGradleSettings } from '../scripts/native/configure-android-project.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

test('mobile app uses React Native Community CLI without Expo packages', () => {
  const pkg = JSON.parse(read('apps/mobile/package.json'));
  assert.equal(pkg.main, 'index.js');
  assert.equal(pkg.scripts.start, 'react-native start');
  assert.equal(pkg.dependencies['react-native'], '0.88.2');
  assert.equal(pkg.dependencies['@react-navigation/native'].split('.')[0], '7');
  assert.equal(pkg.dependencies['@supabase/supabase-js'], '2.120.0');
  assert.equal(pkg.dependencies['react-native-keychain'], '11.0.0');
  assert.equal(pkg.dependencies['react-native-url-polyfill'], '4.0.0');
  assert.ok(!Object.keys(pkg.dependencies).some((name) => /^expo($|-)/i.test(name)));
});


test('React is a single deduplicated runtime shared by the mobile workspace and React Native', () => {
  const mobile = JSON.parse(read('apps/mobile/package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  const reactNative = lock.packages['node_modules/react-native'];
  const reactRuntimeEntries = Object.entries(lock.packages)
    .filter(([name]) => name === 'node_modules/react' || name.endsWith('/node_modules/react'));

  assert.equal(mobile.dependencies.react, lock.packages['node_modules/react'].version);
  assert.equal(lock.packages['apps/mobile'].dependencies.react, mobile.dependencies.react);
  assert.equal(reactNative.peerDependencies.react, '^19.3.0');
  assert.deepEqual(reactRuntimeEntries.map(([name]) => name), ['node_modules/react']);
});

test('pull-request CI never pushes lockfile synchronization to a synthetic merge ref', () => {
  const workflow = read('.github/workflows/android-native-preview.yml');
  assert.ok(workflow.includes("Synchronize npm lockfile for workspace changes\n        if: github.event_name == 'push'"));
  assert.ok(workflow.includes('HEAD:refs/heads/${GITHUB_REF_NAME}'));
});

test('native navigation gates role spaces behind account readiness', () => {
  const app = read('apps/mobile/App.tsx');
  const routes = read('apps/mobile/navigation/types.ts');
  const navigation = read('apps/mobile/src/auth/account-navigation.ts');
  for (const token of ['NavigationContainer', 'createNativeStackNavigator', 'createBottomTabNavigator', 'SafeAreaProvider']) {
    assert.ok(app.includes(token), 'Missing native navigation primitive: ' + token);
  }
  for (const screen of ['Entry','SignIn','SignUp','AccountSetup','Pending','TalentReview','Unavailable','Student','Teacher','Room']) {
    assert.match(routes, new RegExp('^  ' + screen + ': undefined;', 'm'));
  }
  assert.ok(navigation.includes("accountFlowState === 'not_linked'"));
  assert.ok(navigation.includes("account?.accountStatus === 'active'"));
  assert.ok(navigation.includes("account.accountReadiness === 'ready_for_role_authorization'"));
});

test('entry screen has no direct student or teacher preview bypass', () => {
  const entry = read('apps/mobile/screens/EntryScreen.tsx');
  assert.match(entry, /navigation\.navigate\('SignUp'\)/);
  assert.match(entry, /navigation\.navigate\('SignIn'\)/);
  assert.doesNotMatch(entry, /navigation\.(?:navigate|replace)\('(Student|Teacher)'/);
  assert.match(entry, /BrandLogo/);
});

test('authentication uses Supabase email signup and native secure session storage', () => {
  const provider = read('apps/mobile/src/auth/auth-provider.tsx');
  const client = read('apps/mobile/src/auth/supabase-client.ts');
  const storage = read('apps/mobile/src/auth/native-auth-storage.ts');
  assert.match(provider, /supabase\.auth\.signUp/);
  assert.match(provider, /signInWithPassword/);
  assert.match(provider, /exchangeCodeForSession/);
  assert.match(provider, /verifyOtp/);
  const callback = read('apps/mobile/src/auth/auth-callback-url.ts');
  assert.ok(callback.includes("export const AUTH_CALLBACK_URL = 'hifzroom://auth/callback';"));
  assert.match(provider, /parseAuthCallbackUrl\(url\)/);
  assert.match(provider, /emailRedirectTo: AUTH_CALLBACK_URL/);
  assert.match(client, /flowType: 'pkce'/);
  const storageAdapter = read('apps/mobile/src/auth/native-auth-storage-adapter.ts');
  assert.ok(storage.includes('react-native-keychain'));
  assert.ok(storage.includes('createNativeAuthStorage(Keychain)'));
  for (const method of ['getGenericPassword', 'setGenericPassword', 'resetGenericPassword']) {
    assert.ok(storageAdapter.includes(method), 'Missing Keychain storage method: ' + method);
  }
  assert.ok(storageAdapter.includes('com.hifzroom.auth.'));
  assert.doesNotMatch(provider + client + storage, /expo-secure-store|expo-router|EXPO_PUBLIC_/);
});

test('account setup calls the server and blocks unapproved student and teacher roles', () => {
  const api = read('apps/mobile/src/api/platform-account.ts');
  const setup = read('apps/mobile/screens/AccountSetupScreen.tsx');
  const pending = read('apps/mobile/screens/PendingAccountScreen.tsx');
  assert.match(api, /Authorization: 'Bearer ' \+ accessToken/);
  assert.match(api, /\/onboarding/);
  assert.match(setup, /موافقة ولي الأمر/);
  assert.match(pending, /guardian_consent_required/);
  assert.match(pending, /teacher_verification_pending/);
});

test('Hifzroom brand identity remains used by authentication and role home screens', () => {
  const frame = read('apps/mobile/components/auth-screen-frame.tsx');
  const student = read('apps/mobile/screens/student/HomeScreen.tsx');
  const teacher = read('apps/mobile/screens/teacher/HomeScreen.tsx');
  assert.match(frame, /BrandLogo/);
  assert.match(student, /BrandLogo/);
  assert.match(student, /STUDENT_HOME_PREVIEW/);
  assert.match(student, /ProgressRing/);
  assert.match(student, /student-journey-landscape\.jpg/);
  assert.match(teacher, /BrandLogo/);
  assert.match(teacher, /TEACHER_HOME_PREVIEW/);
  assert.match(teacher, /TeacherIslamicArchitecture/);
});

test('student and teacher tab sets preserve current product navigation', () => {
  const app = read('apps/mobile/App.tsx');
  for (const name of ['Quran','Journey','Communication','Profile','Classrooms','Students','Recitations','Tasks']) {
    assert.ok(app.includes('name="' + name + '"'), 'Missing tab: ' + name);
  }
});

test('native Android deep link is registered for verified email confirmation', () => {
  const manifest = read('apps/mobile/android/app/src/main/AndroidManifest.xml');
  assert.match(manifest, /android:scheme="hifzroom"/);
  assert.match(manifest, /android:host="auth"/);
  assert.match(manifest, /android:path="\/callback"/);
  assert.doesNotMatch(manifest, /android:pathPrefix="\/callback"/);
  assert.match(manifest, /android:launchMode="singleTask"/);
  assert.match(manifest, /android:usesCleartextTraffic="false"/);
});

test('native build setup is pinned, correct, and idempotent', () => {
  const bootstrap = read('scripts/native/bootstrap-android-project.sh');
  const configure = read('scripts/native/configure-android-project.mjs');
  const settings = read('apps/mobile/android/settings.gradle');
  const gradle = read('apps/mobile/android/app/build.gradle');
  assert.match(bootstrap, /@react-native-community\/cli/);
  assert.match(bootstrap, /0\.88\.2/);
  assert.match(configure, /\.android\/debug\.keystore/);
  assert.match(configure, /setGradleProperty/);
  assert.match(configure, /includeBuild\("\.\.\/\.\.\/\.\.\/node_modules\/@react-native\/gradle-plugin"\)/);
  const includeBuilds = settings.match(/includeBuild\(['"]\.\.\/\.\.\/\.\.\/node_modules\/@react-native\/gradle-plugin['"]\)/g) ?? [];
  assert.equal(includeBuilds.length, 2);
  for (const property of ['root','reactNativeDir','codegenDir','cliFile']) {
    const matches = gradle.match(new RegExp('^\\s*' + property + '\\s*=', 'gm')) ?? [];
    assert.equal(matches.length, 1, 'Expected exactly one React Gradle property: ' + property);
  }
  assert.doesNotMatch(bootstrap, /expo prebuild|eas build/i);
});

test('preview launcher guards stale Git sources and runs native Metro', () => {
  const script = read('scripts/dev/preview-hifzroom.sh');
  assert.match(script, /git status --porcelain/);
  assert.match(script, /git rev-parse "origin\/\$EXPECTED_BRANCH"/);
  assert.match(script, /react-native start/);
  assert.doesNotMatch(script, /expo start|EXPO_PUBLIC/);
});

test('legacy file-based router layouts and Expo type declarations are absent', () => {
  for (const file of [
    'apps/mobile/app/_layout.tsx',
    'apps/mobile/app/(student)/_layout.tsx',
    'apps/mobile/app/(teacher)/_layout.tsx',
    'apps/mobile/expo-env.d.ts',
  ]) assert.equal(fs.existsSync(path.join(root, file)), false);
});

test('native CLI Metro, Babel, TypeScript, and application configuration are wired', () => {
  const config = JSON.parse(read('apps/mobile/app.json'));
  assert.deepEqual(config, {name:'Hifzroom',displayName:'Hifzroom'});
  assert.match(read('apps/mobile/metro.config.js'), /@react-native\/metro-config/);
  assert.match(read('apps/mobile/babel.config.js'), /@react-native\/babel-preset/);
  assert.match(read('apps/mobile/tsconfig.json'), /@react-native\/typescript-config/);
  assert.match(read('package.json'), /"build:mobile:bundle": "node scripts\/mobile\/bundle-android\.mjs"/);
});

test('mobile runtime config contains no embedded service values or Expo environment', () => {
  const config = read('apps/mobile/src/config/runtime-config.ts');
  const bundle = read('scripts/mobile/bundle-android.mjs');
  const example = read('apps/mobile/.env.example');
  assert.match(config, /supabaseUrl: ''/);
  assert.match(config, /supabasePublishableKey: ''/);
  assert.match(config, /apiUrl: ''/);
  assert.match(bundle, /HIFZROOM_SUPABASE_URL/);
  assert.match(bundle, /HIFZROOM_SUPABASE_PUBLISHABLE_KEY/);
  assert.match(bundle, /HIFZROOM_API_URL/);
  assert.doesNotMatch(bundle, /EXPO_PUBLIC_/);
  assert.match(example, /HIFZROOM_API_URL/);
});


test('secondary screens are native React Navigation previews with explicit local-data labels', () => {
  const screens = [
    'apps/mobile/screens/student/ProfileScreen.tsx',
    'apps/mobile/screens/teacher/ProfileScreen.tsx',
    'apps/mobile/screens/teacher/StudentsScreen.tsx',
    'apps/mobile/screens/teacher/TasksScreen.tsx',
  ];
  for (const file of screens) {
    const source = read(file);
    assert.match(source, /PreviewPage/);
    assert.match(source, /navigation\.navigate\('Home'\)/);
    assert.doesNotMatch(source, /expo-router|useRouter/);
  }
  const journey = read('apps/mobile/screens/student/JourneyScreen.tsx');
  assert.match(journey, /WorkspacePage/);
  assert.match(journey, /fetchStudentJourney/);
  assert.doesNotMatch(journey, /PreviewPage/);
  const quranReader = read('apps/mobile/screens/student/QuranScreen.tsx');
  assert.match(quranReader, /export default function StudentQuranScreen\(\)/);
  assert.match(quranReader, /quran-pages\.json/);
  assert.match(quranReader, /quran-surahs\.json/);
  assert.match(quranReader, /quran-uthmani\.json/);
  assert.match(quranReader, /goToAdjacentPage/);
  assert.match(quranReader, /selectedPage\.ayahs\.map/);
  assert.match(quranReader, /navigation\.navigate\('Home'\)/);
  assert.doesNotMatch(quranReader, /PreviewPage/);
  assert.doesNotMatch(quranReader, /expo-router|useRouter/);

  const preview = read('apps/mobile/components/preview-ui.tsx');
  assert.match(preview, /designPreviewEnabled/);
  assert.match(preview, /لا تأتي من خادم ولا تُحفظ/);
  assert.doesNotMatch(preview, /from ['"]expo/);
});

test('unauthenticated design preview requires an explicit internal preview build flag', () => {
  const app = read('apps/mobile/App.tsx');
  const entry = read('apps/mobile/screens/EntryScreen.tsx');
  const hub = read('apps/mobile/screens/DesignPreviewHubScreen.tsx');
  assert.match(app, /MOBILE_RUNTIME_CONFIG\.designPreviewEnabled/);
  assert.match(entry, /MOBILE_RUNTIME_CONFIG\.designPreviewEnabled/);
  assert.match(entry, /navigation\.navigate\('DesignPreview'\)/);
  assert.match(hub, /بيانات توضيحية محلية/);
  assert.match(hub, /لا تنشئ حسابات أو تحفظ تغييرات/);
  assert.match(entry, /إنشاء حساب جديد/);
  assert.match(entry, /تسجيل الدخول/);
});


test('login and signup actions fail closed when API or onboarding is not configured', () => {
  const provider = read('apps/mobile/src/auth/auth-provider.tsx');
  assert.match(provider, /canSignIn: hasSupabaseRuntimeConfig\(\) && hasPlatformApiRuntimeConfig\(\)/);
  assert.match(provider, /if \(!hasPlatformApiRuntimeConfig\(\)\) throw new Error\('PLATFORM_API_NOT_CONFIGURED'\)/);
  assert.match(provider, /if \(!MOBILE_RUNTIME_CONFIG\.accountOnboardingEnabled\) throw new Error\('ONBOARDING_DISABLED'\)/);
});


test('native Gradle setup normalizes nested and top-level includeBuild calls idempotently', () => {
  const original = [
    'pluginManagement { includeBuild("../node_modules/@react-native/gradle-plugin") }',
    "includeBuild('../node_modules/@react-native/gradle-plugin')",
  ].join('\n');

  const normalized = normalizeGradleSettings(original);
  const pattern = /includeBuild\(\s*["'][^"']*@react-native\/gradle-plugin["']\s*\)/g;
  const matches = [...normalized.matchAll(pattern)];

  assert.equal(matches.length, 2);
  assert.match(
    normalized,
    /pluginManagement \{ includeBuild\("\.\.\/\.\.\/\.\.\/node_modules\/@react-native\/gradle-plugin"\) \}/,
  );
  assert.match(
    normalized,
    /^includeBuild\("\.\.\/\.\.\/\.\.\/node_modules\/@react-native\/gradle-plugin"\)$/m,
  );
  assert.equal(normalizeGradleSettings(normalized), normalized);
  assert.throws(
    () => normalizeGradleSettings("includeBuild('../node_modules/@react-native/gradle-plugin')"),
    /Expected exactly two React Native Gradle plugin includeBuild entries/,
  );
});

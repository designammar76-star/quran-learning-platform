import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  containsEmbeddedMetroBundle,
  validateInternalPreviewEnvironment,
} from '../scripts/mobile/build-android-apk.mjs';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

function previewEnvironment(overrides = {}) {
  return {
    NODE_ENV: 'test',
    HIFZROOM_DESIGN_PREVIEW: 'true',
    HIFZROOM_ACCOUNT_ONBOARDING_ENABLED: 'false',
    ...overrides,
  };
}

test('Android launcher icons are generated from the approved Hifzroom mark before packaging', () => {
  const builder = read('scripts/mobile/build-android-apk.mjs');
  const generator = read('scripts/mobile/generate-android-icons.py');
  const manifest = read('apps/mobile/android/app/src/main/AndroidManifest.xml');
  const workflow = read('.github/workflows/quality.yml');
  assert.ok(builder.includes('generate-android-icons.py'));
  assert.ok(builder.includes('verify-android-apk-icons.py'));
  const packagedIconVerifier = read('scripts/mobile/verify-android-apk-icons.py');
  assert.ok(packagedIconVerifier.includes('res/mipmap-anydpi-v26/ic_launcher.xml'));
  assert.ok(packagedIconVerifier.includes('res/drawable-nodpi-v4/hifzroom_launcher_foreground.png'));
  assert.ok(packagedIconVerifier.includes('white_background=True'));
  assert.ok(packagedIconVerifier.includes('white_background=False'));
  assert.ok(packagedIconVerifier.includes('Launcher icon must have a fully opaque white background'));
  assert.ok(generator.includes('hifzroom-logo-vertical.png'));
  assert.ok(generator.includes('height * 0.77'));
  assert.ok(generator.includes('scale=0.60'));
  for (const density of ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi']) {
    assert.ok(generator.includes(density), 'Missing launcher density: ' + density);
  }
  assert.ok(generator.includes('mipmap-anydpi-v26'));
  assert.ok(generator.includes('hifzroom_launcher_foreground'));
  assert.ok(generator.includes('drawable_dir.mkdir(parents=True, exist_ok=True)'));
  assert.ok(generator.includes('def compose_icon(mark, size, scale=0.68, background=(255, 255, 255, 255)):'));
  assert.ok(generator.includes('Image.new("RGBA", (size, size), background)'));
  assert.ok(generator.includes('verify_white_icon_png'));
  assert.ok(generator.includes('verify_transparent_foreground'));
  assert.ok(generator.includes('background=(255, 255, 255, 255)'));
  assert.ok(generator.includes('background=(0, 0, 0, 0)'));
  assert.ok(generator.includes('@android:color/white'));
  assert.ok(!generator.includes('#064C40'));
  assert.ok(generator.includes('mark.getchannel("A").getextrema()'));
  assert.ok(generator.includes('def verify_white_icon_png(path):'));
  assert.ok(generator.includes('def verify_transparent_foreground(path):'));
  assert.ok(generator.includes('alpha_min != 0 or alpha_max == 0'));
  assert.ok(manifest.includes('android:icon="@mipmap/ic_launcher"'));
  assert.ok(manifest.includes('android:roundIcon="@mipmap/ic_launcher_round"'));
  assert.ok(workflow.includes('sudo apt-get install --yes python3-pil'));
});

test('internal preview APK requires explicit preview mode and no external services', () => {
  const config = validateInternalPreviewEnvironment(previewEnvironment());
  assert.equal(config.designPreviewEnabled, true);
  assert.equal(config.accountOnboardingEnabled, false);
  assert.equal(config.supabaseUrl, '');
  assert.equal(config.supabasePublishableKey, '');
  assert.equal(config.apiUrl, '');
});

test('internal preview APK refuses a disabled preview flag', () => {
  assert.throws(
    () => validateInternalPreviewEnvironment(previewEnvironment({ HIFZROOM_DESIGN_PREVIEW: 'false' })),
    /HIFZROOM_DESIGN_PREVIEW=true/,
  );
});

test('internal preview APK refuses live services and account onboarding', () => {
  assert.throws(
    () => validateInternalPreviewEnvironment(previewEnvironment({
      HIFZROOM_SUPABASE_URL: 'https://project.supabase.co',
      HIFZROOM_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_public_test_key_123456789',
      HIFZROOM_API_URL: 'https://api.example.com',
    })),
    /must not contain external service configuration/,
  );
  assert.throws(
    () => validateInternalPreviewEnvironment(previewEnvironment({
      HIFZROOM_ACCOUNT_ONBOARDING_ENABLED: 'true',
      HIFZROOM_SUPABASE_URL: 'https://project.supabase.co',
      HIFZROOM_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_public_test_key_123456789',
      HIFZROOM_API_URL: 'https://api.example.com',
    })),
    /Account onboarding must remain disabled/,
  );
});

test('internal preview APK cannot be built as a production bundle', () => {
  assert.throws(
    () => validateInternalPreviewEnvironment({
      ...previewEnvironment(),
      NODE_ENV: 'production',
      HIFZROOM_SUPABASE_URL: 'https://project.supabase.co',
      HIFZROOM_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_public_test_key_123456789',
      HIFZROOM_API_URL: 'https://api.example.com',
    }),
    /Internal preview APK requires NODE_ENV=test/,
  );
});

test('GitHub internal preview APK is restricted to explicitly approved branches', () => {
  assert.throws(
    () => validateInternalPreviewEnvironment(previewEnvironment({ GITHUB_REF: 'refs/heads/main' })),
    /only be built from approved native integration branches/,
  );
  const currentFeaturePreview = validateInternalPreviewEnvironment(previewEnvironment({
    GITHUB_REF: 'refs/heads/feat/memorization-messaging-quran-hardening',
  }));
  assert.equal(currentFeaturePreview.designPreviewEnabled, true);
  const workflow = read('.github/workflows/quality.yml');
  assert.ok(workflow.includes('refs/heads/feat/memorization-messaging-quran-hardening'));
});

test('Gradle embeds Metro only for the explicit internal APK build', () => {
  const gradle = read('apps/mobile/android/app/build.gradle');
  const builder = read('scripts/mobile/build-android-apk.mjs');
  assert.match(gradle, /HIFZROOM_EMBED_JS_BUNDLE/);
  assert.match(gradle, /debuggableVariants\s*=/);
  assert.match(builder, /HIFZROOM_EMBED_JS_BUNDLE:\s*'true'/);
  assert.match(builder, /assembleDebug/);
  assert.match(builder, /app\/build\/generated\/assets\/react\/debug\/index\.android\.bundle/);
  assert.doesNotMatch(builder, /generated\/assets\/createBundleDebugJsAndAssets\/index\.android\.bundle/);
});

test('APK bundle verification requires the Metro asset inside the APK archive', () => {
  assert.equal(
    containsEmbeddedMetroBundle('AndroidManifest.xml\nassets/index.android.bundle\nclasses.dex\n'),
    true,
  );
  assert.equal(
    containsEmbeddedMetroBundle('AndroidManifest.xml\nassets/other.bundle\nclasses.dex\n'),
    false,
  );
  assert.equal(containsEmbeddedMetroBundle('AndroidManifest.xml\nclasses.dex\n'), false);
  const builder = read('scripts/mobile/build-android-apk.mjs');
  assert.match(builder, /\['list', apkPath\]/);
  assert.match(builder, /assets\/index\.android\.bundle/);
});

test('APK build verifies application id, debug signature, and SHA-256 provenance', () => {
  const builder = read('scripts/mobile/build-android-apk.mjs');
  assert.match(builder, /com\.hifzroom\.app/);
  assert.match(builder, /aapt/);
  assert.match(builder, /apksigner/);
  assert.match(builder, /--verbose/);
  assert.match(builder, /createHash\('sha256'\)/);
  assert.match(builder, /manifest\.json/);
  assert.match(builder, /SHA256SUMS\.txt/);
  assert.match(builder, /javascriptBundleApkEntry/);
  assert.match(builder, /deviceInstallationVerified:\s*false/);
  assert.match(builder, /Android debug signing key/);
});

test('manual APK workflow requires explicit opt-in and is branch restricted', () => {
  const workflow = read('.github/workflows/quality.yml');
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /build_internal_preview_apk:/);
  assert.match(workflow, /default: false/);
  assert.match(workflow, /refs\/heads\/integration\/native-app-account-flow/);
  assert.match(workflow, /actions\/upload-artifact@/);
  assert.match(workflow, /retention-days: 7/);
  assert.match(workflow, /HIFZROOM_DESIGN_PREVIEW: 'true'/);
  assert.match(workflow, /HIFZROOM_ACCOUNT_ONBOARDING_ENABLED: 'false'/);
});

test('root package exposes the native Android internal preview build command', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['build:mobile:apk'], 'node scripts/mobile/build-android-apk.mjs');
});

test('Hermes compiler resolves from the npm workspace root and matches React Native', () => {
  const gradle = read('apps/mobile/android/app/build.gradle');
  const configure = read('scripts/native/configure-android-project.mjs');
  const lock = JSON.parse(read('package-lock.json'));
  const reactNative = lock.packages['node_modules/react-native'];
  const hermesCompiler = lock.packages['node_modules/hermes-compiler'];

  assert.ok(reactNative?.dependencies?.['hermes-compiler'], 'React Native must pin hermes-compiler');
  assert.equal(hermesCompiler?.version, reactNative.dependencies['hermes-compiler']);
  assert.ok(gradle.includes('hermesCommand = file("../../../../node_modules/hermes-compiler/hermesc/%OS-BIN%/${hermesCompilerExecutable}").absolutePath'));
  assert.match(configure, /node_modules\/hermes-compiler/);
  assert.match(configure, /hermesVersion/);
  assert.match(configure, /hermesCommand/);
  assert.match(configure, /hermesCompilerRoot, 'hermesc', hermesHostDirectory/);
  assert.match(configure, /Hermes compiler binary is missing at/);
  assert.match(gradle, /hermesCompilerExecutable.*hermesc\.exe/);
});

test('Android toolchain pins match React Native 0.88.2 requirements', () => {
  const gradle = read('apps/mobile/android/build.gradle');
  const workflow = read('.github/workflows/quality.yml');

  assert.match(gradle, /compileSdkVersion = 37/);
  assert.match(gradle, /buildToolsVersion = "37\.0\.0"/);
  assert.match(gradle, /kotlinVersion = "2\.2\.10"/);
  assert.match(gradle, /ndkVersion = "28\.2\.13676358"/);
  assert.match(workflow, /"platforms;android-37\.0"/);
  assert.match(workflow, /"build-tools;37\.0\.0"/);
  assert.match(workflow, /"ndk;28\.2\.13676358"/);
});

test('Android CI uses the React Native 0.88 supported JDK baseline', () => {
  const workflow = read('.github/workflows/quality.yml');
  assert.match(workflow, /java-version:\s*"17"/);
});


test('React Native SVG resolves to one pinned workspace runtime', () => {
  const rootPackage = JSON.parse(read('package.json'));
  const mobilePackage = JSON.parse(read('apps/mobile/package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  const svgEntries = Object.entries(lock.packages)
    .filter(([packagePath]) => packagePath.endsWith('node_modules/react-native-svg'));

  assert.equal(rootPackage.overrides?.['react-native-svg'], '15.16.0');
  assert.equal(mobilePackage.dependencies['react-native-svg'], '15.16.0');
  assert.equal(svgEntries.length, 1, 'react-native-svg must have exactly one physical lockfile installation');
  assert.ok(svgEntries.every(([, entry]) => entry.version === '15.16.0'),
    'all installed SVG peer locations must use the same pinned version');
  assert.equal(rootPackage.devDependencies?.['react-native-svg'], '15.16.0');
});

test('Metro aliases every react-native-svg import to the single hoisted workspace copy', () => {
  const metro = read('apps/mobile/metro.config.js');
  assert.doesNotMatch(metro, /disableHierarchicalLookup:\s*true/);
  assert.match(metro, /extraNodeModules/);
  assert.match(metro, /['"]react-native-svg['"]:\s*path\.join\(workspaceNodeModules, ['"]react-native-svg['"]\)/);
  assert.match(metro, /nodeModulesPaths/);
});


test('Android release packaging never falls back to the debug signing key', () => {
  const gradle = read('apps/mobile/android/app/build.gradle');
  assert.match(gradle, /releaseSigningConfigured/);
  assert.match(gradle, /signingConfig signingConfigs\.release/);
  assert.match(gradle, /Release signing is not configured/);
  assert.doesNotMatch(gradle, /release\s*\{[^}]*signingConfig signingConfigs\.debug/s);
  assert.match(gradle, /versionCode configuredVersionCode/);
  assert.match(gradle, /versionName configuredVersionName/);
});


test('internal preview APK permits the dedicated stability branch only', () => {
  const config = validateInternalPreviewEnvironment(previewEnvironment({
    GITHUB_REF: 'refs/heads/fix/stability-runtime-icons-release',
  }));
  assert.equal(config.designPreviewEnabled, true);
});

test('React and SVG resolve to one physical runtime from the mobile workspace', () => {
  const verifier = read('scripts/mobile/verify-native-runtime.mjs');
  const workflow = read('.github/workflows/quality.yml');
  assert.match(verifier, /exactly one lockfile installation/);
  assert.match(verifier, /assertSameResolution\('react'\)/);
  assert.match(verifier, /assertSameResolution\('react-native-svg'\)/);
  assert.match(verifier, /React Native 0\.88 peer range/);
  assert.match(workflow, /node scripts\/mobile\/verify-native-runtime\.mjs/);
});


test('student and teacher home headers use the compact horizontal brand logo size', () => {
  for (const screen of [
    'apps/mobile/screens/student/HomeScreen.tsx',
    'apps/mobile/screens/teacher/HomeScreen.tsx',
  ]) {
    const source = read(screen);
    assert.match(source, /BrandLogo surface="dark" orientation="horizontal" width=\{124\} height=\{40\}/);
    assert.doesNotMatch(source, /BrandLogo surface="dark" orientation="horizontal" width=\{150\} height=\{48\}/);
  }
});

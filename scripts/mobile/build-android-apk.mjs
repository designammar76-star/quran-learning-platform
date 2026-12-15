import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { renderRuntimeConfig, validateRuntimeEnvironment } from './bundle-android.mjs';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const androidRoot = path.join(repositoryRoot, 'apps/mobile/android');
const mobileRuntimeConfigPath = path.join(repositoryRoot, 'apps/mobile/src/config/runtime-config.ts');
const apkPath = path.join(androidRoot, 'app/build/outputs/apk/debug/app-debug.apk');
// React Native 0.88.x writes the debug bundle under generated/assets/react/<variant>.
// Keep this path aligned with the actual React Gradle Plugin output, not the task name.
const bundledJavascriptPath = path.join(androidRoot, 'app/build/generated/assets/react/debug/index.android.bundle');
const artifactDirectory = path.join(repositoryRoot, 'artifacts/hifzroom-internal-preview');
const expectedApplicationId = 'com.hifzroom.app';
const expectedBuildToolsVersion = '37.0.0';
const expectedApkBundleEntry = 'assets/index.android.bundle';

function run(command, args, options) {
  const result = spawnSync(command, args, { ...options, stdio: options?.stdio ?? 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(command + ' failed with exit code ' + String(result.status ?? 'unknown') + '.');
  }
  return result;
}

export function containsEmbeddedMetroBundle(archiveListing) {
  return String(archiveListing).split(/\r?\n/).some((entry) => entry.trim() === expectedApkBundleEntry);
}

export function validateInternalPreviewEnvironment(environment = process.env) {
  if (environment.NODE_ENV !== 'test') throw new Error('Internal preview APK requires NODE_ENV=test.');
  const runtimeConfig = validateRuntimeEnvironment(environment);
  if (!runtimeConfig.designPreviewEnabled) {
    throw new Error('Set HIFZROOM_DESIGN_PREVIEW=true to build the internal design preview.');
  }
  if (runtimeConfig.accountOnboardingEnabled) {
    throw new Error('Account onboarding must remain disabled in a design-preview APK.');
  }
  if (runtimeConfig.supabaseUrl || runtimeConfig.supabasePublishableKey || runtimeConfig.apiUrl) {
    throw new Error('Internal design-preview APK must not contain external service configuration.');
  }
  const allowedRefs = new Set([
    'refs/heads/integration/native-app-account-flow',
    'refs/heads/fix/stability-runtime-icons-release',
    'refs/heads/feat/memorization-messaging-quran-hardening',
  ]);
  if (environment.GITHUB_REF && !allowedRefs.has(environment.GITHUB_REF)) {
    throw new Error('Internal preview APK can only be built from approved native integration branches.');
  }
  return runtimeConfig;
}

function resolveAndroidBuildTools(environment) {
  const sdkRoot = environment.ANDROID_HOME || environment.ANDROID_SDK_ROOT;
  if (!sdkRoot) throw new Error('ANDROID_HOME or ANDROID_SDK_ROOT must point to the installed Android SDK.');
  const directory = path.join(sdkRoot, 'build-tools', expectedBuildToolsVersion);
  return { aapt: path.join(directory, 'aapt'), apksigner: path.join(directory, 'apksigner') };
}

async function sha256(filePath) {
  const contents = await readFile(filePath);
  return createHash('sha256').update(contents).digest('hex');
}

export async function buildInternalPreviewApk(environment = process.env) {
  const runtimeConfig = validateInternalPreviewEnvironment(environment);
  const originalRuntimeConfig = await readFile(mobileRuntimeConfigPath, 'utf8');
  const buildEnvironment = { ...environment, HIFZROOM_EMBED_JS_BUNDLE: 'true' };

  try {
    await writeFile(mobileRuntimeConfigPath, renderRuntimeConfig(runtimeConfig), 'utf8');
    run('python3', [path.join(repositoryRoot, 'scripts/mobile/generate-android-icons.py')], {
      cwd: repositoryRoot,
      env: buildEnvironment,
    });
    run('bash', ['gradlew', '--no-daemon', '--stacktrace', 'assembleDebug', '-PreactNativeArchitectures=arm64-v8a'], {
      cwd: androidRoot,
      env: buildEnvironment,
    });

    const bundleInfo = await stat(bundledJavascriptPath).catch(() => null);
    if (!bundleInfo || bundleInfo.size < 100_000) {
      throw new Error('React Native Gradle did not produce the expected debug bundle at ' +
        path.relative(repositoryRoot, bundledJavascriptPath) + '.');
    }

    const apkInfo = await stat(apkPath).catch(() => null);
    if (!apkInfo || apkInfo.size < 1_000_000) throw new Error('The Android debug APK is missing or unexpectedly small.');

    const { aapt, apksigner } = resolveAndroidBuildTools(environment);
    const apkEntries = run(aapt, ['list', apkPath], {
      cwd: repositoryRoot, encoding: 'utf8', stdio: 'pipe', env: buildEnvironment,
    }).stdout;
    if (!containsEmbeddedMetroBundle(apkEntries)) {
      throw new Error('The APK was generated, but it does not contain ' + expectedApkBundleEntry + '.');
    }

    const badging = run(aapt, ['dump', 'badging', apkPath], {
      cwd: repositoryRoot, encoding: 'utf8', stdio: 'pipe', env: buildEnvironment,
    }).stdout;
    const packageLine = badging.split('\n').find((line) => line.startsWith('package:')) ?? '';
    if (!packageLine.includes("name='" + expectedApplicationId + "'")) {
      throw new Error('APK applicationId did not match ' + expectedApplicationId + '.');
    }

    run(apksigner, ['verify', '--verbose', apkPath], { cwd: repositoryRoot, env: buildEnvironment });

    // Verify launcher resources after Android packaging, not only before Gradle.
    run('python3', [
      path.join(repositoryRoot, 'scripts/mobile/verify-android-apk-icons.py'),
      apkPath,
    ], {
      cwd: repositoryRoot,
      env: buildEnvironment,
    });

    await rm(artifactDirectory, { recursive: true, force: true });
    await mkdir(artifactDirectory, { recursive: true });
    const outputApk = path.join(artifactDirectory, 'hifzroom-internal-preview-arm64.apk');
    await copyFile(apkPath, outputApk);

    const digest = await sha256(outputApk);
    const outputInfo = await stat(outputApk);
    const manifest = {
      artifactType: 'internal-visual-preview',
      applicationId: expectedApplicationId,
      variant: 'debug',
      architecture: ['arm64-v8a'],
      sourceCommit: environment.GITHUB_SHA ?? '',
      sourceRef: environment.GITHUB_REF ?? '',
      workflowRunId: environment.GITHUB_RUN_ID ?? '',
      designPreviewEnabled: true,
      accountOnboardingEnabled: false,
      externalServicesConfigured: false,
      javascriptBundleEmbedded: true,
      javascriptBundlePath: 'app/build/generated/assets/react/debug/index.android.bundle',
      javascriptBundleApkEntry: expectedApkBundleEntry,
      javascriptBundleBytes: bundleInfo.size,
      apkBytes: outputInfo.size,
      apkSha256: digest,
      signing: 'Android debug signing key generated on the ephemeral CI runner.',
      deviceInstallationVerified: false,
      builtAtUtc: new Date().toISOString(),
    };

    await writeFile(path.join(artifactDirectory, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    await writeFile(path.join(artifactDirectory, 'SHA256SUMS.txt'), digest + '  ' + path.basename(outputApk) + '\n', 'utf8');
    return { apkPath: outputApk, manifest };
  } finally {
    await writeFile(mobileRuntimeConfigPath, originalRuntimeConfig, 'utf8');
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  buildInternalPreviewApk()
    .then(({ apkPath: outputApk, manifest }) => {
      process.stdout.write(
        'Internal Hifzroom APK verified: ' + outputApk + '\n' +
        'Application ID: ' + manifest.applicationId + '\n' +
        'APK bytes: ' + manifest.apkBytes + '\n' +
        'SHA-256: ' + manifest.apkSha256 + '\n' +
        'Embedded Metro bundle: ' + manifest.javascriptBundleBytes + ' bytes\n' +
        'APK bundle entry: ' + manifest.javascriptBundleApkEntry + '\n',
      );
    })
    .catch((error) => {
      process.stderr.write('Internal Android preview build failed: ' + String(error?.message ?? error) + '\n');
      process.exitCode = 1;
    });
}

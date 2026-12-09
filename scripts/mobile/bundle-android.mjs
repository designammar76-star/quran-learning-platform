import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const mobileRoot = path.join(repositoryRoot, 'apps/mobile');
const runtimeConfigPath = path.join(mobileRoot, 'src/config/runtime-config.ts');
const reactNativeCli = path.join(repositoryRoot, 'node_modules/react-native/cli.js');

function validateHttpUrl(raw, name, allowLocalHttp = false) {
  if (!raw) return '';
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(name + ' must be a valid absolute URL.');
  }
  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.protocol !== 'https:' && !(allowLocalHttp && localHost && url.protocol === 'http:'))
  ) {
    throw new Error(name + ' must use HTTPS and must not contain credentials, query, or fragment.');
  }
  if (url.pathname !== '/' && url.pathname !== '') {
    throw new Error(name + ' must be an origin URL without a path.');
  }
  return url.origin;
}

export function validateRuntimeEnvironment(environment = process.env) {
  const supabaseUrl = validateHttpUrl(
    (environment.HIFZROOM_SUPABASE_URL ?? '').trim(),
    'HIFZROOM_SUPABASE_URL',
    environment.NODE_ENV !== 'production',
  );
  const apiUrl = validateHttpUrl(
    (environment.HIFZROOM_API_URL ?? '').trim(),
    'HIFZROOM_API_URL',
    environment.NODE_ENV !== 'production',
  );
  const publishableKey = (environment.HIFZROOM_SUPABASE_PUBLISHABLE_KEY ?? '').trim();

  if (
    publishableKey &&
    (/sb_secret_/i.test(publishableKey) || /service_role/i.test(publishableKey) || /secret/i.test(publishableKey))
  ) {
    throw new Error('Only a Supabase publishable key is allowed in the mobile bundle.');
  }

  const configuredValues = [supabaseUrl, publishableKey, apiUrl].filter(Boolean).length;
  if (configuredValues !== 0 && configuredValues !== 3) {
    throw new Error('Provide all three HIFZROOM runtime settings together, or leave all three empty for source-only checks.');
  }

  if (publishableKey && publishableKey.length < 20) {
    throw new Error('HIFZROOM_SUPABASE_PUBLISHABLE_KEY is too short to be valid.');
  }

  return { supabaseUrl, supabasePublishableKey: publishableKey, apiUrl };
}

export function renderRuntimeConfig(config) {
  return [
    'export type MobileRuntimeConfig = {',
    '  supabaseUrl: string;',
    '  supabasePublishableKey: string;',
    '  apiUrl: string;',
    '};',
    '',
    '/** Generated for a single Metro bundle; never put server-only secrets here. */',
    'export const MOBILE_RUNTIME_CONFIG: Readonly<MobileRuntimeConfig> = Object.freeze(',
    '  ' + JSON.stringify(config, null, 2).replace(/\n/g, '\n  '),
    ');',
    '',
    'export function hasSupabaseRuntimeConfig(): boolean {',
    '  return Boolean(MOBILE_RUNTIME_CONFIG.supabaseUrl && MOBILE_RUNTIME_CONFIG.supabasePublishableKey);',
    '}',
    '',
    'export function hasPlatformApiRuntimeConfig(): boolean {',
    '  return Boolean(MOBILE_RUNTIME_CONFIG.apiUrl);',
    '}',
    '',
  ].join('\n');
}

export async function buildAndroidBundle(environment = process.env) {
  const runtimeConfig = validateRuntimeEnvironment(environment);
  const originalConfig = await readFile(runtimeConfigPath, 'utf8');
  const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'hifzroom-metro-'));
  const bundlePath = path.join(temporaryDirectory, 'index.android.bundle');
  const assetsPath = path.join(temporaryDirectory, 'assets');

  try {
    await writeFile(runtimeConfigPath, renderRuntimeConfig(runtimeConfig), 'utf8');
    const result = spawnSync(process.execPath, [
      reactNativeCli,
      'bundle',
      '--platform', 'android',
      '--dev', 'false',
      '--entry-file', 'index.js',
      '--bundle-output', bundlePath,
      '--assets-dest', assetsPath,
      '--reset-cache',
    ], {
      cwd: mobileRoot,
      env: environment,
      stdio: 'inherit',
    });

    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error('React Native Metro bundle failed.');
    const { size } = await (await import('node:fs/promises')).stat(bundlePath);
    if (size < 1024) throw new Error('Generated Android bundle is unexpectedly small.');

    return { bundleSize: size, runtimeConfigured: configured(runtimeConfig) };
  } finally {
    await writeFile(runtimeConfigPath, originalConfig, 'utf8');
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

function configured(config) {
  return Boolean(config.supabaseUrl && config.supabasePublishableKey && config.apiUrl);
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  buildAndroidBundle()
    .then(({ bundleSize, runtimeConfigured }) => {
      process.stdout.write(
        'Native Android JavaScript bundle verified (' + bundleSize +
        ' bytes; service configuration: ' + (runtimeConfigured ? 'complete' : 'source-only') + ').\n',
      );
    })
    .catch((error) => {
      process.stderr.write('Native Android bundle failed: ' + String(error?.message ?? error) + '\n');
      process.exitCode = 1;
    });
}

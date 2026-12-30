import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiRequire = createRequire(path.join(root, 'apps/api/package.json'));
const ts = apiRequire('typescript');

apiRequire.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  module._compile(compiled.outputText, filename);
};

const { AUTH_CALLBACK_URL, parseAuthCallbackUrl } = apiRequire(
  path.join(root, 'apps/mobile/src/auth/auth-callback-url.ts'),
);
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('accepts exactly one PKCE authorization code on the canonical callback URL', () => {
  assert.deepEqual(
    parseAuthCallbackUrl(AUTH_CALLBACK_URL + '?code=one-time-code'),
    { kind: 'pkce', code: 'one-time-code' },
  );
});

test('accepts each supported Supabase email OTP type', () => {
  for (const type of ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email']) {
    assert.deepEqual(
      parseAuthCallbackUrl(AUTH_CALLBACK_URL + '?token_hash=opaque-token&type=' + type),
      { kind: 'otp', tokenHash: 'opaque-token', type },
    );
  }
});

test('rejects a different scheme, host, path, port, user-info, and malformed URLs', () => {
  const invalidUrls = [
    'https://auth/callback?code=value',
    'hifzroom://other/callback?code=value',
    'hifzroom://auth/callback-extra?code=value',
    'hifzroom://auth/callback/extra?code=value',
    'hifzroom://auth:443/callback?code=value',
    'hifzroom://user@auth/callback?code=value',
    'hifzroom://auth@other/callback?code=value',
    'not a valid URL',
  ];

  for (const url of invalidUrls) assert.equal(parseAuthCallbackUrl(url), null, url);
});

test('rejects missing, empty, duplicated, or ambiguous credentials', () => {
  const invalidUrls = [
    AUTH_CALLBACK_URL,
    AUTH_CALLBACK_URL + '?code=',
    AUTH_CALLBACK_URL + '?code=first&code=second',
    AUTH_CALLBACK_URL + '?code=first&token_hash=second&type=signup',
    AUTH_CALLBACK_URL + '?token_hash=',
    AUTH_CALLBACK_URL + '?token_hash=value',
    AUTH_CALLBACK_URL + '?token_hash=first&token_hash=second&type=signup',
    AUTH_CALLBACK_URL + '?token_hash=value&type=unsupported',
    AUTH_CALLBACK_URL + '?token_hash=value&type=signup&type=invite',
  ];

  for (const url of invalidUrls) assert.equal(parseAuthCallbackUrl(url), null, url);
});

test('Android intent filter matches the exact canonical callback and reuses the activity', () => {
  const manifest = read('apps/mobile/android/app/src/main/AndroidManifest.xml');
  const viewFilter = [...manifest.matchAll(/<intent-filter\\b[^>]*>([\\s\\S]*?)<\\/intent-filter>/g)]
    .find(([, body]) => body.includes('android.intent.action.VIEW'));

  assert.ok(viewFilter, 'Android must declare a VIEW intent filter');
  const dataTag = viewFilter[1].match(/<data\\b([^>]*)\\/>/);
  assert.ok(dataTag, 'The callback intent filter must declare one data element');

  const attribute = (name) =>
    dataTag[1].match(new RegExp('android:' + name + '="([^"]+)"'))?.[1] ?? null;
  const callback = new URL(AUTH_CALLBACK_URL);

  assert.equal(attribute('scheme'), callback.protocol.slice(0, -1));
  assert.equal(attribute('host'), callback.hostname);
  assert.equal(attribute('path'), callback.pathname);
  assert.equal(attribute('pathPrefix'), null);
  assert.match(manifest, /android:launchMode="singleTask"/);
});

test('AuthProvider and signup use the same validated callback contract', () => {
  const provider = read('apps/mobile/src/auth/auth-provider.tsx');
  assert.match(provider, /parseAuthCallbackUrl\\(url\\)/);
  assert.match(provider, /callback\\.kind === 'pkce'/);
  assert.match(provider, /emailRedirectTo: AUTH_CALLBACK_URL/);
  assert.match(provider, /callback\\.tokenHash/);
  assert.doesNotMatch(provider, /allowedOtpType|new URL\\(url\\)/);
});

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

const { createNativeAuthStorage } = apiRequire(
  path.join(root, 'apps/mobile/src/auth/native-auth-storage-adapter.ts'),
);

function createKeychain(overrides = {}) {
  const calls = [];
  const keychain = {
    async getGenericPassword(options) {
      calls.push({ method: 'get', options });
      return false;
    },
    async setGenericPassword(username, password, options) {
      calls.push({ method: 'set', username, password, options });
      return { service: options.service, storage: 'mock-keychain' };
    },
    async resetGenericPassword(options) {
      calls.push({ method: 'reset', options });
      return true;
    },
    ...overrides,
  };
  return { keychain, calls };
}

const service = (key) => 'com.hifzroom.auth.' + key;

test('maps a missing native credential to null for Supabase', async () => {
  const { keychain, calls } = createKeychain();
  const storage = createNativeAuthStorage(keychain);

  assert.equal(await storage.getItem('sb-project-auth-token'), null);
  assert.deepEqual(calls, [{ method: 'get', options: { service: service('sb-project-auth-token') } }]);
});

test('returns only the stored password and uses the namespaced service', async () => {
  const { keychain, calls } = createKeychain({
    async getGenericPassword(options) {
      calls.push({ method: 'get', options });
      return { username: 'supabase-session', password: 'session-secret' };
    },
  });
  const storage = createNativeAuthStorage(keychain);

  assert.equal(await storage.getItem('sb-project-auth-token'), 'session-secret');
  assert.equal(calls[0].options.service, service('sb-project-auth-token'));
});

test('propagates native read failures rather than treating them as missing sessions', async () => {
  const failure = new Error('native keychain unavailable');
  const { keychain } = createKeychain({ async getGenericPassword() { throw failure; } });
  const storage = createNativeAuthStorage(keychain);

  await assert.rejects(storage.getItem('sb-project-auth-token'), (error) => error === failure);
});

test('stores session values with the fixed username and key-specific service', async () => {
  const { keychain, calls } = createKeychain();
  const storage = createNativeAuthStorage(keychain);

  assert.equal(await storage.setItem('sb-project-auth-token', 'refresh-secret'), undefined);
  assert.deepEqual(calls, [{
    method: 'set',
    username: 'supabase-session',
    password: 'refresh-secret',
    options: { service: service('sb-project-auth-token') },
  }]);
});

test('fails closed when the Keychain API reports an unsuccessful write', async () => {
  const { keychain } = createKeychain({ async setGenericPassword() { return false; } });
  const storage = createNativeAuthStorage(keychain);

  await assert.rejects(
    storage.setItem('sb-project-auth-token', 'must-not-be-logged'),
    (error) => error.message === 'SECURE_SESSION_STORAGE_FAILED' && !error.message.includes('must-not-be-logged'),
  );
});

test('propagates native write failures', async () => {
  const failure = new Error('native write failed');
  const { keychain } = createKeychain({ async setGenericPassword() { throw failure; } });
  const storage = createNativeAuthStorage(keychain);

  await assert.rejects(storage.setItem('sb-project-auth-token', 'secret'), (error) => error === failure);
});

test('removes the matching namespaced credential', async () => {
  const { keychain, calls } = createKeychain();
  const storage = createNativeAuthStorage(keychain);

  await storage.removeItem('sb-project-auth-token');
  assert.deepEqual(calls, [{ method: 'reset', options: { service: service('sb-project-auth-token') } }]);
});

test('propagates native removal failures so sign-out cleanup is not silently reported as complete', async () => {
  const failure = new Error('native removal failed');
  const { keychain } = createKeychain({ async resetGenericPassword() { throw failure; } });
  const storage = createNativeAuthStorage(keychain);

  await assert.rejects(storage.removeItem('sb-project-auth-token'), (error) => error === failure);
});

test('isolates different Supabase storage keys into separate Keychain services', async () => {
  const { keychain, calls } = createKeychain();
  const storage = createNativeAuthStorage(keychain);

  await storage.getItem('sb-project-auth-token');
  await storage.getItem('sb-other-auth-token');

  assert.notEqual(calls[0].options.service, calls[1].options.service);
  assert.deepEqual(calls.map((call) => call.options.service), [
    service('sb-project-auth-token'),
    service('sb-other-auth-token'),
  ]);
});

test('native storage wires the adapter to react-native-keychain without a weaker fallback', () => {
  const source = fs.readFileSync(path.join(root, 'apps/mobile/src/auth/native-auth-storage.ts'), 'utf8');
  assert.match(source, /import \* as Keychain from 'react-native-keychain'/);
  assert.match(source, /createNativeAuthStorage\(Keychain\)/);
  assert.doesNotMatch(source, /AsyncStorage|localStorage|console\.(?:log|warn|error)/);
});

test('fails closed when the Keychain API reports an unsuccessful removal', async () => {
  const { keychain } = createKeychain({ async resetGenericPassword() { return false; } });
  const storage = createNativeAuthStorage(keychain);

  await assert.rejects(
    storage.removeItem('sb-project-auth-token'),
    (error) => error.message === 'SECURE_SESSION_STORAGE_FAILED',
  );
});

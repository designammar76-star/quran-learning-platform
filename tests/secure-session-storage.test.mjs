import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import fs from 'node:fs';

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
    },
  });
  module._compile(compiled.outputText, filename);
};

const { createSecureSessionStorage } = rootRequire(
  path.join(root, 'apps/mobile/src/auth/secure-session-storage.ts'),
);

class MemorySecureStore {
  values = new Map();
  writes = 0;
  failAfterWrites = Number.POSITIVE_INFINITY;

  async getItemAsync(key) {
    return this.values.has(key) ? this.values.get(key) : null;
  }

  async setItemAsync(key, value) {
    this.writes += 1;
    if (this.writes > this.failAfterWrites) {
      throw new Error('Simulated secure storage write failure.');
    }
    this.values.set(key, value);
  }

  async deleteItemAsync(key) {
    this.values.delete(key);
  }
}

test('secure adapter round-trips a session containing Arabic and multi-byte Unicode', async () => {
  const backend = new MemorySecureStore();
  const storage = createSecureSessionStorage(backend);
  const session = JSON.stringify({
    access_token: 'a'.repeat(6000),
    refresh_token: 'r'.repeat(2500),
    user: { email: 'طالب@example.test', displayName: 'مُتعلم 🌙' },
  });

  await storage.setItem('sb-project-auth-token', session);

  assert.equal(
    await storage.getItem('sb-project-auth-token'),
    session,
  );

  const chunkValues = [...backend.values.entries()]
    .filter(([key]) => key.includes('.chunk.'))
    .map(([, value]) => value);

  assert.ok(chunkValues.length > 1);
  for (const chunk of chunkValues) {
    assert.ok(Buffer.byteLength(chunk, 'utf8') <= 1400);
  }
});

test('failed writes preserve the previously committed session generation', async () => {
  const backend = new MemorySecureStore();
  const storage = createSecureSessionStorage(backend);

  await storage.setItem('sb-project-auth-token', 'previous-session');
  backend.writes = 0;
  backend.failAfterWrites = 1;

  await assert.rejects(
    storage.setItem('sb-project-auth-token', 'n'.repeat(5000)),
    /Simulated secure storage write failure/,
  );

  backend.failAfterWrites = Number.POSITIVE_INFINITY;
  assert.equal(
    await storage.getItem('sb-project-auth-token'),
    'previous-session',
  );
});

test('removeItem deletes the active manifest and all chunks', async () => {
  const backend = new MemorySecureStore();
  const storage = createSecureSessionStorage(backend);

  await storage.setItem('sb-project-auth-token', 'session-to-remove');
  assert.ok(backend.values.size > 0);

  await storage.removeItem('sb-project-auth-token');

  assert.equal(await storage.getItem('sb-project-auth-token'), null);
  assert.equal(backend.values.size, 0);
});

test('corrupted or incomplete manifests never return a partial session', async () => {
  const backend = new MemorySecureStore();
  const storage = createSecureSessionStorage(backend);

  await storage.setItem('sb-project-auth-token', 'complete-session');
  const manifestKey = [...backend.values.keys()].find((key) =>
    key.endsWith('.manifest'),
  );
  assert.ok(manifestKey);

  backend.values.set(manifestKey, '{invalid-json');
  assert.equal(await storage.getItem('sb-project-auth-token'), null);
});

test('independent Supabase storage keys remain isolated', async () => {
  const backend = new MemorySecureStore();
  const storage = createSecureSessionStorage(backend);

  await storage.setItem('supabase-project-a', 'session-a');
  await storage.setItem('supabase-project-b', 'session-b');

  assert.equal(await storage.getItem('supabase-project-a'), 'session-a');
  assert.equal(await storage.getItem('supabase-project-b'), 'session-b');

  await storage.removeItem('supabase-project-a');
  assert.equal(await storage.getItem('supabase-project-a'), null);
  assert.equal(await storage.getItem('supabase-project-b'), 'session-b');
});

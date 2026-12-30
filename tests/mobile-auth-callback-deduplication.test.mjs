import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiRequire = createRequire(path.join(root, 'apps/api/package.json'));
const ts = apiRequire('typescript');

apiRequire.extensions['.ts'] = (module, filename) => {
  const fs = apiRequire('node:fs');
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

const { createAuthCallbackDeduplicator } = apiRequire(
  path.join(root, 'apps/mobile/src/auth/auth-callback-deduplicator.ts'),
);

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

test('coalesces concurrent exchanges of the same one-time callback credential', async () => {
  const deduplicator = createAuthCallbackDeduplicator();
  const gate = deferred();
  let calls = 0;
  const operation = async () => {
    calls += 1;
    await gate.promise;
  };

  const first = deduplicator.run('pkce:authorization-code', operation);
  const second = deduplicator.run('pkce:authorization-code', operation);
  await Promise.resolve();

  assert.equal(calls, 1);
  gate.resolve();
  await Promise.all([first, second]);
  assert.equal(calls, 1);
});

test('does not exchange a successfully processed callback again', async () => {
  const deduplicator = createAuthCallbackDeduplicator();
  let calls = 0;
  const operation = async () => { calls += 1; };

  await deduplicator.run('pkce:completed-code', operation);
  await deduplicator.run('pkce:completed-code', operation);

  assert.equal(calls, 1);
});

test('keeps distinct callback credentials independent', async () => {
  const deduplicator = createAuthCallbackDeduplicator();
  const calls = [];
  await Promise.all([
    deduplicator.run('pkce:first-code', async () => { calls.push('first'); }),
    deduplicator.run('pkce:second-code', async () => { calls.push('second'); }),
  ]);

  assert.deepEqual(calls.sort(), ['first', 'second']);
});

test('shares an in-flight failure but allows a fresh retry afterwards', async () => {
  const deduplicator = createAuthCallbackDeduplicator();
  const gate = deferred();
  let calls = 0;
  const failedOperation = async () => {
    calls += 1;
    await gate.promise;
    throw new Error('temporary provider failure');
  };

  const first = deduplicator.run('pkce:retryable-code', failedOperation);
  const second = deduplicator.run('pkce:retryable-code', failedOperation);
  await Promise.resolve();
  assert.equal(calls, 1);

  gate.resolve();
  const results = await Promise.allSettled([first, second]);
  assert.deepEqual(results.map((item) => item.status), ['rejected', 'rejected']);
  assert.equal(calls, 1);

  await deduplicator.run('pkce:retryable-code', async () => { calls += 1; });
  assert.equal(calls, 2);
});

test('bounds completed callback memory and evicts the oldest credential', async () => {
  const deduplicator = createAuthCallbackDeduplicator(2);
  let calls = 0;
  const operation = async () => { calls += 1; };

  await deduplicator.run('pkce:first', operation);
  await deduplicator.run('pkce:second', operation);
  await deduplicator.run('pkce:third', operation);
  await deduplicator.run('pkce:first', operation);

  assert.equal(calls, 4);
});

test('rejects empty keys and invalid cache limits', async () => {
  const deduplicator = createAuthCallbackDeduplicator();
  await assert.rejects(deduplicator.run('   ', async () => undefined), /AUTH_CALLBACK_KEY_REQUIRED/);
  assert.throws(() => createAuthCallbackDeduplicator(0), /positive safe integer/);
  assert.throws(() => createAuthCallbackDeduplicator(1.5), /positive safe integer/);
});

test('AuthProvider routes PKCE codes and OTP hashes through the shared deduplicator', async () => {
  const source = apiRequire('node:fs').readFileSync(
    path.join(root, 'apps/mobile/src/auth/auth-provider.tsx'),
    'utf8',
  );
  assert.match(source, /parseAuthCallbackUrl\(url\)/);
  assert.match(source, /authCallbackDeduplicator\.run\('pkce:' \+ callback\.code/);
  assert.match(source, /exchangeCodeForSession\(callback\.code\)/);
  assert.match(source, /otp:' \+ callback\.type \+ ':' \+ callback\.tokenHash/);
  assert.match(source, /verifyOtp\(\{/);
});

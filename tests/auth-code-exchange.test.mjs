import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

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

const { createCodeExchangeOnce } = rootRequire(
  path.join(root, 'apps/mobile/src/auth/one-time-code-exchange.ts'),
);

test('concurrent callback replays share one PKCE exchange', async () => {
  let calls = 0;
  let release;
  const wait = new Promise((resolve) => {
    release = resolve;
  });

  const exchangeOnce = createCodeExchangeOnce(async (code) => {
    calls += 1;
    assert.equal(code, 'pkce-code-one');
    await wait;
    return { error: null };
  });

  const first = exchangeOnce('pkce-code-one');
  const second = exchangeOnce('pkce-code-one');
  await Promise.resolve();

  assert.equal(calls, 1);
  release();

  const [firstResult, secondResult] = await Promise.all([first, second]);
  assert.equal(firstResult.error, null);
  assert.equal(secondResult.error, null);
  assert.equal(calls, 1);
});

test('completed one-time codes are not exchanged again', async () => {
  let calls = 0;
  const exchangeOnce = createCodeExchangeOnce(async () => {
    calls += 1;
    return { error: null };
  });

  await exchangeOnce('same-code');
  await exchangeOnce('same-code');

  assert.equal(calls, 1);
});

test('different authorization codes use independent exchanges', async () => {
  const exchanged = [];
  const exchangeOnce = createCodeExchangeOnce(async (code) => {
    exchanged.push(code);
    return { error: null };
  });

  await exchangeOnce('code-a');
  await exchangeOnce('code-b');

  assert.deepEqual(exchanged, ['code-a', 'code-b']);
});

test('failed exchanges are cached and do not retry a one-time code', async () => {
  let calls = 0;
  const providerError = new Error('code already expired');
  const exchangeOnce = createCodeExchangeOnce(async () => {
    calls += 1;
    throw providerError;
  });

  const first = await exchangeOnce('expired-code');
  const second = await exchangeOnce('expired-code');

  assert.equal(first.error, providerError);
  assert.equal(second.error, providerError);
  assert.equal(calls, 1);
});

test('empty codes are rejected without calling the provider', async () => {
  let calls = 0;
  const exchangeOnce = createCodeExchangeOnce(async () => {
    calls += 1;
    return { error: null };
  });

  const result = await exchangeOnce('');
  assert.ok(result.error instanceof Error);
  assert.equal(calls, 0);
});

test('completed cache entries are bounded without evicting in-flight work', async () => {
  let calls = 0;
  const exchangeOnce = createCodeExchangeOnce(async () => {
    calls += 1;
    return { error: null };
  }, 2);

  await exchangeOnce('code-a');
  await exchangeOnce('code-b');
  await exchangeOnce('code-c');

  // The oldest completed key is pruned after the cache exceeds its limit.
  await exchangeOnce('code-a');
  assert.equal(calls, 4);
});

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
  const compiled = ts.transpileModule(source, { fileName: filename, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  module._compile(compiled.outputText, filename);
};
const { fetchCurrentPlatformAccount } = rootRequire(path.join(root, 'apps/mobile/src/api/platform-account.ts'));
const account = { id: '2df4e4d7-a7e1-49d0-8d17-cb1a7b4b4d2f', role: 'student', accountStatus: 'active', displayName: 'طالب', accountReadiness: 'guardian_consent_required', profile: { ageBand: '10-13' } };
function response(status, body) { return { status, ok: status >= 200 && status < 300, async json() { return body; } }; }

test('calls the protected current-account endpoint with a bearer token', async () => {
  let request;
  const result = await fetchCurrentPlatformAccount('access-token', 'https://api.example.test', async (url, options) => { request = { url, options }; return response(200, account); });
  assert.equal(result.state, 'linked');
  assert.equal(request.url, 'https://api.example.test/api/v1/me');
  assert.equal(request.options.headers.Authorization, 'Bearer access-token');
});

test('recognizes an unlinked external identity without exposing provider details', async () => {
  const result = await fetchCurrentPlatformAccount('token', 'https://api.example.test', async () => response(404, { code: 'ACCOUNT_NOT_LINKED' }));
  assert.deepEqual(result, { state: 'not_linked' });
});

test('does not treat API or database failures as an active account', async () => {
  const result = await fetchCurrentPlatformAccount('token', 'https://api.example.test', async () => response(503, { code: 'DATABASE_UNAVAILABLE' }));
  assert.deepEqual(result, { state: 'unavailable' });
});

test('rejects malformed account responses', async () => {
  const result = await fetchCurrentPlatformAccount('token', 'https://api.example.test', async () => response(200, { role: 'admin' }));
  assert.deepEqual(result, { state: 'unavailable' });
});

test('requires HTTPS outside development and never sends an empty bearer token', async () => {
  let calls = 0;
  const insecure = await fetchCurrentPlatformAccount('token', 'http://api.example.test', async () => { calls += 1; return response(200, account); });
  const empty = await fetchCurrentPlatformAccount('', 'https://api.example.test', async () => { calls += 1; return response(200, account); });
  assert.deepEqual(insecure, { state: 'unavailable' });
  assert.deepEqual(empty, { state: 'unauthenticated' });
  assert.equal(calls, 0);
});

test('reports missing API configuration explicitly', async () => {
  const result = await fetchCurrentPlatformAccount('token', '', async () => response(200, account));
  assert.deepEqual(result, { state: 'not_configured' });
});

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rootRequire = createRequire(path.join(root, 'package.json'));
const ts = rootRequire('typescript');
rootRequire.extensions['.ts'] = (module, filename) => {
  const fs = rootRequire('node:fs');
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      strict: true,
      esModuleInterop: true,
    },
  });
  module._compile(compiled.outputText, filename);
};

const { createApiClient, ApiError } = rootRequire(
  path.join(root, 'apps/mobile/src/api/api-client.ts'),
);
const { fetchCurrentPlatformAccount } = rootRequire(
  path.join(root, 'apps/mobile/src/api/platform-account.ts'),
);
const account = {
  id: '2df4e4d7-a7e1-49d0-8d17-cb1a7b4b4d2f',
  role: 'student',
  accountStatus: 'active',
  displayName: 'طالب',
  accountReadiness: 'guardian_consent_required',
  profile: { ageBand: '10-13' },
};

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function createTestClient(options = {}) {
  return createApiClient({
    getAccessToken: options.getAccessToken ?? (async () => 'access-token'),
    apiBaseUrl: options.apiBaseUrl ?? (() => 'https://api.example.test'),
    isDevelopment: options.isDevelopment ?? false,
    fetcher: options.fetcher ?? (async () => jsonResponse(200, account)),
  });
}

test('calls the protected current-account endpoint with the Supabase bearer token', async () => {
  let request;
  const client = createTestClient({
    fetcher: async (url, options) => {
      request = { url, options };
      return jsonResponse(200, account);
    },
  });

  const result = await fetchCurrentPlatformAccount(client.get);
  assert.equal(result.state, 'linked');
  assert.equal(request.url, 'https://api.example.test/api/v1/me');
  assert.equal(request.options.headers.get('Authorization'), 'Bearer access-token');
  assert.equal(request.options.credentials, 'omit');
});

test('recognizes an unlinked external identity without exposing provider details', async () => {
  const client = createTestClient({
    fetcher: async () => jsonResponse(404, { code: 'ACCOUNT_NOT_LINKED' }),
  });

  const result = await fetchCurrentPlatformAccount(client.get);
  assert.deepEqual(result, { state: 'not_linked' });
});

test('does not treat API or database failures as an active account', async () => {
  const client = createTestClient({
    fetcher: async () => jsonResponse(503, { code: 'DATABASE_UNAVAILABLE' }),
  });

  const result = await fetchCurrentPlatformAccount(client.get);
  assert.deepEqual(result, { state: 'unavailable' });
});

test('rejects malformed account responses', async () => {
  const client = createTestClient({
    fetcher: async () => jsonResponse(200, { role: 'admin' }),
  });

  const result = await fetchCurrentPlatformAccount(client.get);
  assert.deepEqual(result, { state: 'unavailable' });
});

test('requires HTTPS outside development and never sends an empty bearer token', async () => {
  let fetchCalls = 0;
  const insecure = createTestClient({
    apiBaseUrl: () => 'http://api.example.test',
    fetcher: async () => {
      fetchCalls += 1;
      return jsonResponse(200, account);
    },
  });
  const empty = createTestClient({
    getAccessToken: async () => null,
    fetcher: async () => {
      fetchCalls += 1;
      return jsonResponse(200, account);
    },
  });

  assert.deepEqual(await fetchCurrentPlatformAccount(insecure.get), { state: 'unavailable' });
  await assert.rejects(
    () => empty.get('/me'),
    (error) => error instanceof ApiError && error.code === 'SESSION_EXPIRED',
  );
  assert.equal(fetchCalls, 0);
});

test('reports missing API configuration explicitly', async () => {
  const client = createTestClient({
    apiBaseUrl: () => '',
  });

  const result = await fetchCurrentPlatformAccount(client.get);
  assert.deepEqual(result, { state: 'not_configured' });
});

test('refreshes the session once after a 401 and retries with the refreshed token', async () => {
  const tokens = [];
  const authorizationHeaders = [];
  let calls = 0;
  const client = createTestClient({
    getAccessToken: async (forceRefresh = false) => {
      tokens.push(forceRefresh);
      return forceRefresh ? 'fresh-token' : 'expired-token';
    },
    fetcher: async (_url, options) => {
      calls += 1;
      authorizationHeaders.push(options.headers.get('Authorization'));
      return calls === 1
        ? jsonResponse(401, { code: 'TOKEN_EXPIRED', message: 'Expired' })
        : jsonResponse(200, account);
    },
  });

  const result = await fetchCurrentPlatformAccount(client.get);
  assert.equal(result.state, 'linked');
  assert.deepEqual(tokens, [false, true]);
  assert.deepEqual(authorizationHeaders, ['Bearer expired-token', 'Bearer fresh-token']);
  assert.equal(calls, 2);
});

test('rejects unsafe paths before making a network request', async () => {
  let fetchCalls = 0;
  const client = createTestClient({
    fetcher: async () => {
      fetchCalls += 1;
      return jsonResponse(200, account);
    },
  });

  await assert.rejects(
    () => client.get('//other-host.example'),
    (error) => error instanceof ApiError && error.code === 'API_PATH_INVALID',
  );
  assert.equal(fetchCalls, 0);
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workspaceRequire = createRequire(path.join(root, 'apps/api/package.json'));
const ts = workspaceRequire('typescript');

workspaceRequire('reflect-metadata');

workspaceRequire.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      experimentalDecorators: true,
      emitDecoratorMetadata: true,
      esModuleInterop: true,
    },
  });
  module._compile(compiled.outputText, filename);
};

const { SupabaseAuthGuard } = workspaceRequire(
  path.join(root, 'apps/api/src/modules/auth/supabase-auth.guard.ts'),
);

const VALID_USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SUPABASE_URL = 'https://example-project.supabase.co';
const PUBLISHABLE_KEY = 'sb_publishable_test_key';

function makeContext(request = { headers: {} }, isPublic = false) {
  const reflector = {
    getAllAndOverride: (_key, targets) => {
      assert.equal(targets.length, 2);
      return isPublic;
    },
  };

  return {
    guard: new SupabaseAuthGuard(reflector),
    context: {
      getHandler: () => function handler() {},
      getClass: () => class TestController {},
      switchToHttp: () => ({ getRequest: () => request }),
    },
    request,
  };
}

function configureEnvironment(t, overrides = {}) {
  const keys = ['NODE_ENV', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

  process.env.NODE_ENV = 'test';
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_PUBLISHABLE_KEY;

  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }

  t.after(() => {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
}

function stubFetch(t, implementation) {
  const previous = globalThis.fetch;
  globalThis.fetch = implementation;
  t.after(() => {
    globalThis.fetch = previous;
  });
}

function providerResponse(status, body = { id: VALID_USER_ID, email_confirmed_at: '2025-01-01T00:00:00.000Z' }, headers = {}) {
  return new Response(
    body === null ? '' : JSON.stringify(body),
    {
      status,
      headers: {
        'content-type': 'application/json',
        ...headers,
      },
    },
  );
}

function setValidEnvironment(t) {
  configureEnvironment(t, {
    NODE_ENV: 'test',
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
  });
}

test('explicitly public routes bypass Supabase without contacting the provider', async (t) => {
  configureEnvironment(t);
  stubFetch(t, async () => {
    assert.fail('Public routes must not call Supabase Auth.');
  });

  const { guard, context } = makeContext({ headers: {} }, true);
  assert.equal(await guard.canActivate(context), true);
});

test('missing and malformed bearer credentials are rejected with 401', async (t) => {
  setValidEnvironment(t);
  stubFetch(t, async () => {
    assert.fail('Malformed credentials must be rejected before network access.');
  });

  for (const authorization of [undefined, '', 'Basic token', 'Bearer', 'Bearer token extra']) {
    const request = {
      headers: authorization === undefined ? {} : { authorization },
    };
    const { guard, context } = makeContext(request);

    await assert.rejects(
      guard.canActivate(context),
      (error) => error.getStatus?.() === 401,
      'Expected 401 for Authorization: ' + String(authorization),
    );
  }
});

test('oversized bearer tokens are rejected before network access', async (t) => {
  setValidEnvironment(t);
  stubFetch(t, async () => {
    assert.fail('Oversized credentials must not reach the provider.');
  });

  const { guard, context } = makeContext({
    headers: { authorization: 'Bearer ' + 'a'.repeat(8193) },
  });

  await assert.rejects(guard.canActivate(context), (error) => error.getStatus?.() === 401);
});

test('missing provider configuration fails closed with 503', async (t) => {
  configureEnvironment(t);
  stubFetch(t, async () => {
    assert.fail('Missing configuration must be detected before network access.');
  });

  const { guard, context } = makeContext({
    headers: { authorization: 'Bearer valid-looking-token' },
  });

  await assert.rejects(guard.canActivate(context), (error) => error.getStatus?.() === 503);
});

test('non-HTTPS remote provider URLs are rejected with 503', async (t) => {
  configureEnvironment(t, {
    NODE_ENV: 'production',
    SUPABASE_URL: 'http://example-project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
  });
  stubFetch(t, async () => {
    assert.fail('Insecure remote provider URLs must not be contacted.');
  });

  const { guard, context } = makeContext({
    headers: { authorization: 'Bearer valid-looking-token' },
  });

  await assert.rejects(guard.canActivate(context), (error) => error.getStatus?.() === 503);
});

test('invalid or expired provider credentials are rejected with 401', async (t) => {
  setValidEnvironment(t);
  let status = 401;
  stubFetch(t, async () => providerResponse(status, { message: 'invalid token' }));

  for (const providerStatus of [401, 403]) {
    status = providerStatus;
    const { guard, context } = makeContext({
      headers: { authorization: 'Bearer invalid-token' },
    });

    await assert.rejects(
      guard.canActivate(context),
      (error) => error.getStatus?.() === 401,
      'Expected 401 for provider response ' + providerStatus,
    );
  }
});

test('provider HTTP failures fail closed with 503', async (t) => {
  setValidEnvironment(t);
  stubFetch(t, async () => providerResponse(503, { message: 'unavailable' }));

  const { guard, context } = makeContext({
    headers: { authorization: 'Bearer valid-looking-token' },
  });

  await assert.rejects(guard.canActivate(context), (error) => error.getStatus?.() === 503);
});

test('provider network errors fail closed with 503', async (t) => {
  setValidEnvironment(t);
  stubFetch(t, async () => {
    throw new Error('simulated network failure');
  });

  const { guard, context } = makeContext({
    headers: { authorization: 'Bearer valid-looking-token' },
  });

  await assert.rejects(guard.canActivate(context), (error) => error.getStatus?.() === 503);
});

test('unexpected provider content types and malformed JSON fail closed with 503', async (t) => {
  setValidEnvironment(t);
  let response = new Response('<html>not json</html>', {
    status: 200,
    headers: { 'content-type': 'text/html' },
  });
  stubFetch(t, async () => response);

  const htmlContext = makeContext({
    headers: { authorization: 'Bearer valid-looking-token' },
  });
  await assert.rejects(
    htmlContext.guard.canActivate(htmlContext.context),
    (error) => error.getStatus?.() === 503,
  );

  response = new Response('{invalid-json', {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

  const jsonContext = makeContext({
    headers: { authorization: 'Bearer valid-looking-token' },
  });
  await assert.rejects(
    jsonContext.guard.canActivate(jsonContext.context),
    (error) => error.getStatus?.() === 503,
  );
});

test('a provider response without a valid UUID subject is rejected with 401', async (t) => {
  setValidEnvironment(t);
  stubFetch(t, async () => providerResponse(200, { id: 'not-a-uuid' }));

  const { guard, context } = makeContext({
    headers: { authorization: 'Bearer valid-looking-token' },
  });

  await assert.rejects(guard.canActivate(context), (error) => error.getStatus?.() === 401);
});

test('unverified email identities are rejected before platform access is granted', async (t) => {
  setValidEnvironment(t);
  stubFetch(t, async () => providerResponse(200, {
    id: VALID_USER_ID,
    email: 'student@example.test',
    email_confirmed_at: null,
  }));

  const { guard, context } = makeContext({
    headers: { authorization: 'Bearer unverified-access-token' },
  });

  await assert.rejects(
    guard.canActivate(context),
    (error) => error.getStatus?.() === 401,
  );
});

test('valid access tokens attach only the verified Supabase subject', async (t) => {
  setValidEnvironment(t);

  let requestedUrl;
  let requestedOptions;

  stubFetch(t, async (url, options) => {
    requestedUrl = String(url);
    requestedOptions = options;
    return providerResponse(200, { id: VALID_USER_ID, email: 'ignored@example.test', email_confirmed_at: '2025-01-01T00:00:00.000Z' });
  });

  const { guard, context, request } = makeContext({
    headers: { authorization: 'Bearer verified-access-token' },
  });

  assert.equal(await guard.canActivate(context), true);
  assert.deepEqual(request.auth, { subject: VALID_USER_ID });
  assert.equal(requestedUrl, SUPABASE_URL + '/auth/v1/user');
  assert.equal(requestedOptions.method, 'GET');
  assert.equal(requestedOptions.redirect, 'error');
  assert.equal(requestedOptions.headers.apikey, PUBLISHABLE_KEY);
  assert.equal(requestedOptions.headers.Authorization, 'Bearer verified-access-token');
  assert.equal(requestedOptions.headers.Accept, 'application/json');
  assert.ok(requestedOptions.signal instanceof AbortSignal);
});

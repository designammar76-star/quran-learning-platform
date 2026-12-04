import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiDirectory = path.join(root, 'apps', 'api');

async function reservePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Could not allocate a local TCP port for the API smoke test.');
  }
  const { port } = address;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

const port = await reservePort();
const child = spawn(process.execPath, ['dist/main.js'], {
  cwd: apiDirectory,
  env: {
    ...process.env,
    NODE_ENV: 'production',
    API_HOST: '127.0.0.1',
    API_PORT: String(port),
    API_PREFIX: '/api/v1',
    CORS_ORIGINS: 'http://localhost:8081,http://127.0.0.1:8081',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let output = '';
child.stdout.on('data', (chunk) => { output = `${output}${chunk}`.slice(-12000); });
child.stderr.on('data', (chunk) => { output = `${output}${chunk}`.slice(-12000); });

async function stopChild() {
  if (child.exitCode !== null || child.signalCode !== null) return;
  child.kill('SIGTERM');
  const exited = await Promise.race([
    new Promise((resolve) => child.once('exit', resolve).once('error', resolve)),
    delay(3000).then(() => false),
  ]);
  if (exited === false && child.exitCode === null && child.signalCode === null) {
    child.kill('SIGKILL');
    await new Promise((resolve) => child.once('exit', resolve));
  }
}

try {
  const url = `http://127.0.0.1:${port}/api/v1/health`;
  let response;
  let lastError;

  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`API process exited before becoming ready.\n${output}`);
    }
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(1500) });
      break;
    } catch (error) {
      lastError = error;
      await delay(250);
    }
  }

  if (!response) {
    throw new Error(`API did not become ready: ${lastError?.message ?? 'timeout'}\n${output}`);
  }

  assert.equal(response.status, 200, 'Health endpoint must return HTTP 200.');
  const payload = await response.json();
  assert.equal(payload.status, 'ok');
  assert.equal(payload.service, 'quran-learning-api');
  assert.ok(Number.isFinite(Date.parse(payload.timestamp)), 'Health timestamp must be valid ISO date data.');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');

  const allowedOriginResponse = await fetch(url, {
    headers: { Origin: 'http://localhost:8081' },
  });
  assert.equal(allowedOriginResponse.status, 200);
  assert.equal(
    allowedOriginResponse.headers.get('access-control-allow-origin'),
    'http://localhost:8081',
    'Configured browser origins must receive the expected CORS response header.',
  );

  const deniedOriginResponse = await fetch(url, {
    headers: { Origin: 'https://untrusted.invalid' },
  });
  assert.equal(
    deniedOriginResponse.headers.get('access-control-allow-origin'),
    null,
    'Untrusted origins must not receive an Access-Control-Allow-Origin header.',
  );

  console.log('API smoke test passed.');
  console.log('- API process starts in production mode');
  console.log('- /api/v1/health returns HTTP 200 with the expected payload');
  console.log('- Helmet security response header is present');
  console.log('- Configured browser origin receives CORS access');
  console.log('- Untrusted browser origin is not granted CORS access');
} finally {
  await stopChild();
}

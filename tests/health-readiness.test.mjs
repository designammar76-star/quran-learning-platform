import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('API liveness and readiness are separate health contracts', () => {
  const health = read('apps/api/src/modules/health/health.controller.ts');
  assert.match(health, /@Get\(\)/);
  assert.match(health, /@Get\('ready'\)/);
  assert.match(health, /database\.healthCheck\(\)/);
  const database = read('apps/api/src/database/database.service.ts');
  assert.match(database, /async healthCheck\(\): Promise<void>/);
  assert.match(database, /await this\.pool\.query\('SELECT 1'\)/);
  assert.match(health, /SUPABASE_URL/);
  assert.match(health, /SUPABASE_PUBLISHABLE_KEY/);
  assert.match(health, /status: 'ready'/);
});

test('production API binds to a non-loopback interface by default', () => {
  const main = read('apps/api/src/main.ts');
  assert.match(
    main,
    /process\.env\.API_HOST\?\.trim\(\)\s*\|\|\s*\(process\.env\.NODE_ENV === 'production' \? '0\.0\.0\.0' : '127\.0\.0\.1'\)/,
  );
  assert.match(main, /app\.listen\(port, host\)/);
});

test('explicit API_HOST configuration overrides the environment default', () => {
  const main = read('apps/api/src/main.ts');
  assert.match(main, /process\.env\.API_HOST\?\.trim\(\)\s*\|\|/);
});

test('production API cannot start without a configured PostgreSQL connection', () => {
  const database = read('apps/api/src/database/database.module.ts');
  assert.match(database, /NODE_ENV === 'production'/);
  assert.match(database, /createProductionPool\(/);
  assert.match(database, /createProductionPool\(\s*'DATABASE_URL'/);
  assert.match(database, /requiredInProduction && process\.env\.NODE_ENV === 'production'/);
});

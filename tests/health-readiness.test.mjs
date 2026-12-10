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
  assert.match(health, /database\.query\('SELECT 1'\)/);
  assert.match(health, /SUPABASE_URL/);
  assert.match(health, /SUPABASE_PUBLISHABLE_KEY/);
  assert.match(health, /status: 'ready'/);
});

test('production API cannot start without a configured PostgreSQL connection', () => {
  const database = read('apps/api/src/database/database.module.ts');
  assert.match(database, /NODE_ENV === 'production'/);
  assert.match(database, /DATABASE_URL is required when NODE_ENV=production/);
});

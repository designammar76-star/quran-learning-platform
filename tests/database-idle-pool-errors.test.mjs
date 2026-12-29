import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const source = read('apps/api/src/database/database.service.ts');

test('API and worker PostgreSQL pools both register idle-client error listeners', () => {
  assert.match(source, /this\\.observeIdlePoolErrors\\(this\\.pool,\\s*'API'\\)/);
  assert.match(source, /this\\.observeIdlePoolErrors\\(this\\.workerPool,\\s*'worker'\\)/);
  assert.match(source, /pool\\?\\.on\\('error',\\s*\\(\\)\\s*=>\\s*\\{/);
});

test('idle pool errors are logged without exposing raw driver details', () => {
  const observer = source.match(/private observeIdlePoolErrors\\([\\s\\S]*?\\n  }/);
  assert.ok(observer, 'The pool error observer must remain an explicit method.');
  assert.match(observer[0], /this\\.logger\\.error\\(/);
  assert.match(observer[0], /idle-client error/);
  assert.doesNotMatch(observer[0], /logger\\.error\\([^)]*error\\.message/);
  assert.doesNotMatch(observer[0], /logger\\.error\\([^)]*error\\.stack/);
});

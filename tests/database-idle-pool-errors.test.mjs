import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const source = read('apps/api/src/database/database.service.ts');

test('API and worker PostgreSQL pools both register idle-client error listeners', () => {
  assert.ok(source.includes("this.observeIdlePoolErrors(this.pool, 'API');"));
  assert.ok(source.includes("this.observeIdlePoolErrors(this.workerPool, 'worker');"));
  assert.ok(source.includes("pool?.on('error', () => {"));
});

test('idle pool errors are logged without exposing raw driver details', () => {
  const start = source.indexOf('private observeIdlePoolErrors(');
  const end = source.indexOf('\n  }', start);
  assert.ok(start >= 0 && end > start, 'The pool error observer must remain an explicit method.');
  const observer = source.slice(start, end);
  assert.ok(observer.includes('this.logger.error('));
  assert.ok(observer.includes('idle-client error'));
  assert.equal(observer.includes('error.message'), false);
  assert.equal(observer.includes('error.stack'), false);
});

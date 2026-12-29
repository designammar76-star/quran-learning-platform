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

test('checked-out transaction clients have an error listener until they are returned to the pool', () => {
  assert.ok(source.includes("client.on('error', listener);"));
  assert.ok(source.includes("return () => client.removeListener('error', listener);"));

  const connected = source.indexOf('client = await pool.connect();');
  const listenerAttached = source.indexOf('removeClientErrorListener = this.observeCheckedOutClientErrors(client, role);');
  const transactionStarted = source.indexOf("await client.query('BEGIN');");
  assert.ok(connected >= 0 && connected < listenerAttached && listenerAttached < transactionStarted);

  const listenerRemoved = source.indexOf('removeClientErrorListener?.();');
  const clientReleased = source.indexOf('client?.release();');
  assert.ok(listenerRemoved >= 0 && listenerRemoved < clientReleased);
});

test('pool and checked-out client errors are logged without exposing raw driver details', () => {
  const start = source.indexOf('private observeIdlePoolErrors(');
  const end = source.indexOf('\n  async query<', start);
  assert.ok(start >= 0 && end > start, 'Database pool observers must remain explicit methods.');
  const observers = source.slice(start, end);
  assert.ok(observers.includes('this.logger.error('));
  assert.ok(observers.includes('idle-client error'));
  assert.ok(observers.includes('connection error'));
  assert.equal(observers.includes('error.message'), false);
  assert.equal(observers.includes('error.stack'), false);
});

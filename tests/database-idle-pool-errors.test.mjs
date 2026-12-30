import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';

const root = process.cwd();
const apiRequire = createRequire(path.join(root, 'apps/api/package.json'));
const ts = apiRequire('typescript');
const source = fs.readFileSync(path.join(root, 'apps/api/src/database/database.service.ts'), 'utf8');
const logs = [];

class HttpException extends Error {}
class ServiceUnavailableException extends HttpException {
  constructor(response) {
    super(response.message);
    this.response = response;
  }
}
class TestLogger {
  error(message) { logs.push({ level: 'error', message }); }
  warn(message) { logs.push({ level: 'warn', message }); }
}

function loadDatabaseService() {
  const compiled = ts.transpileModule(source, {
    reportDiagnostics: true,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      experimentalDecorators: true,
      emitDecoratorMetadata: false,
      esModuleInterop: true,
    },
  });
  const errors = (compiled.diagnostics ?? []).filter((item) => item.category === ts.DiagnosticCategory.Error);
  assert.equal(errors.length, 0, 'DatabaseService must transpile without TypeScript errors.');

  const module = { exports: {} };
  const mockedRequire = (specifier) => {
    if (specifier === '@nestjs/common') {
      return {
        HttpException,
        Inject: () => () => undefined,
        Injectable: () => (target) => target,
        Logger: TestLogger,
        ServiceUnavailableException,
      };
    }
    if (specifier === './database.constants') {
      return { DATABASE_POOL: Symbol('DATABASE_POOL'), DATABASE_WORKER_POOL: Symbol('DATABASE_WORKER_POOL') };
    }
    if (specifier === 'pg') return {};
    return apiRequire(specifier);
  };

  new Function('require', 'module', 'exports', compiled.outputText)(mockedRequire, module, module.exports);
  return module.exports.DatabaseService;
}

class FakeClient extends EventEmitter {
  constructor({ failOn } = {}) {
    super();
    this.queries = [];
    this.released = false;
    this.listenersAtRelease = null;
    this.failOn = failOn;
  }

  async query(statement) {
    this.queries.push(statement);
    if (statement === this.failOn) {
      const error = new Error('postgres://private-user:database-secret@internal-db');
      this.emit('error', error);
      throw error;
    }
    return { rows: [] };
  }

  release() {
    this.listenersAtRelease = this.listenerCount('error');
    this.released = true;
  }
}

class FakePool extends EventEmitter {
  constructor(client) {
    super();
    this.client = client;
  }

  async connect() { return this.client; }
  async query() { return { rows: [{ '?column?': 1 }] }; }
  async end() {}
}

const SUBJECT = '123e4567-e89b-42d3-a456-426614174000';

test('API and worker idle-pool errors are observed without logging raw driver details', () => {
  logs.length = 0;
  const DatabaseService = loadDatabaseService();
  const apiPool = new FakePool(new FakeClient());
  const workerPool = new FakePool(new FakeClient());
  new DatabaseService(apiPool, workerPool);

  apiPool.emit('error', new Error('postgres://private-user:secret@db.internal/app'));
  workerPool.emit('error', new Error('password=worker-secret host=internal-db'));

  assert.deepEqual(logs.map(({ message }) => message), [
    'API PostgreSQL pool reported an idle-client error.',
    'worker PostgreSQL pool reported an idle-client error.',
  ]);
  assert.equal(logs.some(({ message }) => /secret|private-user|internal-db|password/i.test(message)), false);
});

test('checked-out API and worker clients handle errors and detach listeners before release', async () => {
  logs.length = 0;
  const DatabaseService = loadDatabaseService();

  for (const role of ['API', 'worker']) {
    const client = new FakeClient();
    const pool = new FakePool(client);
    const service = new DatabaseService(role === 'API' ? pool : null, role === 'worker' ? pool : null);
    const secretError = new Error('postgres://checked-out:secret@db.internal');

    const result = role === 'API'
      ? await service.transaction(async () => {
          assert.equal(client.listenerCount('error'), 1, 'listener must be attached before operation starts');
          client.emit('error', secretError);
          return 'api-ok';
        }, SUBJECT)
      : await service.workerTransaction(async () => {
          assert.equal(client.listenerCount('error'), 1, 'listener must be attached before operation starts');
          client.emit('error', secretError);
          return 'worker-ok';
        });

    assert.equal(result, `${role.toLowerCase()}-ok`);
    assert.equal(client.released, true);
    assert.equal(client.listenersAtRelease, 0, 'listener must be removed before client.release()');
    assert.equal(client.listenerCount('error'), 0);
  }

  assert.deepEqual(logs.map(({ message }) => message), [
    'API PostgreSQL client reported a connection error.',
    'worker PostgreSQL client reported a connection error.',
  ]);
  assert.equal(logs.some(({ message }) => /secret|db.internal/i.test(message)), false);
});

test('connection failure during commit rolls back and cleans up without exposing details', async () => {
  logs.length = 0;
  const DatabaseService = loadDatabaseService();
  const client = new FakeClient({ failOn: 'COMMIT' });
  const pool = new FakePool(client);
  const service = new DatabaseService(pool, null);

  await assert.rejects(
    service.transaction(async () => 'operation-result', SUBJECT),
    (error) => error instanceof ServiceUnavailableException && error.response.code === 'DATABASE_UNAVAILABLE',
  );

  assert.ok(client.queries.includes('ROLLBACK'));
  assert.equal(client.released, true);
  assert.equal(client.listenersAtRelease, 0);
  assert.equal(client.listenerCount('error'), 0);
  assert.deepEqual(logs, [
    { level: 'error', message: 'API PostgreSQL client reported a connection error.' },
    { level: 'warn', message: 'hifzroom_runtime database transaction failed.' },
  ]);
  assert.equal(logs.some(({ message }) => /secret|internal-db|private-user/i.test(message)), false);
});

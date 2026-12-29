import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const enabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('PostgreSQL Quran catalog and journey progress are seeded, account-scoped and sequential', { skip: !enabled }, async () => {
  const connectionString = process.env.DATABASE_URL;
  assert.ok(connectionString, 'DATABASE_URL is required.');
  assert.match(new URL(connectionString).pathname, /test/i, 'Refusing to run against a non-test database.');
  const apiRequire = createRequire(path.join(root, 'apps/api/package.json'));
  const ts = apiRequire('typescript');
  apiRequire('reflect-metadata');
  apiRequire.extensions['.ts'] = (module, filename) => {
    const fs = apiRequire('node:fs');
    const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true, emitDecoratorMetadata: true, esModuleInterop: true },
    });
    module._compile(compiled.outputText, filename);
  };
  const { Pool } = apiRequire('pg');
  const { DatabaseService } = apiRequire(path.join(root, 'apps/api/src/database/database.service.ts'));
  const { QuranService } = apiRequire(path.join(root, 'apps/api/src/modules/quran/quran.service.ts'));
  const { JourneyService } = apiRequire(path.join(root, 'apps/api/src/modules/journey/journey.service.ts'));
  const pool = new Pool({ connectionString, max: 5 });
  const database = new DatabaseService(pool);
  const quran = new QuranService(database);
  const journey = new JourneyService(database);
  const users = [];
  async function createUser(role, name) {
    const subject = randomUUID();
    const result = await pool.query(
      "INSERT INTO users (role, status, display_name, auth_provider, auth_subject) VALUES ($1::user_role, 'active', $2, 'supabase', $3) RETURNING id::text AS id",
      [role, name, subject],
    );
    users.push(result.rows[0].id);
    return { id: result.rows[0].id, subject };
  }
  try {
    const studentA = await createUser('student', 'Journey Student A');
    const studentB = await createUser('student', 'Journey Student B');
    const teacher = await createUser('teacher', 'Journey Teacher');
    const catalog = await quran.listSurahs(studentA.subject);
    assert.equal(catalog.surahs.length, 114);
    assert.equal(catalog.surahs[0].arabicName, 'الفاتحة');
    assert.equal(catalog.surahs[113].arabicName, 'الناس');
    const first = await journey.listMine(studentA.subject);
    assert.equal(first.stages.length, 114);
    assert.equal(first.stages[0].surahName, 'الفاتحة');
    assert.equal(first.stages[0].status, 'available');
    assert.equal(first.stages[1].surahName, 'الناس');
    assert.equal(first.stages[1].status, 'locked');
    await assert.rejects(journey.startStage(studentA.subject, 2), e => e.getStatus() === 409 && e.getResponse().code === 'PREVIOUS_JOURNEY_STAGE_NOT_COMPLETED');
    const started = await journey.startStage(studentA.subject, 1);
    assert.equal(started.status, 'in_progress');
    const isolated = await journey.listMine(studentB.subject);
    assert.equal(isolated.stages[0].status, 'available');
    assert.equal(isolated.stages[1].status, 'locked');
    await assert.rejects(journey.listMine(teacher.subject), e => e.getStatus() === 403 && e.getResponse().code === 'STUDENT_ACCOUNT_REQUIRED');
  } finally {
    if (users.length) await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [users]);
    await pool.end();
  }
});

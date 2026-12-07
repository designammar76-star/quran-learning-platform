import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const enabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('classroom access enforces ownership, membership, consent, and individual capacity in PostgreSQL', {
  skip: !enabled,
}, async () => {
  const connectionString = process.env.DATABASE_URL;
  assert.ok(connectionString, 'DATABASE_URL is required for this integration test.');
  const databaseName = new URL(connectionString).pathname.replace(/^\/+/, '');
  assert.match(databaseName, /test/i, 'Refusing to run against a database without "test" in its name.');

  const apiRequire = createRequire(path.join(root, 'apps/api/package.json'));
  const ts = apiRequire('typescript');
  apiRequire.extensions['.ts'] = (module, filename) => {
    const fs = apiRequire('node:fs');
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

  const { Pool } = apiRequire('pg');
  const { DatabaseService } = apiRequire(
    path.join(root, 'apps/api/src/database/database.service.ts'),
  );
  const { ClassroomsService } = apiRequire(
    path.join(root, 'apps/api/src/modules/classrooms/classrooms.service.ts'),
  );

  const pool = new Pool({ connectionString, max: 4 });
  const database = new DatabaseService(pool);
  const service = new ClassroomsService(database);
  const userIds = [];
  const classroomIds = [];

  async function createTeacher(label) {
    const subject = randomUUID();
    const inserted = await pool.query(
      [
        'INSERT INTO users (role, status, display_name, auth_provider, auth_subject)',
        "VALUES ('teacher', 'active', $1, 'supabase', $2)",
        'RETURNING id::text AS id',
      ].join(' '),
      [label, subject],
    );
    const id = inserted.rows[0].id;
    userIds.push(id);
    await pool.query(
      [
        'INSERT INTO teacher_profiles (user_id, verification_status, verified_at)',
        "VALUES ($1::uuid, 'approved', now())",
      ].join(' '),
      [id],
    );
    return { id, subject };
  }

  async function createStudent(label, consent = true) {
    const subject = randomUUID();
    const inserted = await pool.query(
      [
        'INSERT INTO users (role, status, display_name, auth_provider, auth_subject)',
        "VALUES ('student', 'active', $1, 'supabase', $2)",
        'RETURNING id::text AS id',
      ].join(' '),
      [label, subject],
    );
    const id = inserted.rows[0].id;
    userIds.push(id);
    await pool.query(
      'INSERT INTO student_profiles (user_id, age_band) VALUES ($1::uuid, $2)',
      [id, '10-13'],
    );
    if (consent) {
      await pool.query(
        [
          'INSERT INTO guardian_consents (student_id, policy_version, consent_method, consent_status, verified_at)',
          "VALUES ($1::uuid, 'integration-v1', 'test-fixture', 'verified', now())",
        ].join(' '),
        [id],
      );
    }
    return { id, subject };
  }

  async function expectHttpCode(promise, status, code) {
    await assert.rejects(promise, (error) =>
      error.getStatus() === status && error.getResponse().code === code,
    );
  }

  try {
    const teacher = await createTeacher('Classroom owner');
    const otherTeacher = await createTeacher('Unrelated teacher');
    const student = await createStudent('Student A');
    const secondStudent = await createStudent('Student B');
    const studentWithoutConsent = await createStudent('Student without consent', false);

    const group = await service.createClassroom(teacher.subject, {
      type: 'group',
      title: 'Group memorization',
      description: 'A group classroom',
    });
    classroomIds.push(group.id);

    const individual = await service.createClassroom(teacher.subject, {
      type: 'individual',
      title: 'Private memorization',
    });
    classroomIds.push(individual.id);

    const ownerList = await service.listMine(teacher.subject);
    assert.equal(ownerList.items.length, 2);
    assert.equal((await service.listMine(otherTeacher.subject)).items.length, 0);
    assert.equal((await service.listMine(student.subject)).items.length, 0);

    await expectHttpCode(service.getClassroom(otherTeacher.subject, group.id), 404, 'CLASSROOM_NOT_FOUND');
    await expectHttpCode(service.getClassroom(student.subject, group.id), 404, 'CLASSROOM_NOT_FOUND');
    await expectHttpCode(
      service.createClassroom(student.subject, { type: 'group', title: 'Invalid owner' }),
      403,
      'CLASSROOM_ROLE_NOT_ALLOWED',
    );
    await expectHttpCode(
      service.requestToJoin(studentWithoutConsent.subject, group.id),
      403,
      'GUARDIAN_CONSENT_REQUIRED',
    );

    const requested = await service.requestToJoin(student.subject, group.id);
    assert.equal(requested.membershipStatus, 'pending');
    assert.equal(requested.created, true);
    const duplicateRequest = await service.requestToJoin(student.subject, group.id);
    assert.equal(duplicateRequest.created, false);

    await expectHttpCode(service.getClassroom(student.subject, group.id), 404, 'CLASSROOM_NOT_FOUND');
    await expectHttpCode(
      service.listJoinRequests(otherTeacher.subject, group.id),
      404,
      'CLASSROOM_NOT_FOUND',
    );

    const requestQueue = await service.listJoinRequests(teacher.subject, group.id);
    assert.equal(requestQueue.requests.length, 1);
    assert.equal(requestQueue.requests[0].userId, student.id);
    assert.equal(typeof requestQueue.requests[0].displayName, 'string');
    assert.equal(typeof requestQueue.requests[0].requestedAt, 'string');
    assert.equal(Object.hasOwn(requestQueue.requests[0], 'ageBand'), false);
    await expectHttpCode(
      service.approveJoinRequest(otherTeacher.subject, group.id, student.id),
      404,
      'CLASSROOM_NOT_FOUND',
    );

    const approved = await service.approveJoinRequest(teacher.subject, group.id, student.id);
    assert.equal(approved.membershipStatus, 'active');
    assert.equal(approved.created, true);
    const studentClassroom = await service.getClassroom(student.subject, group.id);
    assert.equal(studentClassroom.canManage, false);
    assert.equal((await service.listMine(student.subject)).items.length, 1);

    await service.requestToJoin(secondStudent.subject, group.id);
    await service.approveJoinRequest(teacher.subject, group.id, secondStudent.id);
    assert.equal((await service.getClassroom(teacher.subject, group.id)).memberCount, 2);

    await service.requestToJoin(student.subject, individual.id);
    await expectHttpCode(
      service.requestToJoin(secondStudent.subject, individual.id),
      409,
      'INDIVIDUAL_CLASSROOM_UNAVAILABLE',
    );
    await service.approveJoinRequest(teacher.subject, individual.id, student.id);
    await expectHttpCode(
      service.requestToJoin(secondStudent.subject, individual.id),
      409,
      'INDIVIDUAL_CLASSROOM_UNAVAILABLE',
    );

    await service.removeMember(teacher.subject, individual.id, student.id);
    await expectHttpCode(
      service.getClassroom(student.subject, individual.id),
      404,
      'CLASSROOM_NOT_FOUND',
    );
    await service.requestToJoin(secondStudent.subject, individual.id);
    await service.approveJoinRequest(teacher.subject, individual.id, secondStudent.id);
    assert.equal(
      (await service.getClassroom(secondStudent.subject, individual.id)).canManage,
      false,
    );

    const foreignUser = await createStudent('Not a member');
    await expectHttpCode(
      service.approveJoinRequest(teacher.subject, group.id, foreignUser.id),
      404,
      'CLASSROOM_NOT_FOUND',
    );

    const cursorPage = await service.listMine(teacher.subject, { limit: 1 });
    assert.equal(cursorPage.items.length, 1);
    assert.ok(cursorPage.nextCursor);
    const secondPage = await service.listMine(teacher.subject, {
      limit: 1,
      cursor: cursorPage.nextCursor,
    });
    assert.equal(secondPage.items.length, 1);
    assert.notEqual(secondPage.items[0].id, cursorPage.items[0].id);

    await expectHttpCode(
      service.listMine(teacher.subject, { cursor: 'not-a-cursor' }),
      400,
      'INVALID_CLASSROOM_CURSOR',
    );
  } finally {
    if (classroomIds.length > 0) {
      await pool.query('DELETE FROM classrooms WHERE id = ANY($1::uuid[])', [classroomIds]);
    }
    if (userIds.length > 0) {
      await pool.query('DELETE FROM audit_logs WHERE actor_id = ANY($1::uuid[])', [userIds]);
      await pool.query(
        'DELETE FROM teacher_student_relationships WHERE student_id = ANY($1::uuid[]) OR teacher_id = ANY($1::uuid[])',
        [userIds],
      );
      await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
    }
    await pool.end();
  }
});

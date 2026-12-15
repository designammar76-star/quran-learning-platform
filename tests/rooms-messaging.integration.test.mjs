import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const enabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('PostgreSQL classroom and messaging lifecycle enforces membership, teacher verification and private-chat isolation', {
  skip: !enabled,
}, async () => {
  const connectionString = process.env.DATABASE_URL;
  assert.ok(connectionString, 'DATABASE_URL is required for this integration test.');
  const databaseName = new URL(connectionString).pathname.replace(/^\/+/, '');
  assert.match(databaseName, /test/i, 'Refusing to run against a database without "test" in its name.');

  const apiRequire = createRequire(path.join(root, 'apps/api/package.json'));
  const ts = apiRequire('typescript');
  apiRequire('reflect-metadata');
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
  const { DatabaseService } = apiRequire(path.join(root, 'apps/api/src/database/database.service.ts'));
  const { ClassroomsService } = apiRequire(path.join(root, 'apps/api/src/modules/classrooms/classrooms.service.ts'));
  const { MessagingService } = apiRequire(path.join(root, 'apps/api/src/modules/messaging/messaging.service.ts'));
  const pool = new Pool({ connectionString, max: 8 });
  const database = new DatabaseService(pool);
  const classrooms = new ClassroomsService(database);
  const messaging = new MessagingService(database);
  const userIds = [];
  const classroomIds = [];

  async function createUser(role, name) {
    const subject = randomUUID();
    const result = await pool.query([
      'INSERT INTO users (role, status, display_name, auth_provider, auth_subject)',
      "VALUES ($1::user_role, 'active', $2, 'supabase', $3)",
      'RETURNING id::text AS id',
    ].join(' '), [role, name, subject]);
    const user = { id: result.rows[0].id, subject, displayName: name };
    userIds.push(user.id);
    return user;
  }

  async function createTeacher(name, verified = true) {
    const teacher = await createUser('teacher', name);
    await pool.query(
      'INSERT INTO teacher_profiles (user_id, verification_status, verified_at) VALUES ($1::uuid, $2, $3::timestamptz)',
      [teacher.id, verified ? 'approved' : 'submitted', verified ? new Date() : null],
    );
    return teacher;
  }

  async function relate(teacher, student) {
    await pool.query(
      "INSERT INTO teacher_student_relationships (teacher_id, student_id, status) VALUES ($1::uuid, $2::uuid, 'active')",
      [teacher.id, student.id],
    );
  }

  try {
    const teacher = await createTeacher('Rooms Integration Teacher');
    const unverifiedTeacher = await createTeacher('Unverified Rooms Teacher', false);
    const studentA = await createUser('student', 'Rooms Integration Student A');
    const studentB = await createUser('student', 'Rooms Integration Student B');
    const outsider = await createUser('student', 'Rooms Integration Outsider');
    await relate(teacher, studentA);
    await relate(teacher, studentB);
    await relate(unverifiedTeacher, outsider);

    const teacherContacts = await messaging.listContacts(teacher.subject);
    assert.deepEqual(teacherContacts.contacts.map(contact => contact.id).sort(), [studentA.id, studentB.id].sort());
    const studentContacts = await messaging.listContacts(studentA.subject);
    assert.deepEqual(studentContacts.contacts.map(contact => contact.id), [teacher.id]);
    await assert.rejects(
      messaging.listContacts(unverifiedTeacher.subject),
      error => error.getStatus() === 403 && error.getResponse().code === 'TEACHER_VERIFICATION_REQUIRED',
    );

    const group = await classrooms.create(teacher.subject, { type: 'group', title: 'Integration Group Room' });
    classroomIds.push(group.id);
    const available = await classrooms.listAvailable(studentA.subject);
    assert.ok(available.classrooms.some(room => room.id === group.id));
    assert.ok(!(await classrooms.listAvailable(outsider.subject)).classrooms.some(room => room.id === group.id));

    const requested = await classrooms.requestJoin(studentA.subject, group.id);
    assert.equal(requested.status, 'pending');
    const pending = await classrooms.listPendingMembers(teacher.subject, group.id);
    assert.ok(pending.members.some(member => member.studentId === studentA.id));
    const teacherQueue = await classrooms.listMyPendingMembers(teacher.subject);
    assert.ok(teacherQueue.members.some(member => member.studentId === studentA.id && member.classroomId === group.id && member.classroomTitle === 'Integration Group Room'));
    await classrooms.approveMember(teacher.subject, group.id, studentA.id);
    assert.ok(!(await classrooms.listMyPendingMembers(teacher.subject)).members.some(member => member.studentId === studentA.id && member.classroomId === group.id));
    assert.ok((await classrooms.listMine(studentA.subject)).classrooms.some(room => room.id === group.id));

    const studentAConversations = await messaging.listConversations(studentA.subject);
    const groupConversation = studentAConversations.conversations.find(item => item.classroomId === group.id);
    assert.ok(groupConversation);
    const sent = await messaging.sendMessage(studentA.subject, groupConversation.id, 'رسالة اختبار من الطالب', randomUUID());
    assert.equal(sent.body, 'رسالة اختبار من الطالب');
    const teacherMessages = await messaging.listMessages(teacher.subject, groupConversation.id);
    assert.equal(teacherMessages.messages.at(-1).body, 'رسالة اختبار من الطالب');
    for (let index = 0; index < 12; index += 1) {
      await messaging.sendMessage(studentA.subject, groupConversation.id, 'صفحة تاريخ ' + index, randomUUID());
    }
    const latestPage = await messaging.listMessages(teacher.subject, groupConversation.id, 5);
    assert.equal(latestPage.messages.length, 5);
    assert.equal(latestPage.hasOlder, true);
    assert.ok(latestPage.previousCursor);
    const olderPage = await messaging.listMessages(teacher.subject, groupConversation.id, 5, undefined, latestPage.previousCursor);
    assert.equal(olderPage.messages.length, 5);
    assert.equal(olderPage.hasOlder, true);
    assert.ok(Date.parse(olderPage.messages.at(-1).createdAt) <= Date.parse(latestPage.messages[0].createdAt));
    assert.equal(new Set([...latestPage.messages,...olderPage.messages].map(message => message.id)).size, 10);
    await messaging.sendMessage(studentA.subject, groupConversation.id, 'رسالة أحدث من المؤشر', randomUUID());
    const newerPage = await messaging.listMessages(teacher.subject, groupConversation.id, 5, latestPage.nextCursor);
    assert.equal(newerPage.messages.length, 1);
    assert.equal(newerPage.messages[0].body, 'رسالة أحدث من المؤشر');
    const stressStartedAt = Date.now();
    await Promise.all(Array.from({ length: 40 }, (_, index) =>
      messaging.sendMessage(studentA.subject, groupConversation.id, 'حمل متزامن ' + index, randomUUID()),
    ));
    const stressDurationMs = Date.now() - stressStartedAt;
    assert.ok(stressDurationMs < 30000, '40 concurrent sends should complete within the integration smoke-test budget.');
    let historyPage = await messaging.listMessages(teacher.subject, groupConversation.id, 10);
    const fullHistory = [...historyPage.messages];
    while (historyPage.hasOlder && historyPage.previousCursor) {
      historyPage = await messaging.listMessages(teacher.subject, groupConversation.id, 10, undefined, historyPage.previousCursor);
      fullHistory.unshift(...historyPage.messages);
    }
    const concurrentHistory = fullHistory.filter(message => message.body.startsWith('حمل متزامن '));
    assert.equal(concurrentHistory.length, 40);
    assert.equal(new Set(concurrentHistory.map(message => message.id)).size, 40);
    await assert.rejects(
      messaging.listMessages(studentB.subject, groupConversation.id),
      error => error.getStatus() === 404 && error.getResponse().code === 'CONVERSATION_NOT_FOUND',
    );

    await classrooms.requestJoin(studentB.subject, group.id);
    await classrooms.approveMember(teacher.subject, group.id, studentB.id);
    assert.ok((await messaging.listConversations(studentB.subject)).conversations.some(item => item.classroomId === group.id));

    const privateConversation = await messaging.openPrivate(studentA.subject, teacher.id);
    await messaging.sendMessage(studentA.subject, privateConversation.id, 'رسالة خاصة بين الطالب ومعلمه', randomUUID());
    assert.equal((await messaging.listMessages(teacher.subject, privateConversation.id)).messages.at(-1).body, 'رسالة خاصة بين الطالب ومعلمه');
    await assert.rejects(
      messaging.listMessages(studentB.subject, privateConversation.id),
      error => error.getStatus() === 404 && error.getResponse().code === 'CONVERSATION_NOT_FOUND',
    );
    await assert.rejects(
      messaging.openPrivate(studentA.subject, unverifiedTeacher.id),
      error => error.getStatus() === 403 && error.getResponse().code === 'TEACHER_STUDENT_RELATIONSHIP_REQUIRED',
    );

    const individual = await classrooms.create(teacher.subject, { type: 'individual', title: 'Integration Individual Room', studentId: studentA.id });
    classroomIds.push(individual.id);
    await classrooms.requestJoin(studentB.subject, individual.id);
    await assert.rejects(
      classrooms.approveMember(teacher.subject, individual.id, studentB.id),
      error => error.getStatus() === 409 && error.getResponse().code === 'INDIVIDUAL_CLASSROOM_FULL',
    );

    await pool.query("UPDATE teacher_profiles SET verification_status = 'suspended', verified_at = NULL WHERE user_id = $1::uuid", [teacher.id]);
    await assert.rejects(
      messaging.listMessages(studentA.subject, privateConversation.id),
      error => error.getStatus() === 404 && error.getResponse().code === 'CONVERSATION_NOT_FOUND',
    );
    await assert.rejects(
      messaging.listMessages(studentA.subject, groupConversation.id),
      error => error.getStatus() === 404 && error.getResponse().code === 'CONVERSATION_NOT_FOUND',
    );
    await assert.rejects(
      messaging.sendMessage(studentA.subject, groupConversation.id, 'رسالة بعد سحب اعتماد المعلم', randomUUID()),
      error => error.getStatus() === 403 && error.getResponse().code === 'CLASSROOM_MEMBERSHIP_REQUIRED',
    );
    await assert.rejects(
      classrooms.requestJoin(outsider.subject, group.id),
      error => error.getStatus() === 403 && error.getResponse().code === 'TEACHER_STUDENT_RELATIONSHIP_REQUIRED',
    );
  } finally {
    try {
      if (classroomIds.length) await pool.query('DELETE FROM classrooms WHERE id = ANY($1::uuid[])', [classroomIds]);
      if (userIds.length) {
        await pool.query('DELETE FROM conversations WHERE student_id = ANY($1::uuid[]) OR teacher_id = ANY($1::uuid[])', [userIds]);
        await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
      }
    } finally {
      await pool.end();
    }
  }
});

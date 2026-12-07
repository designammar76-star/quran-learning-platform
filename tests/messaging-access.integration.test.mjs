import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const enabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('messaging enforces classroom membership and active teacher-student relationships in PostgreSQL', {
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
  const { MessagingService } = apiRequire(
    path.join(root, 'apps/api/src/modules/messaging/messaging.service.ts'),
  );

  const pool = new Pool({ connectionString, max: 4 });
  const database = new DatabaseService(pool);
  const classrooms = new ClassroomsService(database);
  const messaging = new MessagingService(database);
  const userIds = [];
  const classroomIds = [];
  const mediaIds = [];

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
          "VALUES ($1::uuid, 'messaging-test-v1', 'test-fixture', 'verified', now())",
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
    const teacher = await createTeacher('Messaging teacher');
    const unrelatedTeacher = await createTeacher('Unrelated messaging teacher');
    const student = await createStudent('Messaging student A');
    const pendingStudent = await createStudent('Messaging student B');
    const studentWithoutConsent = await createStudent('Messaging student without consent', false);

    const classroom = await classrooms.createClassroom(teacher.subject, {
      type: 'group',
      title: 'Messaging integration classroom',
    });
    classroomIds.push(classroom.id);

    await classrooms.requestToJoin(student.subject, classroom.id);
    await classrooms.approveJoinRequest(teacher.subject, classroom.id, student.id);
    await classrooms.requestToJoin(pendingStudent.subject, classroom.id);

    const teacherGroup = await messaging.openClassroomConversation(teacher.subject, classroom.id);
    assert.equal(teacherGroup.type, 'classroom_group');
    assert.equal(teacherGroup.created, true);

    const studentGroup = await messaging.openClassroomConversation(student.subject, classroom.id);
    assert.equal(studentGroup.conversationId, teacherGroup.conversationId);
    assert.equal(studentGroup.created, false);

    await expectHttpCode(
      messaging.openClassroomConversation(pendingStudent.subject, classroom.id),
      404,
      'CONVERSATION_NOT_FOUND',
    );
    await expectHttpCode(
      messaging.openClassroomConversation(unrelatedTeacher.subject, classroom.id),
      404,
      'CONVERSATION_NOT_FOUND',
    );
    await expectHttpCode(
      messaging.openClassroomConversation(studentWithoutConsent.subject, classroom.id),
      403,
      'GUARDIAN_CONSENT_REQUIRED',
    );

    const studentMessage = await messaging.sendMessage(
      student.subject,
      teacherGroup.conversationId,
      { body: 'أتممت مراجعة الجزء المطلوب.' },
    );
    const teacherReply = await messaging.sendMessage(
      teacher.subject,
      teacherGroup.conversationId,
      { body: 'أحسنت، بارك الله فيك.' },
    );
    assert.equal(studentMessage.senderId, student.id);
    assert.equal(teacherReply.senderId, teacher.id);

    const groupHistory = await messaging.listMessages(
      student.subject,
      teacherGroup.conversationId,
      { limit: 10 },
    );
    assert.equal(groupHistory.items.length, 2);
    assert.equal(groupHistory.items[0].body, 'أحسنت، بارك الله فيك.');
    assert.equal(groupHistory.items[0].senderId, teacher.id);

    await expectHttpCode(
      messaging.listMessages(unrelatedTeacher.subject, teacherGroup.conversationId),
      404,
      'CONVERSATION_NOT_FOUND',
    );
    await expectHttpCode(
      messaging.sendMessage(pendingStudent.subject, teacherGroup.conversationId, {
        body: 'محاولة وصول غير مصرح بها',
      }),
      404,
      'CONVERSATION_NOT_FOUND',
    );

    const teacherPrivate = await messaging.openPrivateConversation(teacher.subject, student.id);
    assert.equal(teacherPrivate.type, 'teacher_student_private');
    assert.equal(teacherPrivate.created, true);

    const studentPrivate = await messaging.openPrivateConversation(student.subject, teacher.id);
    assert.equal(studentPrivate.conversationId, teacherPrivate.conversationId);
    assert.equal(studentPrivate.created, false);

    const privateReply = await messaging.sendMessage(
      teacher.subject,
      teacherPrivate.conversationId,
      { body: 'هذه رسالة تعليمية خاصة ضمن العلاقة المعتمدة.' },
    );
    assert.equal(privateReply.senderId, teacher.id);

    const studentPrivateHistory = await messaging.listMessages(
      student.subject,
      teacherPrivate.conversationId,
    );
    assert.equal(studentPrivateHistory.items.length, 1);
    assert.equal(
      studentPrivateHistory.items[0].body,
      'هذه رسالة تعليمية خاصة ضمن العلاقة المعتمدة.',
    );

    await expectHttpCode(
      messaging.openPrivateConversation(student.subject, pendingStudent.id),
      404,
      'CONVERSATION_NOT_FOUND',
    );
    await expectHttpCode(
      messaging.openPrivateConversation(teacher.subject, pendingStudent.id),
      404,
      'CONVERSATION_NOT_FOUND',
    );

    const teacherInbox = await messaging.listConversations(teacher.subject);
    assert.equal(teacherInbox.items.length, 2);
    assert.ok(teacherInbox.items.some((item) => item.conversationId === teacherGroup.conversationId));
    assert.ok(teacherInbox.items.some((item) => item.conversationId === teacherPrivate.conversationId));

    const media = await pool.query(
      [
        'INSERT INTO media_assets (owner_user_id, object_key, mime_type, byte_size, duration_seconds, scan_status, retention_class)',
        "VALUES ($1::uuid, $2, 'audio/webm', 1024, 2, 'pending', 'test-only')",
        'RETURNING id::text AS id',
      ].join(' '),
      [student.id, 'messaging-test/' + randomUUID()],
    );
    mediaIds.push(media.rows[0].id);
    await pool.query(
      'INSERT INTO messages (conversation_id, sender_id, media_asset_id) VALUES ($1::uuid, $2::uuid, $3::uuid)',
      [teacherGroup.conversationId, student.id, media.rows[0].id],
    );
    const audioHistory = await messaging.listMessages(
      teacher.subject,
      teacherGroup.conversationId,
      { limit: 10 },
    );
    const audioItem = audioHistory.items.find((item) => item.contentType === 'audio_unavailable');
    assert.ok(audioItem);
    assert.equal(audioItem.body, null);
    assert.equal(Object.hasOwn(audioItem, 'mediaAssetId'), false);

    await expectHttpCode(
      messaging.sendMessage(teacher.subject, teacherGroup.conversationId, { body: '   ' }),
      400,
      'INVALID_MESSAGE_BODY',
    );
    await expectHttpCode(
      messaging.sendMessage(teacher.subject, teacherGroup.conversationId, { body: 'x'.repeat(4001) }),
      400,
      'INVALID_MESSAGE_BODY',
    );

    const pageOne = await messaging.listMessages(
      student.subject,
      teacherGroup.conversationId,
      { limit: 1 },
    );
    assert.equal(pageOne.items.length, 1);
    assert.ok(pageOne.nextCursor);
    const pageTwo = await messaging.listMessages(
      student.subject,
      teacherGroup.conversationId,
      { limit: 1, cursor: pageOne.nextCursor },
    );
    assert.equal(pageTwo.items.length, 1);
    assert.notEqual(pageOne.items[0].id, pageTwo.items[0].id);
    await expectHttpCode(
      messaging.listMessages(student.subject, teacherGroup.conversationId, { cursor: 'invalid' }),
      400,
      'INVALID_MESSAGE_CURSOR',
    );

    await pool.query(
      [
        'UPDATE teacher_student_relationships',
        "SET status = 'ended', ended_at = now()",
        'WHERE student_id = $1::uuid AND teacher_id = $2::uuid',
      ].join(' '),
      [student.id, teacher.id],
    );
    await expectHttpCode(
      messaging.listMessages(student.subject, teacherPrivate.conversationId),
      404,
      'CONVERSATION_NOT_FOUND',
    );
    await expectHttpCode(
      messaging.sendMessage(teacher.subject, teacherPrivate.conversationId, {
        body: 'العلاقة التعليمية انتهت',
      }),
      404,
      'CONVERSATION_NOT_FOUND',
    );
    assert.equal(
      (await messaging.listConversations(teacher.subject)).items.some(
        (item) => item.conversationId === teacherPrivate.conversationId,
      ),
      false,
    );

    await expectHttpCode(
      messaging.openPrivateConversation(student.subject, student.id),
      404,
      'CONVERSATION_NOT_FOUND',
    );

    await classrooms.removeMember(teacher.subject, classroom.id, student.id);
    await expectHttpCode(
      messaging.listMessages(student.subject, teacherGroup.conversationId),
      404,
      'CONVERSATION_NOT_FOUND',
    );
    await expectHttpCode(
      messaging.sendMessage(student.subject, teacherGroup.conversationId, {
        body: 'محاولة بعد إزالة العضوية',
      }),
      404,
      'CONVERSATION_NOT_FOUND',
    );
    assert.equal(
      (await messaging.listConversations(student.subject)).items.some(
        (item) => item.conversationId === teacherGroup.conversationId,
      ),
      false,
    );
  } finally {
    if (classroomIds.length > 0) {
      await pool.query(
        'DELETE FROM conversations WHERE classroom_id = ANY($1::uuid[])',
        [classroomIds],
      );
    }
    if (userIds.length > 0) {
      await pool.query(
        'DELETE FROM conversations WHERE student_id = ANY($1::uuid[]) OR teacher_id = ANY($1::uuid[])',
        [userIds],
      );
      await pool.query('DELETE FROM audit_logs WHERE actor_id = ANY($1::uuid[])', [userIds]);
      await pool.query(
        'DELETE FROM teacher_student_relationships WHERE student_id = ANY($1::uuid[]) OR teacher_id = ANY($1::uuid[])',
        [userIds],
      );
    }
    if (classroomIds.length > 0) {
      await pool.query('DELETE FROM classrooms WHERE id = ANY($1::uuid[])', [classroomIds]);
    }
    if (mediaIds.length > 0) {
      await pool.query('DELETE FROM media_assets WHERE id = ANY($1::uuid[])', [mediaIds]);
    }
    if (userIds.length > 0) {
      await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
    }
    await pool.end();
  }
});

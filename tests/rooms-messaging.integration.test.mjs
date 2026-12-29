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
    assert.equal(sent.senderName, studentA.displayName, 'INSERT RETURNING must preserve the sender display name');
    const stableKey = randomUUID();
    const firstDelivery = await messaging.sendMessage(studentA.subject, groupConversation.id, 'رسالة بمفتاح ثابت', stableKey);
    const replayDelivery = await messaging.sendMessage(studentA.subject, groupConversation.id, 'رسالة بمفتاح ثابت', stableKey);
    assert.equal(firstDelivery.replayed, false);
    assert.equal(replayDelivery.replayed, true);
    assert.equal(replayDelivery.id, firstDelivery.id);
    await assert.rejects(
      messaging.sendMessage(studentA.subject, groupConversation.id, 'محتوى مختلف للمفتاح نفسه', stableKey),
      error => error.getStatus() === 400 && error.getResponse().code === 'MESSAGE_IDEMPOTENCY_KEY_REUSED',
    );
    const concurrentKey = randomUUID();
    const duplicateDeliveries = await Promise.all(Array.from({ length: 12 }, () =>
      messaging.sendMessage(studentA.subject, groupConversation.id, 'تسليم متزامن بمفتاح واحد', concurrentKey),
    ));
    assert.equal(new Set(duplicateDeliveries.map(message => message.id)).size, 1);
    assert.equal(duplicateDeliveries.filter(message => message.replayed === false).length, 1);
    assert.equal(duplicateDeliveries.filter(message => message.replayed === true).length, 11);
    const duplicateCount = await pool.query(
      'SELECT COUNT(*)::int AS count FROM messages WHERE conversation_id=$1::uuid AND sender_id=$2::uuid AND idempotency_key=$3::uuid',
      [groupConversation.id, studentA.id, concurrentKey],
    );
    assert.equal(duplicateCount.rows[0].count, 1);
    const teacherMessages = await messaging.listMessages(teacher.subject, groupConversation.id);
    assert.ok(teacherMessages.messages.some(message => message.id === sent.id && message.body === 'رسالة اختبار من الطالب'));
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
    // Equal timestamps are ordered by UUID; the next record differs by one microsecond.
    // This catches any cursor path that serializes the database timestamp through JS Date.
    const tieTimestamp = new Date(Date.now() + 300000).toISOString().replace(/\.\d{3}Z$/, '.123456Z');
    const successorTimestamp = tieTimestamp.replace('.123456Z', '.123457Z');
    const tiedMessageIds = [
      '00000000-0000-4000-8000-000000000101',
      '00000000-0000-4000-8000-000000000102',
      '00000000-0000-4000-8000-000000000103',
      '00000000-0000-4000-8000-000000000104',
    ];
    for (const [index, id] of tiedMessageIds.entries()) {
      await pool.query(
        'INSERT INTO messages (id,conversation_id,sender_id,body,created_at) VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5::timestamptz)',
        [id,groupConversation.id,studentA.id,'cursor-tie-'+index,tieTimestamp],
      );
    }
    const successorId = '00000000-0000-4000-8000-000000000105';
    await pool.query(
      'INSERT INTO messages (id,conversation_id,sender_id,body,created_at) VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5::timestamptz)',
      [successorId,groupConversation.id,studentA.id,'cursor-one-microsecond-successor',successorTimestamp],
    );
    const successorCursor = Buffer.from(JSON.stringify({ createdAt: successorTimestamp, id: successorId }), 'utf8').toString('base64url');
    const tiedLatest = await messaging.listMessages(teacher.subject, groupConversation.id, 2, undefined, successorCursor);
    assert.deepEqual(tiedLatest.messages.map(message => message.id), tiedMessageIds.slice(2));
    assert.ok(tiedLatest.previousCursor);
    const preciseCursor = JSON.parse(Buffer.from(tiedLatest.previousCursor, 'base64url').toString('utf8'));
    assert.ok(preciseCursor.createdAt.includes('.123456'), 'cursor must preserve the database microsecond value');
    const tiedOlder = await messaging.listMessages(teacher.subject, groupConversation.id, 2, undefined, tiedLatest.previousCursor);
    assert.deepEqual(tiedOlder.messages.map(message => message.id), tiedMessageIds.slice(0, 2));
    const lastTieCursor = Buffer.from(JSON.stringify({ createdAt: tieTimestamp, id: tiedMessageIds[3] }), 'utf8').toString('base64url');
    const tiedNewer = await messaging.listMessages(teacher.subject, groupConversation.id, 10, lastTieCursor);
    assert.deepEqual(tiedNewer.messages.map(message => message.id), [successorId]);
    assert.equal(new Set([...tiedLatest.messages,...tiedOlder.messages,...tiedNewer.messages].map(message => message.id)).size, 5);
    const loadStages = [1, 5, 10, 20, 40];
    const allLoadMessageIds = [];
    let peakPoolTotal = 0;
    let peakPoolWaiting = 0;
    const poolSampler = setInterval(() => {
      peakPoolTotal = Math.max(peakPoolTotal, pool.totalCount);
      peakPoolWaiting = Math.max(peakPoolWaiting, pool.waitingCount);
    }, 10);
    poolSampler.unref?.();
    const percentile = (values, ratio) => {
      if (!values.length) return 0;
      const ordered = [...values].sort((left,right) => left-right);
      return Number(ordered[Math.min(ordered.length-1, Math.ceil(ordered.length*ratio)-1)].toFixed(2));
    };
    try {
      for (const concurrency of loadStages) {
        const latencies = [];
        const stageStartedAt = performance.now();
        const settled = await Promise.allSettled(Array.from({ length: concurrency }, async (_, index) => {
          const requestStartedAt = performance.now();
          const message = await messaging.sendMessage(
            studentA.subject,
            groupConversation.id,
            'حمل متدرج '+concurrency+' '+index,
            randomUUID(),
          );
          latencies.push(performance.now()-requestStartedAt);
          return message;
        }));
        const durationMs = performance.now()-stageStartedAt;
        const failures = settled.filter(result => result.status === 'rejected');
        const delivered = settled.filter(result => result.status === 'fulfilled').map(result => result.value);
        allLoadMessageIds.push(...delivered.map(message => message.id));
        peakPoolTotal = Math.max(peakPoolTotal,pool.totalCount);
        peakPoolWaiting = Math.max(peakPoolWaiting,pool.waitingCount);
        const databaseStats = await pool.query([
          'SELECT',
          '(SELECT COUNT(*)::int FROM pg_stat_activity WHERE datname=current_database() AND usename=current_user) AS database_sessions,',
          '(SELECT xact_commit::text FROM pg_stat_database WHERE datname=current_database()) AS committed_transactions,',
          '(SELECT tup_inserted::text FROM pg_stat_database WHERE datname=current_database()) AS inserted_rows,',
          '(SELECT blks_hit::text FROM pg_stat_database WHERE datname=current_database()) AS shared_buffer_hits,',
          '(SELECT blks_read::text FROM pg_stat_database WHERE datname=current_database()) AS shared_buffer_reads,',
          'pg_database_size(current_database())::text AS database_bytes,',
          "pg_total_relation_size('public.messages'::regclass)::text AS messages_table_bytes",
        ].join(' '));
        const metrics = {
          concurrency,
          delivered: delivered.length,
          errors: failures.length,
          durationMs: Number(durationMs.toFixed(2)),
          throughputMessagesPerSecond: Number((delivered.length/(durationMs/1000)).toFixed(2)),
          latencyP50Ms: percentile(latencies,0.50),
          latencyP95Ms: percentile(latencies,0.95),
          latencyP99Ms: percentile(latencies,0.99),
          poolTotal: pool.totalCount,
          poolWaiting: pool.waitingCount,
          peakPoolTotal,
          peakPoolWaiting,
          database: databaseStats.rows[0],
        };
        console.log('MESSAGING_LOAD_STAGE '+JSON.stringify(metrics));
        assert.equal(failures.length, 0, 'all requests in concurrency stage '+concurrency+' must succeed');
        assert.equal(delivered.length, concurrency);
        assert.ok(durationMs < 30000, 'concurrency stage '+concurrency+' exceeded the 30 second test budget');
        assert.ok(metrics.latencyP95Ms < 10000, 'p95 latency exceeded the 10 second integration budget');
        assert.ok(pool.totalCount <= 8, 'PostgreSQL pool must respect its configured maximum');
      }
    } finally {
      clearInterval(poolSampler);
    }
    assert.equal(new Set(allLoadMessageIds).size, 76);
    let historyPage = await messaging.listMessages(teacher.subject, groupConversation.id, 10);
    const fullHistory = [...historyPage.messages];
    while (historyPage.hasOlder && historyPage.previousCursor) {
      historyPage = await messaging.listMessages(teacher.subject, groupConversation.id, 10, undefined, historyPage.previousCursor);
      fullHistory.unshift(...historyPage.messages);
    }
    const concurrentHistory = fullHistory.filter(message => message.body.startsWith('حمل متدرج '));
    assert.equal(concurrentHistory.length, 76);
    assert.equal(new Set(concurrentHistory.map(message => message.id)).size, 76);
    await assert.rejects(
      messaging.listMessages(studentB.subject, groupConversation.id),
      error => error.getStatus() === 404 && error.getResponse().code === 'CONVERSATION_NOT_FOUND',
    );

    await classrooms.requestJoin(studentB.subject, group.id);
    await classrooms.approveMember(teacher.subject, group.id, studentB.id);
    assert.ok((await messaging.listConversations(studentB.subject)).conversations.some(item => item.classroomId === group.id));

    const privateConversationAccess = await database.transaction(async tx => {
      const conversation = await tx.query(
        "INSERT INTO conversations (type,student_id,teacher_id) VALUES ('teacher_student_private',$1::uuid,$2::uuid) RETURNING id::text AS id",
        [studentA.id, teacher.id],
      );
      const checks = await tx.query(
        "SELECT private.current_actor_id()::text AS actor_id, private.has_active_teacher_student_relationship($1::uuid,$2::uuid) AS relationship_ok, private.can_manage_conversation_member($3::uuid,$1::uuid) AS student_member_ok, private.can_manage_conversation_member($3::uuid,$2::uuid) AS teacher_member_ok",
        [studentA.id, teacher.id, conversation[0].id],
      );
      return { conversationId: conversation[0].id, ...checks[0] };
    }, studentA.subject);
    assert.deepEqual(
      {
        actor_id: privateConversationAccess.actor_id,
        relationship_ok: privateConversationAccess.relationship_ok,
        student_member_ok: privateConversationAccess.student_member_ok,
        teacher_member_ok: privateConversationAccess.teacher_member_ok,
      },
      {
        actor_id: studentA.id,
        relationship_ok: true,
        student_member_ok: true,
        teacher_member_ok: true,
      },
      'Private conversation membership policies must permit the active verified student-teacher pair.',
    );
    const privateConversation = await messaging.openPrivate(studentA.subject, teacher.id);
    const reopenedPrivateConversation = await messaging.openPrivate(studentA.subject, teacher.id);
    assert.equal(reopenedPrivateConversation.id, privateConversation.id);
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

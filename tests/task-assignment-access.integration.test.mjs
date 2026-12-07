import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const enabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('task assignments and memorization-attempt reads enforce current classroom object access', {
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
  const { TasksService } = apiRequire(
    path.join(root, 'apps/api/src/modules/tasks/tasks.service.ts'),
  );
  const { AssessmentsService } = apiRequire(
    path.join(root, 'apps/api/src/modules/assessments/assessments.service.ts'),
  );

  const pool = new Pool({ connectionString, max: 5 });
  const database = new DatabaseService(pool);
  const classrooms = new ClassroomsService(database);
  const tasks = new TasksService(database);
  const assessments = new AssessmentsService(database);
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
          "VALUES ($1::uuid, 'task-test-v1', 'test-fixture', 'verified', now())",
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
    const teacher = await createTeacher('Task teacher');
    const unrelatedTeacher = await createTeacher('Unrelated task teacher');
    const student = await createStudent('Assigned student');
    const classmate = await createStudent('Unassigned classmate');
    const studentWithoutConsent = await createStudent('Student without consent', false);

    const classroom = await classrooms.createClassroom(teacher.subject, {
      type: 'group',
      title: 'Task access integration classroom',
    });
    classroomIds.push(classroom.id);

    await classrooms.requestToJoin(student.subject, classroom.id);
    await classrooms.approveJoinRequest(teacher.subject, classroom.id, student.id);
    await classrooms.requestToJoin(classmate.subject, classroom.id);
    await classrooms.approveJoinRequest(teacher.subject, classroom.id, classmate.id);

    const task = await tasks.createTask(teacher.subject, classroom.id, {
      title: 'قراءة ومراجعة',
      instructions: 'اقرأ المطلوب ثم اكتب ملخصاً قصيراً.',
      taskType: 'reading',
      studentIds: [student.id],
    });
    assert.equal(task.assignmentCount, 1);
    assert.equal((await tasks.listMine(student.subject)).items.length, 1);
    assert.equal((await tasks.listMine(classmate.subject)).items.length, 0);

    await expectHttpCode(
      tasks.getTask(classmate.subject, task.id),
      404,
      'TASK_NOT_FOUND',
    );
    await expectHttpCode(
      tasks.createTask(teacher.subject, classroom.id, {
        title: 'غير مسند',
        instructions: 'لا يجوز إسناد هذا التكليف إلى طالب غير مؤهل.',
        taskType: 'review',
        studentIds: [studentWithoutConsent.id],
      }),
      400,
      'TASK_TARGET_STUDENTS_INVALID',
    );

    const firstSubmission = await tasks.submitTask(student.subject, task.id, {
      submissionText: 'أنهيت القراءة وراجعت الفكرة الأساسية.',
    });
    assert.equal(firstSubmission.attemptNumber, 1);
    assert.equal(firstSubmission.status, 'submitted');

    await expectHttpCode(
      tasks.listSubmissions(unrelatedTeacher.subject, task.id),
      404,
      'TASK_NOT_FOUND',
    );
    await expectHttpCode(
      tasks.reviewSubmission(unrelatedTeacher.subject, task.id, firstSubmission.id, {
        status: 'passed',
      }),
      404,
      'TASK_NOT_FOUND',
    );

    const teacherInbox = await tasks.listSubmissions(teacher.subject, task.id);
    assert.equal(teacherInbox.items.length, 1);
    assert.equal(teacherInbox.items[0].submissionText, 'أنهيت القراءة وراجعت الفكرة الأساسية.');

    await tasks.reviewSubmission(teacher.subject, task.id, firstSubmission.id, {
      status: 'needs_revision',
      feedback: 'أضف شرحاً أوضح للفكرة الرئيسية.',
    });
    const studentTaskDetails = await tasks.getTask(student.subject, task.id);
    assert.equal(studentTaskDetails.assignment.status, 'needs_revision');
    assert.equal(studentTaskDetails.latestSubmission.status, 'needs_revision');
    assert.equal(studentTaskDetails.latestSubmission.feedback, 'أضف شرحاً أوضح للفكرة الرئيسية.');
    assert.equal(studentTaskDetails.latestSubmission.submissionText, 'أنهيت القراءة وراجعت الفكرة الأساسية.');
    const secondSubmission = await tasks.submitTask(student.subject, task.id, {
      submissionText: 'هذه مراجعة ثانية تتضمن شرح الفكرة الرئيسية.',
    });
    assert.equal(secondSubmission.attemptNumber, 2);

    const history = await tasks.listSubmissions(teacher.subject, task.id);
    assert.equal(history.items.length, 2);
    assert.ok(history.items.some((item) => item.status === 'needs_revision'));
    assert.ok(history.items.some((item) => item.status === 'submitted'));

    await tasks.reviewSubmission(teacher.subject, task.id, secondSubmission.id, {
      status: 'passed',
    });
    await expectHttpCode(
      tasks.submitTask(student.subject, task.id, {
        submissionText: 'محاولة بعد اجتياز التكليف.',
      }),
      409,
      'TASK_ASSIGNMENT_NOT_SUBMITTABLE',
    );

    let stages = await pool.query('SELECT id::text AS id FROM journey_stages ORDER BY stage_number LIMIT 1');
    if (stages.rows.length === 0) {
      await pool.query(
        [
          'INSERT INTO quran_surahs (number, arabic_name, verse_count, source_version)',
          "VALUES (1, 'الفاتحة', 7, 'integration-test')",
          'ON CONFLICT (number) DO NOTHING',
        ].join(' '),
      );
      await pool.query(
        'INSERT INTO journey_stages (stage_number, surah_number) VALUES (1, 1) ON CONFLICT (stage_number) DO NOTHING',
      );
      stages = await pool.query('SELECT id::text AS id FROM journey_stages ORDER BY stage_number LIMIT 1');
    }
    assert.ok(stages.rows[0]?.id, 'A journey stage is required for the assessment access fixture.');

    const progressRows = await pool.query(
      [
        'INSERT INTO student_journey_progress (student_id, stage_id, status)',
        "VALUES ($1::uuid, $2::uuid, 'in_progress')",
        'RETURNING id::text AS id',
      ].join(' '),
      [student.id, stages.rows[0].id],
    );
    const progressId = progressRows.rows[0].id;
    await pool.query(
      [
        'INSERT INTO memorization_attempts (progress_id, student_id, status)',
        "VALUES ($1::uuid, $2::uuid, 'submitted')",
      ].join(' '),
      [progressId, student.id],
    );

    const studentAttempts = await assessments.listProgressAttempts(student.subject, progressId);
    assert.equal(studentAttempts.items.length, 1);
    assert.equal(studentAttempts.progress.studentId, student.id);
    assert.equal(Object.hasOwn(studentAttempts.items[0], 'mediaAssetId'), false);

    const teacherAttempts = await assessments.listProgressAttempts(teacher.subject, progressId);
    assert.equal(teacherAttempts.items.length, 1);
    await expectHttpCode(
      assessments.listProgressAttempts(unrelatedTeacher.subject, progressId),
      404,
      'ASSESSMENT_ATTEMPTS_NOT_FOUND',
    );
    await expectHttpCode(
      assessments.listProgressAttempts(classmate.subject, progressId),
      404,
      'ASSESSMENT_ATTEMPTS_NOT_FOUND',
    );

    await classrooms.removeMember(teacher.subject, classroom.id, student.id);
    await expectHttpCode(
      tasks.getTask(student.subject, task.id),
      404,
      'TASK_NOT_FOUND',
    );
    await expectHttpCode(
      tasks.submitTask(student.subject, task.id, {
        submissionText: 'محاولة بعد إزالة العضوية.',
      }),
      404,
      'TASK_NOT_FOUND',
    );
    await expectHttpCode(
      assessments.listProgressAttempts(teacher.subject, progressId),
      404,
      'ASSESSMENT_ATTEMPTS_NOT_FOUND',
    );

    const studentHistoryAfterRemoval = await assessments.listProgressAttempts(
      student.subject,
      progressId,
    );
    assert.equal(studentHistoryAfterRemoval.items.length, 1);

    await pool.query(
      [
        'UPDATE guardian_consents SET consent_status = \'revoked\', revoked_at = now()',
        'WHERE student_id = $1::uuid',
      ].join(' '),
      [student.id],
    );
    await expectHttpCode(
      assessments.listProgressAttempts(student.subject, progressId),
      403,
      'GUARDIAN_CONSENT_REQUIRED',
    );
    await expectHttpCode(
      tasks.listMine(student.subject),
      403,
      'GUARDIAN_CONSENT_REQUIRED',
    );
  } finally {
    if (classroomIds.length > 0) {
      await pool.query('DELETE FROM classrooms WHERE id = ANY($1::uuid[])', [classroomIds]);
    }
    if (userIds.length > 0) {
      await pool.query('DELETE FROM student_journey_progress WHERE student_id = ANY($1::uuid[])', [userIds]);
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

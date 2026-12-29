import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const enabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('PostgreSQL talent review lifecycle serializes assignment, reassignment, resubmission and approval', {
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
  const { TalentReviewsService } = apiRequire(path.join(root, 'apps/api/src/modules/talent-reviews/talent-reviews.service.ts'));
  const pool = new Pool({ connectionString, max: 8 });
  const database = new DatabaseService(pool);
  const service = new TalentReviewsService(database);
  const createdUserIds = [];
  const requestIds = [];

  async function createUser(role, displayName) {
    const subject = randomUUID();
    const result = await pool.query([
      'INSERT INTO users (role, status, display_name, auth_provider, auth_subject)',
      "VALUES ($1::user_role, 'active', $2, 'supabase', $3)",
      'RETURNING id::text AS id',
    ].join(' '), [role, displayName, subject]);
    const id = result.rows[0].id;
    createdUserIds.push(id);
    return { id, subject, displayName };
  }

  async function createVerifiedTeacher(name) {
    const teacher = await createUser('teacher', name);
    await pool.query([
      'INSERT INTO teacher_profiles (user_id, verification_status, verified_at)',
      "VALUES ($1::uuid, 'approved', now())",
    ].join(' '), [teacher.id]);
    return teacher;
  }

  try {
    const admin = await createUser('admin', 'Integration Admin');
    const student = await createUser('student', 'Integration Student');
    const teacherA = await createVerifiedTeacher('Integration Teacher A');
    const teacherB = await createVerifiedTeacher('Integration Teacher B');
    await pool.query('INSERT INTO student_profiles (user_id, age_band) VALUES ($1::uuid, $2)', [student.id, '10-13']);

    const consent = await pool.query('SELECT count(*)::int AS count FROM guardian_consents WHERE student_id = $1::uuid', [student.id]);
    assert.equal(consent.rows[0].count, 0, 'Talent submission must not require guardian approval.');

    const created = await service.createRequest(student.subject);
    requestIds.push(created.id);
    assert.equal(created.status, 'submitted');
    assert.equal(created.version, 1);

    const assignmentAttempts = await Promise.allSettled([
      service.assignRequest(admin.subject, created.id, teacherA.id, created.version),
      service.assignRequest(admin.subject, created.id, teacherB.id, created.version),
    ]);
    const winners = assignmentAttempts.filter(result => result.status === 'fulfilled');
    const losers = assignmentAttempts.filter(result => result.status === 'rejected');
    assert.equal(winners.length, 1, 'Exactly one concurrent assignment must win.');
    assert.equal(losers.length, 1, 'The stale concurrent assignment must be rejected.');
    assert.equal(losers[0].reason.getStatus(), 409);

    const initialTeacher = assignmentAttempts[0].status === 'fulfilled' ? teacherA : teacherB;
    const replacementTeacher = initialTeacher.id === teacherA.id ? teacherB : teacherA;
    const assigned = await pool.query('SELECT status, version, assigned_teacher_id::text AS assigned_teacher_id FROM talent_review_requests WHERE id = $1::uuid', [created.id]);
    assert.equal(assigned.rows[0].status, 'assigned');
    assert.equal(assigned.rows[0].version, 2);
    assert.equal(assigned.rows[0].assigned_teacher_id, initialTeacher.id);

    const reassigned = await service.reassignRequest(admin.subject, created.id, replacementTeacher.id, 2);
    assert.equal(reassigned.version, 3);
    assert.deepEqual(await service.listAssignedToTeacher(initialTeacher.subject), { requests: [] });
    const replacementQueue = await service.listAssignedToTeacher(replacementTeacher.subject);
    assert.equal(replacementQueue.requests.length, 1);
    assert.equal(replacementQueue.requests[0].id, created.id);

    await assert.rejects(
      service.submitTeacherAssessment(initialTeacher.subject, created.id, 3, {
        scores: { accuracy: 90, clarity: 90, performance: 90, etiquette: 90 },
        gates: { makharij: 'pass', tajweed: 'pass' },
        feedback: 'Previous reviewer must no longer be authorized.',
        decision: 'technically_approved',
      }),
      error => error.getStatus() === 404 && error.getResponse().code === 'TALENT_REVIEW_NOT_FOUND',
    );

    const reviewerContext = await database.transaction(async tx => {
      const rows = await tx.query(
        [
          'SELECT private.current_actor_id()::text AS actor_id,',
          "private.lock_current_actor('teacher'::user_role, ARRAY['active']::account_status[], true, true)::text AS verified_teacher_id,",
          "private.is_active_verified_teacher(private.current_actor_id()) AS active_verified_teacher,",
          "EXISTS (SELECT 1 FROM talent_review_requests tr WHERE tr.id=$1::uuid AND tr.status='assigned' AND tr.assigned_teacher_id=private.current_actor_id()) AS assigned_to_actor",
        ].join(' '),
        [created.id],
      );
      return rows[0];
    }, replacementTeacher.subject);
    assert.deepEqual(reviewerContext, {
      actor_id: replacementTeacher.id,
      verified_teacher_id: replacementTeacher.id,
      active_verified_teacher: true,
      assigned_to_actor: true,
    }, 'The replacement reviewer must be the verified actor and current assignee before transitioning.');

    const directTeacherUpdate = await database.transaction(async tx => tx.query(
      [
        "UPDATE talent_review_requests SET status = 'needs_resubmission'",
        "WHERE id = $1::uuid AND assigned_teacher_id = $2::uuid AND status = 'assigned' AND version = $3",
        'RETURNING id::text AS id',
      ].join(' '),
      [created.id, replacementTeacher.id, 3],
    ), replacementTeacher.subject);
    assert.equal(directTeacherUpdate.length, 0, 'Teachers must not update talent-review requests directly through the runtime role.');

    const unbackedTransition = await database.transaction(async tx => tx.query(
      [
        'SELECT request_id::text AS id',
        'FROM private.transition_assigned_talent_review_request($1::uuid, $2::integer, $3::text)',
      ].join(' '),
      [created.id, 3, 'needs_resubmission'],
    ), replacementTeacher.subject);
    assert.equal(unbackedTransition.length, 0, 'A transition without a matching immutable assessment must be rejected.');

    const needsResubmission = await service.submitTeacherAssessment(replacementTeacher.subject, created.id, 3, {
      scores: { accuracy: 68, clarity: 72, performance: 70, etiquette: 75 },
      gates: { makharij: 'fail', tajweed: 'pass' },
      feedback: 'Please repeat the passage and correct the articulation points.',
      decision: 'needs_resubmission',
    });
    assert.equal(needsResubmission.status, 'needs_resubmission');
    assert.equal(needsResubmission.version, 4);
    const cleared = await pool.query('SELECT assigned_teacher_id::text AS assigned_teacher_id FROM talent_review_requests WHERE id = $1::uuid', [created.id]);
    assert.equal(cleared.rows[0].assigned_teacher_id, null);

    const resubmitted = await service.resubmitRequest(student.subject, created.id, 4);
    assert.equal(resubmitted.status, 'submitted');
    assert.equal(resubmitted.version, 5);
    const assignedAgain = await service.assignRequest(admin.subject, created.id, initialTeacher.id, 5);
    assert.equal(assignedAgain.version, 6);

    await assert.rejects(
      service.submitTeacherAssessment(initialTeacher.subject, created.id, 6, {
        scores: { accuracy: 95, clarity: 95, performance: 95, etiquette: 95 },
        gates: { makharij: 'pass', tajweed: 'fail' },
        feedback: 'Approval must be blocked when tajweed fails.',
        decision: 'technically_approved',
      }),
      error => error.getStatus() === 400 && error.getResponse().code === 'TALENT_REVIEW_GATES_NOT_PASSED',
    );

    const approved = await service.submitTeacherAssessment(initialTeacher.subject, created.id, 6, {
      scores: { accuracy: 92, clarity: 94, performance: 90, etiquette: 96 },
      gates: { makharij: 'pass', tajweed: 'pass' },
      feedback: 'Both technical gates passed during manual teacher review.',
      decision: 'technically_approved',
    });
    assert.equal(approved.status, 'technically_approved');
    assert.equal(approved.version, 7);

    const finalState = await pool.query('SELECT status, version FROM talent_review_requests WHERE id = $1::uuid', [created.id]);
    assert.equal(finalState.rows[0].status, 'technically_approved');
    assert.equal(finalState.rows[0].version, 7);

    const assessments = await pool.query([
      'SELECT teacher_id::text AS teacher_id, request_version, decision, makharij_gate, tajweed_gate',
      'FROM talent_review_assessments WHERE request_id = $1::uuid ORDER BY request_version ASC',
    ].join(' '), [created.id]);
    assert.equal(assessments.rows.length, 2);
    assert.equal(assessments.rows[0].teacher_id, replacementTeacher.id);
    assert.equal(assessments.rows[0].request_version, 3);
    assert.equal(assessments.rows[0].decision, 'needs_resubmission');
    assert.equal(assessments.rows[1].teacher_id, initialTeacher.id);
    assert.equal(assessments.rows[1].request_version, 6);
    assert.equal(assessments.rows[1].decision, 'technically_approved');
    assert.equal(assessments.rows[1].makharij_gate, 'pass');
    assert.equal(assessments.rows[1].tajweed_gate, 'pass');

    const timeline = await service.listRequestEvents(admin.subject, created.id);
    const reassignment = timeline.events.find(event => event.type === 'reassigned');
    assert.ok(reassignment);
    assert.equal(reassignment.actorName, admin.displayName);
    assert.equal(reassignment.fromTeacherName, initialTeacher.displayName);
    assert.equal(reassignment.toTeacherName, replacementTeacher.displayName);
    assert.equal(reassignment.version, 3);
    const resubmissionEvent = timeline.events.find(event => event.toStatus === 'needs_resubmission');
    assert.ok(resubmissionEvent);
    assert.equal(resubmissionEvent.type, 'status_changed');
    assert.equal(resubmissionEvent.actorName, replacementTeacher.displayName);
    assert.equal(resubmissionEvent.fromTeacherName, replacementTeacher.displayName);
    assert.equal(resubmissionEvent.toTeacherName, null);
    assert.ok(!timeline.events.some(event => event.type === 'reassigned' && event.toStatus === 'needs_resubmission'));
    assert.ok(timeline.events.some(event => event.type === 'submitted' && event.actorName === student.displayName));

    const rawEvents = await pool.query([
      'SELECT event_type, actor_id::text AS actor_id, from_teacher_id::text AS from_teacher_id,',
      "to_teacher_id::text AS to_teacher_id, metadata->>'version' AS version",
      'FROM talent_review_events WHERE request_id = $1::uuid ORDER BY created_at ASC, id ASC',
    ].join(' '), [created.id]);
    const rawReassignment = rawEvents.rows.find(event => event.event_type === 'reassigned');
    assert.equal(rawReassignment.actor_id, admin.id);
    assert.equal(rawReassignment.from_teacher_id, initialTeacher.id);
    assert.equal(rawReassignment.to_teacher_id, replacementTeacher.id);
    assert.equal(rawReassignment.version, '3');

    await assert.rejects(
      pool.query("UPDATE talent_review_events SET reason = 'tampered' WHERE request_id = $1::uuid", [created.id]),
      /Talent review events are append-only/,
    );
    await assert.rejects(
      pool.query("UPDATE talent_review_assessments SET feedback = 'tampered' WHERE request_id = $1::uuid", [created.id]),
      /Talent review assessments are append-only/,
    );
  } finally {
    const cleanupClient = await pool.connect();
    try {
      await cleanupClient.query('BEGIN');
      await cleanupClient.query('ALTER TABLE talent_review_events DISABLE TRIGGER talent_review_events_immutable_trigger');
      await cleanupClient.query('ALTER TABLE talent_review_assessments DISABLE TRIGGER talent_review_assessment_immutable_trigger');
      if (requestIds.length > 0) {
        await cleanupClient.query('DELETE FROM talent_review_events WHERE request_id = ANY($1::uuid[])', [requestIds]);
        await cleanupClient.query('DELETE FROM talent_review_assessments WHERE request_id = ANY($1::uuid[])', [requestIds]);
        await cleanupClient.query('DELETE FROM talent_review_requests WHERE id = ANY($1::uuid[])', [requestIds]);
      }
      if (createdUserIds.length > 0) await cleanupClient.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
      await cleanupClient.query('ALTER TABLE talent_review_events ENABLE TRIGGER talent_review_events_immutable_trigger');
      await cleanupClient.query('ALTER TABLE talent_review_assessments ENABLE TRIGGER talent_review_assessment_immutable_trigger');
      await cleanupClient.query('COMMIT');
    } catch (error) {
      await cleanupClient.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      cleanupClient.release();
      await pool.end();
    }
  }
});

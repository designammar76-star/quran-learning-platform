import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(
  new URL('../infra/database/migrations/003_talent_review_requests.sql', import.meta.url),
  'utf8',
);

test('talent review migration creates private request metadata and event history only', () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS talent_review_requests/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS talent_review_events/);
  assert.match(migration, /student_id UUID NOT NULL REFERENCES users\(id\) ON DELETE RESTRICT/);
  assert.match(migration, /version INTEGER NOT NULL DEFAULT 1/);
  assert.match(migration, /talent_review_one_open_request_per_student_idx/);
  assert.match(migration, /talent_review_unassigned_states_check/);

  for (const forbiddenField of [
    'guardian_consent',
    'media_asset_id',
    'object_key',
    'storage_key',
    'audio_url',
    'recording_url',
  ]) {
    assert.ok(
      !migration.toLowerCase().includes(forbiddenField),
      `Migration must not introduce ${forbiddenField}.`,
    );
  }
});

test('database transition trigger enforces the documented request lifecycle', () => {
  for (const status of [
    'draft',
    'submitted',
    'assigned',
    'needs_resubmission',
    'technically_approved',
    'technically_rejected',
    'publication_pending',
    'published',
    'withdrawn',
  ]) {
    assert.ok(migration.includes(`'${status}'`), `Missing status ${status}.`);
  }

  assert.match(migration, /Invalid talent review status transition/);
  assert.match(migration, /OLD\.status = 'technically_rejected' AND NEW\.status = 'withdrawn'/);
  assert.match(migration, /OLD\.status = 'published' AND NEW\.status = 'withdrawn'/);
  assert.match(migration, /NEW\.student_id <> OLD\.student_id/);
});

test('request ownership and reviewer assignment are validated in the database', () => {
  assert.match(migration, /JOIN student_profiles sp ON sp\.user_id = u\.id/);
  assert.match(migration, /u\.role = 'student'/);
  assert.match(migration, /u\.role = 'teacher'/);
  assert.match(migration, /u\.status = 'active'/);
  assert.match(migration, /tp\.verification_status = 'approved'/);
  assert.match(migration, /tp\.verified_at IS NOT NULL/);
});

test('request events are append-only and actor attribution is transaction-scoped', () => {
  assert.match(migration, /current_setting\('app\.actor_id', TRUE\)/);
  assert.match(migration, /AFTER INSERT OR UPDATE ON talent_review_requests/);
  assert.match(migration, /BEFORE UPDATE OR DELETE ON talent_review_events/);
  assert.match(migration, /Talent review events are append-only/);
});


const resubmissionMigration = await readFile(
  new URL('../infra/database/migrations/004_talent_review_resubmission_assignment.sql', import.meta.url),
  'utf8',
);
const assessmentMigration = await readFile(
  new URL('../infra/database/migrations/005_talent_review_assessments.sql', import.meta.url),
  'utf8',
);

test('resubmission migration clears the previous reviewer assignment', () => {
  assert.match(resubmissionMigration, /NEW\.status='needs_resubmission' AND OLD\.status='assigned'/);
  assert.match(resubmissionMigration, /NEW\.assigned_teacher_id:=NULL/);
  assert.match(resubmissionMigration, /NEW\.assigned_at:=NULL/);
});

test('assessment migration enforces both approval gates and append-only records', () => {
  assert.match(assessmentMigration, /talent_review_approval_requires_gates/);
  assert.match(assessmentMigration, /makharij_gate = 'pass' AND tajweed_gate = 'pass'/);
  assert.match(assessmentMigration, /BEFORE UPDATE OR DELETE ON talent_review_assessments/);
  assert.match(assessmentMigration, /Talent review assessments are append-only/);
  assert.match(assessmentMigration, /NEW\.request_version/);
  assert.match(assessmentMigration, /tr\.assigned_teacher_id = NEW\.teacher_id/);
});

const eventClassificationMigration = await readFile(
  new URL('../infra/database/migrations/006_talent_review_event_classification.sql', import.meta.url),
  'utf8',
);

test('needs-resubmission event is classified as a status change, not a reviewer reassignment', () => {
  const statusChangeIndex = eventClassificationMigration.indexOf(
    "WHEN NEW.status = 'needs_resubmission' THEN 'status_changed'",
  );
  const reassignmentIndex = eventClassificationMigration.indexOf(
    "WHEN NEW.assigned_teacher_id IS DISTINCT FROM OLD.assigned_teacher_id THEN 'reassigned'",
  );
  assert.ok(statusChangeIndex >= 0);
  assert.ok(reassignmentIndex > statusChangeIndex);
});

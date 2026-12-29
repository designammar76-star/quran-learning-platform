import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('student request history is scoped to the authenticated student', async () => {
  const controller = await read('../apps/api/src/modules/talent-reviews/talent-reviews.controller.ts');
  const service = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');

  assert.match(controller, /@AllowStudentTalentReviewRequest\(\)/);
  assert.match(controller, /@Get\('me'\)\s+listMyRequests\(@CurrentAuth\(\) auth: AuthContext\)/);
  assert.match(controller, /listMyRequests\(@CurrentAuth\(\) auth: AuthContext\)\s*\{\s*return this\.talentReviews\.listOwnRequests\(auth\.subject\)/);
  assert.match(service, /private\.current_actor_id\(\)/);
  assert.match(service, /ORDER BY tr\.created_at DESC LIMIT 50/);
  assert.doesNotMatch(service, /guardian_consent|storage_key|media_url/i);
});

test('resubmission validates the UUID, owner, status, and optimistic version', async () => {
  const controller = await read('../apps/api/src/modules/talent-reviews/talent-reviews.controller.ts');
  const service = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');

  assert.match(controller, /@Post\(':requestId\/resubmit'\)/);
  assert.match(controller, /@Param\('requestId', new ParseUUIDPipe\(\)\) requestId: string/);
  assert.match(controller, /resubmitRequest\(auth\.subject, requestId, input\.expectedVersion\)/);
  assert.match(service, /WHERE id = \$1::uuid AND student_id = \$2::uuid FOR UPDATE/);
  assert.match(service, /request\.status !== 'needs_resubmission' \|\| request\.version !== expectedVersion/);
  assert.match(service, /private\.current_actor_id\(\)/);
  assert.match(service, /TALENT_REVIEW_RESUBMISSION_CONFLICT/);
});

test('migration 004 clears reviewer assignment when a request is resubmitted', async () => {
  const sql = await read('../infra/database/migrations/004_talent_review_resubmission_assignment.sql');

  assert.match(sql, /NEW\.status\s*=\s*'needs_resubmission' AND OLD\.status\s*=\s*'assigned'/);
  assert.match(sql, /NEW\.assigned_teacher_id\s*:=\s*NULL/);
  assert.match(sql, /NEW\.assigned_at\s*:=\s*NULL/);
});

test('assessment scores are normalized from PostgreSQL numeric strings before reaching mobile clients', async () => {
  const service = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');

  assert.match(service, /accuracy_score\?: number \| string \| null/);
  assert.match(service, /function assessmentScore\(value: number \| string \| null \| undefined\): number/);
  assert.match(service, /const score = Number\(value\)/);
  assert.match(service, /Number\.isFinite\(score\) \|\| score < 0 \|\| score > 100/);
  assert.match(service, /accuracy: assessmentScore\(r\.accuracy_score\)/);
  assert.match(service, /clarity: assessmentScore\(r\.clarity_score\)/);
  assert.match(service, /performance: assessmentScore\(r\.performance_score\)/);
  assert.match(service, /etiquette: assessmentScore\(r\.etiquette_score\)/);
});

test('admin audit timeline returns the newest bounded window in chronological display order', async () => {
  const service = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');

  assert.ok(service.includes("'ORDER BY created_at DESC, id DESC LIMIT 100'"));
  assert.ok(service.includes("'ORDER BY e.created_at ASC, e.id ASC'"));
  assert.ok(!service.includes("WHERE e.request_id = $1::uuid ORDER BY e.created_at ASC, e.id ASC LIMIT 100"));
});

test('talent review RLS permits only the assigned verified teacher transition through the resubmission trigger', async () => {
  const migration = await read('../infra/database/migrations/017_talent_review_transition_policy.sql');
  assert.match(migration, /private\.is_active_verified_teacher\(private\.current_actor_id\(\)\)/);
  assert.match(migration, /assigned_teacher_id IS NULL\s+AND\s+status = 'needs_resubmission'/);
  assert.match(migration, /assigned_teacher_id = private\.current_actor_id\(\)[\s\S]*?status IN \('needs_resubmission', 'technically_approved', 'technically_rejected'\)/);
});

test('talent review RLS binds the transition to the verified transaction actor and preserves the final unassigned state', async () => {
  const migration = await read('../infra/database/migrations/017_talent_review_transition_policy.sql');
  assert.match(migration, /private\.is_active_verified_teacher\(private\.current_actor_id\(\)\)/);
  assert.doesNotMatch(migration, /private\.lock_current_actor/);
  const stateMachine = await read('../infra/database/migrations/003_talent_review_requests.sql');
  assert.match(stateMachine, /talent_review_unassigned_states_check/);
  assert.match(stateMachine, /status NOT IN\s*\(\s*'draft',\s*'submitted',\s*'needs_resubmission'\s*\)\s*OR assigned_teacher_id IS NULL/);
});

test('teacher assessment transitions use a scoped function and require the matching immutable assessment', async () => {
  const migration = await read('../infra/database/migrations/019_talent_review_transition_hardening.sql');
  const service = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');
  assert.match(migration, /SECURITY DEFINER/);
  assert.match(migration, /private\.lock_current_actor\(/);
  assert.match(migration, /request_row\.assigned_teacher_id IS DISTINCT FROM actor_id/);
  assert.match(migration, /assessment\.teacher_id = actor_id/);
  assert.match(migration, /assessment\.request_version = p_expected_version/);
  assert.match(migration, /assessment\.decision = p_next_status/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION private\.transition_assigned_talent_review_request/);
  assert.match(migration, /USING \(\s*student_id = private\.current_actor_id\(\)\s*OR private\.is_admin\(\)/);
  assert.doesNotMatch(migration, /assigned_teacher_id = private\.current_actor_id\(\)/);
  assert.match(service, /private\.transition_assigned_talent_review_request\(/);
});

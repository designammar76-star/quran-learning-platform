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
  assert.match(service, /u\.auth_provider = 'supabase' AND u\.auth_subject = \$1/);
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
  assert.match(service, /set_config\('app\.actor_id', \$1, true\)/);
  assert.match(service, /TALENT_REVIEW_RESUBMISSION_CONFLICT/);
});

test('migration 004 clears reviewer assignment when a request is resubmitted', async () => {
  const sql = await read('../infra/database/migrations/004_talent_review_resubmission_assignment.sql');

  assert.match(sql, /NEW\.status\s*=\s*'needs_resubmission' AND OLD\.status\s*=\s*'assigned'/);
  assert.match(sql, /NEW\.assigned_teacher_id\s*:=\s*NULL/);
  assert.match(sql, /NEW\.assigned_at\s*:=\s*NULL/);
});

test('admin audit timeline returns the newest bounded window in chronological display order', async () => {
  const service = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');

  assert.match(service, /FROM \(\s*'SELECT id, event_type, from_status, to_status, actor_id, from_teacher_id, to_teacher_id, metadata, created_at',\s*'FROM talent_review_events WHERE request_id = \\$1::uuid',\s*'ORDER BY created_at DESC, id DESC LIMIT 100',\s*'\) e LEFT JOIN users actor/);
  assert.match(service, /'ORDER BY e\.created_at ASC, e\.id ASC'/);
  assert.doesNotMatch(service, /WHERE e\.request_id = \\$1::uuid ORDER BY e\.created_at ASC, e\.id ASC LIMIT 100/);
});

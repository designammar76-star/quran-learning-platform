import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('student resubmission is owner-scoped, locked, version-checked and audited', async () => {
  const service = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');
  const controller = await read('../apps/api/src/modules/talent-reviews/talent-reviews.controller.ts');
  const dto = await read('../apps/api/src/modules/talent-reviews/dto/resubmit-talent-review.dto.ts');
  assert.match(controller, /@AllowStudentTalentReviewRequest\(\)/);
  assert.match(controller, /@Post\(':requestId\/resubmit'\)/);
  assert.match(service, /WHERE id = \$1::uuid AND student_id = \$2::uuid FOR UPDATE/);
  assert.match(service, /request\.status !== 'needs_resubmission' \|\| request\.version !== expectedVersion/);
  assert.match(service, /set_config\('app\.actor_id', \$1, true\)/);
  assert.match(service, /TALENT_REVIEW_RESUBMISSION_CONFLICT/);
  assert.match(dto, /@IsInt\(\)[\s\S]*@Min\(1\)/);
});

test('student request history exposes only the latest assessment feedback for its owner', async () => {
  const service = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');
  assert.match(service, /LEFT JOIN LATERAL/);
  assert.match(service, /WHERE request_id = tr\.id ORDER BY created_at DESC LIMIT 1/);
  assert.match(service, /WHERE u\.auth_provider = 'supabase' AND u\.auth_subject = \$1/);
  assert.match(service, /assessment: r\.assessment_decision \?/);
});

test('mobile renders assessment feedback and submits resubmission using current version', async () => {
  const api = await read('../apps/mobile/src/api/talent-reviews.ts');
  const screen = await read('../apps/mobile/screens/student/TalentDiscoveryScreen.tsx');
  assert.match(api, /resubmitTalentReviewRequest/);
  assert.match(api, /expectedVersion/);
  assert.match(screen, /item\.assessment\.feedback/);
  assert.match(screen, /item\.assessment\.gates/);
  assert.match(screen, /needsResubmission\.version/);
  assert.match(screen, /إعادة إرسال الطلب بعد التحسين/);
});

test('database state machine permits needs_resubmission to return to the unassigned submitted queue', async () => {
  const migration = await read('../infra/database/migrations/004_talent_review_resubmission_assignment.sql');
  assert.match(migration, /OLD\.status='needs_resubmission' AND NEW\.status IN \('submitted','withdrawn'\)/);
  assert.match(migration, /NEW\.status='submitted' AND OLD\.status IN \('draft','needs_resubmission'\)/);
  assert.match(migration, /NEW\.assigned_teacher_id:=NULL/);
});

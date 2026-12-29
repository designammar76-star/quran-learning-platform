import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = p => readFile(new URL(p, import.meta.url), 'utf8');

test('teacher assessment endpoint is role-protected and validates a versioned manual assessment', async () => {
  const controller = await read('../apps/api/src/modules/talent-reviews/teacher-talent-reviews.controller.ts');
  const dto = await read('../apps/api/src/modules/talent-reviews/dto/submit-talent-review-assessment.dto.ts');
  const service = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');
  assert.match(controller, /@RequirePlatformRoles\('teacher'\)/);
  assert.ok(controller.includes("@Post(':requestId/assessment')"));
  assert.match(controller, /ParseUUIDPipe/);
  assert.match(dto, /@ValidateNested\(\)/);
  assert.match(dto, /@Max\(100\)/);
  assert.match(dto, /expectedVersion/);
  assert.match(service, /TALENT_REVIEW_NOT_ASSIGNED_TO_TEACHER/);
  assert.match(service, /request\.version !== expectedVersion/);
  assert.match(service, /TALENT_REVIEW_GATES_NOT_PASSED/);
  assert.match(service, /private\.current_actor_id\(\)/);
});

test('database migration enforces current verified assignment, immutable assessments, and gate rule', async () => {
  const sql = await read('../infra/database/migrations/005_talent_review_assessments.sql');
  assert.match(sql, /tr\.assigned_teacher_id = NEW\.teacher_id/);
  assert.match(sql, /tr\.version = NEW\.request_version/);
  assert.match(sql, /tp\.verification_status = 'approved'/);
  assert.match(sql, /talent_review_approval_requires_gates/);
  assert.match(sql, /prevent_talent_review_assessment_mutation/);
  assert.match(sql, /UNIQUE \(request_id, request_version\)/);
  assert.doesNotMatch(sql, /audio_url|storage_key|media_url|guardian_consent/i);
});

test('assessment records are appended before the scoped request transition in one transaction', async () => {
  const service = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');
  const assessmentStart = service.indexOf('async submitTeacherAssessment(');
  const assessmentEnd = service.indexOf('private async resolveStudent', assessmentStart);
  const assessmentService = service.slice(assessmentStart, assessmentEnd);
  const insertAt = assessmentService.indexOf('INSERT INTO talent_review_assessments');
  const transitionAt = assessmentService.indexOf('private.transition_assigned_talent_review_request', insertAt);
  assert.ok(insertAt >= 0 && transitionAt > insertAt);
  assert.match(assessmentService, /FROM talent_review_requests WHERE id = \$1::uuid'/);
  assert.doesNotMatch(assessmentService, /FROM talent_review_requests WHERE id = \$1::uuid FOR UPDATE/);
  const transitionMigration = await read('../infra/database/migrations/018_talent_review_assessment_transition_function.sql');
  assert.match(transitionMigration, /FROM public\.talent_review_requests AS request[\s\S]*?FOR UPDATE/);
  assert.match(assessmentService, /TALENT_REVIEW_ASSESSMENT_CONFLICT/);
  assert.doesNotMatch(assessmentService, /UPDATE talent_review_requests SET status = \$2/);
});

test('the former 60 percent threshold remains a proposal, not an enforced final policy', async () => {
  const policy = await read('../docs/architecture/talent-review-authorization.md');
  assert.match(policy, /لا توجد حالياً عتبة مجموع نهائية معتمدة/);
  assert.match(policy, /60\/100 كانت مقترحاً أولياً فقط/);
  assert.match(policy, /لم تعتمد اللجنة أوزاناً أو عتبة نجاح نهائية/);
});

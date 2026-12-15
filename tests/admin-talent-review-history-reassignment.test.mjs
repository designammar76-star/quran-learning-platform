import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('admin reassignment is role protected, serialized, version checked and restricted to verified teachers', async () => {
 const controller = await read('../apps/api/src/modules/talent-reviews/admin-talent-reviews.controller.ts');
 const service = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');
 assert.match(controller, /@RequirePlatformRoles\('admin'\)/);
 assert.match(controller, /@Post\(':requestId\/reassign'\)/);
 assert.match(service, /TALENT_REVIEW_STALE_OR_NOT_REASSIGNABLE/);
 assert.match(service, /TALENT_REVIEW_SAME_TEACHER/);
 assert.match(service, /TALENT_REVIEW_REASSIGNMENT_CONFLICT/);
 assert.match(service, /set_config\('app\.actor_id', \$1, true\)/);
 assert.match(service, /UPDATE talent_review_requests SET assigned_teacher_id = \$2::uuid/);
 assert.match(service, /tp\.verification_status = 'approved'/);
});

test('admin timeline reads bounded append-only events and excludes student identity fields', async () => {
 const controller = await read('../apps/api/src/modules/talent-reviews/admin-talent-reviews.controller.ts');
 const service = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');
 assert.match(controller, /@Get\(':requestId\/events'\)/);
 assert.ok(service.includes("'ORDER BY created_at DESC, id DESC LIMIT 100'"));
 assert.ok(service.includes("'ORDER BY e.created_at ASC, e.id ASC'"));
 assert.match(service, /LEFT JOIN users actor ON actor\.id = e\.actor_id/);
 const history = service.slice(service.indexOf('async listRequestEvents'), service.indexOf('async reassignRequest'));
 assert.doesNotMatch(history, /email|phone|auth_subject|student_name/i);
});

test('mobile API exposes typed event history, assigned queue and versioned reassignment', async () => {
 const api = await read('../apps/mobile/src/api/talent-reviews.ts');
 assert.match(api, /fetchAdminAssignedTalentReviews/);
 assert.match(api, /fetchAdminTalentReviewEvents/);
 assert.match(api, /reassignAdminTalentReview/);
 assert.match(api, /expectedVersion/);
 assert.doesNotMatch(api, /storage_key|media_url|audioUrl|uploadBytes\(/i);
});
test('admin workspace integrates teacher verification and talent review lifecycle', async () => {
 const screen=await read('../apps/mobile/screens/admin/TalentReviewsScreen.tsx');
 const api=await read('../apps/mobile/src/api/talent-reviews.ts');
 assert.match(screen,/fetchAdminTeacherReviewCandidates/);
 assert.match(screen,/reviewAdminTeacherAccount/);
 assert.match(screen,/مرجع التحقق الخارجي/);
 assert.match(screen,/fetchAdminAssignedTalentReviews/);
 assert.match(screen,/fetchAdminTalentReviewEvents/);
 assert.match(screen,/reassignAdminTalentReview/);
 assert.match(screen,/السجل الزمني للطلب المحدد/);
 assert.match(api,/ADMIN_TEACHER_REVIEW_CANDIDATE_INVALID/);
 assert.match(api,/admin\/teachers.*encodeURIComponent\(teacherId\).*review/);
 assert.doesNotMatch(screen+api,/storage_key|media_url|audioUrl|uploadBytes\(/i);
});

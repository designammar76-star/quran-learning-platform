import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = p => readFile(new URL(p, import.meta.url), 'utf8');
test('talent review API is limited to verified student identity and own requests', async () => {
 const c=await read('../apps/api/src/modules/talent-reviews/talent-reviews.controller.ts');
 const s=await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');
 const m=await read('../apps/api/src/modules/talent-reviews/talent-reviews.module.ts');
 const a=await read('../apps/api/src/app.module.ts');
 assert.match(c,/@AllowStudentTalentReviewRequest\(\)/); assert.match(c,/@CurrentAuth\(\) auth: AuthContext/);
 assert.match(c,/@Get\('me'\)/); assert.match(c,/@Post\(\)/);
 assert.match(s,/u\.auth_subject = \$1/); assert.match(s,/JOIN student_profiles sp ON sp\.user_id = u\.id/);
 assert.match(s,/TALENT_REVIEW_ALREADY_OPEN/); assert.match(s,/set_config\('app\.actor_id', \$1, true\)/);
 assert.doesNotMatch(s,/audio|storage_key|media_url|guardian_consent/i);
 assert.match(m,/TalentReviewsController/); assert.match(a,/TalentReviewsModule/);
});
test('student request history cannot be scoped by a client-supplied identifier', async () => {
 const c=await read('../apps/api/src/modules/talent-reviews/talent-reviews.controller.ts');
 const s=await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');
 assert.match(s,/JOIN users u ON u\.id = tr\.student_id/);
 assert.match(s,/u\.auth_provider = 'supabase' AND u\.auth_subject = \$1/);
 assert.doesNotMatch(c,/@Param\(|@Query\(/);
});
test('migration 004 clears reviewer assignment for resubmission', async () => {
 const sql=await read('../infra/database/migrations/004_talent_review_resubmission_assignment.sql');
 assert.match(sql,/NEW\.status='needs_resubmission' AND OLD\.status='assigned'/);
 assert.match(sql,/NEW\.assigned_teacher_id:=NULL/); assert.match(sql,/NEW\.assigned_at:=NULL/);
});

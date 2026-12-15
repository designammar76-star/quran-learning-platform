import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = p => readFile(new URL(p, import.meta.url), 'utf8');

test('admin talent review routes require admin role and versioned assignment', async () => {
 const c=await read('../apps/api/src/modules/talent-reviews/admin-talent-reviews.controller.ts');
 const dto=await read('../apps/api/src/modules/talent-reviews/dto/assign-talent-review.dto.ts');
 assert.match(c,/@RequirePlatformRoles\('admin'\)/);
 assert.match(c,/@Get\('queue'\)/); assert.match(c,/@Post\(':requestId\/assign'\)/);
 assert.match(c,/ParseUUIDPipe/); assert.match(dto,/@IsUUID\(\)/);
 assert.match(dto,/expectedVersion/); assert.match(dto,/@Min\(1\)/);
});

test('teacher queue is scoped to verified teacher identity and assignment ownership', async () => {
 const c=await read('../apps/api/src/modules/talent-reviews/teacher-talent-reviews.controller.ts');
 const s=await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');
 assert.match(c,/@RequirePlatformRoles\('teacher'\)/);
 assert.match(c,/@Get\('assigned'\)/);
 assert.match(s,/resolveVerifiedTeacher/);
 assert.match(s,/tr\.assigned_teacher_id = \$1::uuid/);
 assert.match(s,/tp\.verification_status = 'approved'/);
});

test('assignment is serialized, version-checked, and attributed to the admin', async () => {
 const s=await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');
 assert.match(s,/FOR UPDATE/);
 assert.match(s,/request\.version !== expectedVersion/);
 assert.match(s,/set_config\('app\.actor_id', \$1, true\)/);
 assert.match(s,/status = \\'submitted\\' AND version = \$3/);
 assert.match(s,/VERIFIED_TEACHER_REQUIRED/);
});

test('student duplicate request is handled by conflict-safe insert without leaking database errors', async () => {
 const s=await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');
 assert.match(s,/ON CONFLICT \(student_id\) WHERE status IN/);
 assert.match(s,/TALENT_REVIEW_ALREADY_OPEN/);
 assert.doesNotMatch(s,/uniqueViolation/);
});

test('talent review module registers isolated admin and teacher controllers', async () => {
 const m=await read('../apps/api/src/modules/talent-reviews/talent-reviews.module.ts');
 assert.match(m,/AdminTalentReviewsController/);
 assert.match(m,/TeacherTalentReviewsController/);
});

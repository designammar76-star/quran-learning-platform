import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('classroom routes require authenticated student or teacher platform roles', async () => {
  const controller = await read('../apps/api/src/modules/classrooms/classrooms.controller.ts');
  assert.match(controller, /@RequirePlatformRoles\('teacher', 'student'\)/);
  assert.match(controller, /@Post\(':classroomId\/join'\)/);
  assert.match(controller, /@Post\(':classroomId\/members\/:studentId\/approve'\)/);
});

test('classroom service enforces ownership, verified teachers, teaching relationships and individual-room capacity', async () => {
  const service = await read('../apps/api/src/modules/classrooms/classrooms.service.ts');
  assert.match(service, /verification_status = 'approved' AND verified_at IS NOT NULL/);
  assert.match(service, /owner_teacher_id = \$2::uuid/);
  assert.match(service, /teacher_student_relationships WHERE teacher_id = \$1::uuid AND student_id = \$2::uuid AND status = 'active'/);
  assert.match(service, /INDIVIDUAL_CLASSROOM_FULL/);
  assert.match(service, /membership_status/);
});

test('messaging is member-scoped and private chats are limited to active teacher-student pairs', async () => {
  const controller = await read('../apps/api/src/modules/messaging/messaging.controller.ts');
  const service = await read('../apps/api/src/modules/messaging/messaging.service.ts');
  assert.match(controller, /@RequirePlatformRoles\('teacher', 'student'\)/);
  assert.match(service, /conversation_members WHERE conversation_id = \$1::uuid AND user_id = \$2::uuid AND left_at IS NULL/);
  assert.match(service, /STUDENT_TEACHER_PAIR_REQUIRED/);
  assert.match(service, /TEACHER_STUDENT_RELATIONSHIP_REQUIRED/);\n  assert.match(service, /active_room\.status = 'active'/);\n  assert.match(service, /teacher_student_relationships rel WHERE rel\.teacher_id = c\.teacher_id AND rel\.student_id = c\.student_id AND rel\.status = 'active'/);
  assert.match(service, /body.trim\(\)/);
  assert.doesNotMatch(service, /media_asset_id|audio_url|storage_key/);
});

test('rooms and chat schema indexes support active membership and stable chronological message reads', async () => {
  const migration = await read('../infra/database/migrations/007_rooms_messaging_indexes.sql');
  assert.match(migration, /conversation_members_active_user_idx/);
  assert.match(migration, /messages_conversation_timeline_idx/);
  assert.match(migration, /classroom_memberships_room_status_idx/);
});

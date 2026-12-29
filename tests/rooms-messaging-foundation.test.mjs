import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('classroom routes require authenticated student or teacher platform roles', async () => {
  const controller = await read('../apps/api/src/modules/classrooms/classrooms.controller.ts');
  assert.ok(controller.includes("@Get('pending')"));
  assert.match(controller, /@RequirePlatformRoles\('teacher', 'student'\)/);
  assert.match(controller, /@Post\(':classroomId\/join'\)/);
  assert.match(controller, /@Post\(':classroomId\/members\/:studentId\/approve'\)/);
});

test('classroom service enforces ownership, verified teachers, teaching relationships and individual-room capacity', async () => {
  const service = await read('../apps/api/src/modules/classrooms/classrooms.service.ts');
  assert.match(service, /private\.is_active_verified_teacher/);
  assert.match(service, /owner_teacher_id = \$2::uuid/);
  assert.match(service, /rel\.status\s*=\s*'active'/);
  assert.match(service, /INDIVIDUAL_CLASSROOM_FULL/);
  assert.match(service, /async listMyPendingMembers/);
  assert.ok(service.includes("c.owner_teacher_id = $1::uuid AND c.status = 'active'"));
  assert.match(service, /membership_status/);
  assert.match(service, /private\.is_active_verified_teacher\(owner\.id\)/);
  assert.match(service, /private\.is_active_verified_teacher/);
  assert.match(service, /private\.lock_related_student_account/);
  const migration = await read('../infra/database/migrations/016_rls_related_student_lock_and_talent_review_transition.sql');
  assert.match(migration, /SECURITY DEFINER/);
  assert.match(migration, /private\.has_active_teacher_student_relationship\(p_student_id, actor_id\)/);
  assert.match(migration, /FOR UPDATE/);
});

test('messaging is member-scoped and private chats are limited to active teacher-student pairs', async () => {
  const controller = await read('../apps/api/src/modules/messaging/messaging.controller.ts');
  const service = await read('../apps/api/src/modules/messaging/messaging.service.ts');
  assert.match(controller, /@RequirePlatformRoles\('teacher', 'student'\)/);
  assert.match(service, /conversation_members WHERE conversation_id\s*=\s*\$1::uuid AND user_id\s*=\s*\$2::uuid AND left_at\s+IS\s+NULL/);
  assert.match(service, /STUDENT_TEACHER_PAIR_REQUIRED/);
  assert.match(service, /TEACHER_STUDENT_RELATIONSHIP_REQUIRED/);
  assert.match(service, /private\.is_active_verified_teacher/);
  assert.match(service, /c\.status\s*=\s*'active'/);
  assert.match(service, /private\.is_active_verified_teacher/);
  assert.match(service, /rel\.status\s*=\s*'active'/);
  assert.match(service, /body.trim\(\)/);
  assert.doesNotMatch(service, /media_asset_id|audio_url|storage_key/);
});

test('rooms and chat schema indexes support active membership and stable chronological message reads', async () => {
  const migration = await read('../infra/database/migrations/007_rooms_messaging_indexes.sql');
  const privateMembership = await read('../infra/database/migrations/015_private_conversation_membership_helper.sql');
  assert.match(privateMembership, /SECURITY DEFINER/);
  assert.match(privateMembership, /actor_id NOT IN \(p_student_id, p_teacher_id\)/);
  assert.match(privateMembership, /private\.has_active_teacher_student_relationship\(p_student_id, p_teacher_id\)/);
  assert.match(privateMembership, /REVOKE ALL ON FUNCTION private\.ensure_private_conversation_members/);
  assert.match(privateMembership, /GRANT EXECUTE ON FUNCTION private\.ensure_private_conversation_members/);
  assert.match(migration, /conversation_members_active_user_idx/);
  assert.match(migration, /messages_conversation_timeline_idx/);
  assert.match(migration, /classroom_memberships_room_status_idx/);
});

test('live room and communication screens bypass the design-preview gate', async () => {
  const shell = await read('../apps/mobile/components/preview-ui.tsx');
  assert.match(shell, /export function WorkspacePage/);
  for (const path of [
    '../apps/mobile/screens/student/ClassroomsScreen.tsx',
    '../apps/mobile/screens/teacher/ClassroomsScreen.tsx',
    '../apps/mobile/screens/student/CommunicationScreen.tsx',
    '../apps/mobile/screens/teacher/CommunicationScreen.tsx',
    '../apps/mobile/screens/student/TalentDiscoveryScreen.tsx',
    '../apps/mobile/screens/teacher/RecitationsScreen.tsx',
  ]) {
    const source = await read(path);
    assert.match(source, /WorkspacePage/);
    assert.doesNotMatch(source, /PreviewPage/);
  }
});

test('messaging exposes only active teaching contacts and teacher-only private chat targets', async () => {
  const service = await read('../apps/api/src/modules/messaging/messaging.service.ts');
  const controller = await read('../apps/api/src/modules/messaging/messaging.controller.ts');
  const mobileApi = await read('../apps/mobile/src/api/classrooms-messaging.ts');
  assert.match(controller, /@Get\('contacts'\)/);
  assert.match(service, /async listContacts/);
  assert.match(service, /rel\.status\s*=\s*'active'/);
  assert.match(service, /TEACHER_VERIFICATION_REQUIRED/);
  assert.match(mobileApi, /openPrivateConversation/);
  assert.match(mobileApi, /fetchMessagingContacts/);
  assert.match(mobileApi, /fetchMyPendingClassroomMembers/);
});

test('teacher classroom screen supports individual rooms only for linked students', async () => {
  const service = await read('../apps/api/src/modules/classrooms/classrooms.service.ts');
  const screen = await read('../apps/mobile/screens/teacher/ClassroomsScreen.tsx');
  assert.match(service, /INDIVIDUAL_CLASSROOM_STUDENT_REQUIRED/);
  assert.match(service, /TEACHER_STUDENT_RELATIONSHIP_REQUIRED/);
  assert.match(screen, /createIndividualClassroom/);
  assert.match(screen, /fetchMessagingContacts/);
  assert.match(screen, /fetchMyPendingClassroomMembers/);
  assert.doesNotMatch(screen, /fetchPendingClassroomMembers/);
});


test('room cards deep-link to their active conversation and chat ignores stale session responses', async () => {
  const studentRooms = await read('../apps/mobile/screens/student/ClassroomsScreen.tsx');
  const teacherRooms = await read('../apps/mobile/screens/teacher/ClassroomsScreen.tsx');
  const studentChat = await read('../apps/mobile/screens/student/CommunicationScreen.tsx');
  const teacherChat = await read('../apps/mobile/screens/teacher/CommunicationScreen.tsx');
  const navigation = await read('../apps/mobile/navigation/types.ts');
  for (const source of [studentRooms, teacherRooms]) assert.ok(source.includes("navigate('Communication', { classroomId: room.id })"));
  for (const source of [studentChat, teacherChat]) {
    assert.ok(source.includes('route.params?.classroomId'));
    assert.ok(source.includes('navigation.setParams({ classroomId: undefined })'));
    assert.ok(source.includes('sessionTokenRef.current !== requestToken'));
    assert.ok(source.includes('AppState.addEventListener'));
    assert.ok(source.includes("if (appState !== 'active') return;"));
    assert.ok(source.includes('useEffect(() => { setMessages([]); setHasOlder(false); }, [selected])'));
    assert.ok(source.includes('setTimeout(poll, 5000)'));
    assert.ok(source.includes('Math.min(30000'));
  }
  assert.ok(navigation.includes('Communication: { classroomId?: string } | undefined'));
});

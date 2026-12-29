import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('memorization approval is teacher-only, versioned, and enforced by database triggers', async () => {
  const service = await read('../apps/api/src/modules/journey/memorization.service.ts');
  const studentController = await read('../apps/api/src/modules/journey/journey.controller.ts');
  const teacherController = await read('../apps/api/src/modules/journey/teacher-memorization.controller.ts');
  const migration = await read('../infra/database/migrations/009_memorization_attempt_review.sql');
  assert.match(studentController, /@RequirePlatformRoles\('student'\)/);
  assert.match(studentController, /@Post\('stages\/:stageNumber\/attempts'\)/);
  assert.match(teacherController, /@RequirePlatformRoles\('teacher'\)/);
  assert.match(teacherController, /@Post\(':attemptId\/review'\)/);
  assert.match(service, /MEMORIZATION_ATTEMPT_NOT_ASSIGNED/);
  assert.match(service, /attempt_version !== expectedVersion/);
  assert.match(service, /private\.lock_current_actor\('student'::user_role/);
  assert.match(service, /status='completed',approved_by_teacher_id/);
  assert.match(migration, /Only the assigned active verified teacher may assess this attempt/);
  assert.match(migration, /Journey completion requires a passed attempt approved by the assigned verified teacher/);
  assert.doesNotMatch(migration, /guardian_consent/i);
});

test('student and teacher screens expose the live memorization lifecycle without enabling audio upload', async () => {
  const student = await read('../apps/mobile/screens/student/JourneyScreen.tsx');
  const teacher = await read('../apps/mobile/screens/teacher/RecitationsScreen.tsx');
  assert.match(student, /إرسال طلب تسميع مباشر للمعلم/);
  assert.match(student, /لا يتطلب هذا الطلب رفع ملف صوتي أو موافقة ولي الأمر/);
  assert.match(teacher, /محاولات الحفظ والتسميع المباشر/);
  assert.match(teacher, /اعتماد المرحلة وإكمالها/);
  assert.match(teacher, /طلب إعادة المحاولة/);
});

test('messaging uses server cursor pagination and stable idempotency keys', async () => {
  const service = await read('../apps/api/src/modules/messaging/messaging.service.ts');
  const dto = await read('../apps/api/src/modules/messaging/dto/send-message.dto.ts');
  const controller = await read('../apps/api/src/modules/messaging/messaging.controller.ts');
  const mobile = await read('../apps/mobile/src/api/classrooms-messaging.ts');
  const migration = await read('../infra/database/migrations/010_messaging_cursor_idempotency.sql');
  assert.match(controller, /@Query\('after'\)/);
  assert.match(controller, /@Query\('before'\)/);
  assert.match(service, /MESSAGE_CURSOR_CONFLICT/);
  assert.match(service, /direction==='older'/);
  assert.match(mobile, /fetchOlderChatMessages/);
  assert.match(mobile, /hasOlderChatMessages/);
  assert.match(mobile, /before/);
  assert.match(service, /INVALID_MESSAGE_CURSOR/);
  assert.match(service, /m\.created_at,m\.id/);
  assert.match(service, /idempotency_key/);
  assert.match(dto, /@IsUUID\(\)/);
  assert.match(migration, /messages_sender_idempotency_idx/);
  assert.match(migration, /messages_conversation_cursor_idx/);
  assert.match(mobile, /fetchChatMessagePage/);
  assert.match(mobile, /pendingMessageKeys/);
  assert.match(mobile, /page\.nextCursor/);
  const studentChat = await read('../apps/mobile/screens/student/CommunicationScreen.tsx');
  const teacherChat = await read('../apps/mobile/screens/teacher/CommunicationScreen.tsx');
  assert.match(studentChat, /تحميل الرسائل السابقة/);
  assert.match(teacherChat, /تحميل الرسائل السابقة/);
});

test('Quran browser consumes the API catalog only after validating all 114 verse counts', async () => {
  const screen = await read('../apps/mobile/screens/student/QuranScreen.tsx');
  assert.match(screen, /fetchQuranSurahs/);
  assert.match(screen, /remote\.length !== 114/);
  assert.match(screen, /item\.verseCount === local\.ayah_count/);
  assert.match(screen, /const quran = require\('\.\.\/\.\.\/data\/quran-uthmani\.json'\)/);
});

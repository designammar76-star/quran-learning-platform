import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('student can submit and track a private review request without a guardian-consent gate', async () => {
  const screen = await read('../apps/mobile/screens/student/TalentDiscoveryScreen.tsx');
  const controller = await read('../apps/api/src/modules/talent-reviews/talent-reviews.controller.ts');
  const service = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');

  assert.match(screen, /createTalentReviewRequest\(token\)/);
  assert.match(screen, /fetchMyTalentReviews\(token\)/);
  assert.match(screen, /لا تُشترط موافقة ولي الأمر لإنشاء طلب المراجعة أو إدخاله إلى الطابور أو بدء التقييم الفني/);
  assert.doesNotMatch(screen, /guardianConsent|guardian_consent|parentalApproval/i);
  assert.match(controller, /@Get\('me'\)\s+listMyRequests\(@CurrentAuth\(\) auth: AuthContext\)/);
  assert.match(service, /u\.auth_provider = 'supabase' AND u\.auth_subject = \$1/);
  assert.doesNotMatch(service, /guardian_consent|guardianConsent/i);
});

test('audio handling remains disabled until privacy and security controls are ready', async () => {
  const student = await read('../apps/mobile/screens/student/TalentDiscoveryScreen.tsx');
  const teacher = await read('../apps/mobile/screens/teacher/RecitationsScreen.tsx');
  const api = await read('../apps/mobile/src/api/talent-reviews.ts');

  assert.match(student, /رفع الصوت ومعالجته غير متاحين حالياً/);
  assert.match(teacher, /لا يوجد رفع أو تشغيل أو تنزيل أو تخزين للتسجيلات/);
  assert.doesNotMatch(student + teacher + api, /uploadBytes\(|storage_key|media_url|audioUrl/i);
});

test('technical assessment uses independent scores, mandatory gates, and a human decision', async () => {
  const teacher = await read('../apps/mobile/screens/teacher/RecitationsScreen.tsx');
  const service = await read('../apps/api/src/modules/talent-reviews/talent-reviews.service.ts');

  assert.match(teacher, /Math\.min\(100, current\[item\.key\] \+ 5\)/);
  assert.match(teacher, /Math\.max\(0, current\[item\.key\] - 5\)/);
  assert.match(teacher, /const gatesComplete = makharij !== null && tajweed !== null/);
  assert.match(teacher, /const canApprove = makharij === 'pass' && tajweed === 'pass'/);
  assert.match(teacher, /decision === 'technically_approved' && !canApprove/);
  assert.match(teacher, /feedback\.trim\(\)/);
  assert.match(teacher, /submitTalentReviewAssessment\(token, selected\.id/);
  assert.match(teacher, /لا تُجمع الدرجات ولا يُشتق منها قرار آلي/);
  assert.doesNotMatch(teacher, /total\s*[><=]|60\s*%|٦٠٪/);
  assert.match(service, /assessment\.gates\.makharij !== 'pass' \|\| assessment\.gates\.tajweed !== 'pass'/);
  assert.match(service, /request\.assigned_teacher_id !== teacher\.id/);
  assert.match(service, /request\.version !== expectedVersion/);
});

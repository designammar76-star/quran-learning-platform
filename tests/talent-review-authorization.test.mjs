import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('talent review authorization matrix limits student, teacher, supervisor, and admin access', async () => {
  const policy = await read('../docs/architecture/talent-review-authorization.md');

  for (const phrase of [
    'لحسابه فقط',
    'الطلبات المسندة إليه فقط',
    'لا يستطيع الوصول إلى طلب لم يُسند إليه',
    'إخفاء الأزرار في التطبيق ليس تفويضاً أمنياً',
    'لا توجد صلاحية عامة',
    'سجل تدقيق',
  ]) {
    assert.ok(policy.includes(phrase), `Missing authorization rule: ${phrase}`);
  }
});

test('talent review lifecycle documents allowed transitions and terminal withdrawal', async () => {
  const policy = await read('../docs/architecture/talent-review-authorization.md');

  for (const status of [
    'draft', 'submitted', 'assigned', 'needs_resubmission',
    'technically_approved', 'technically_rejected',
    'publication_pending', 'published', 'withdrawn',
  ]) {
    assert.ok(policy.includes(status), `Missing lifecycle status: ${status}`);
  }

  assert.match(policy, /withdrawn\s*\| لا انتقالات؛ حالة نهائية/);
  assert.match(policy, /لا توجد حالياً عتبة مجموع نهائية معتمدة/);
  assert.match(policy, /لا يجوز اعتماد technically_approved إذا فشلت أي من بوابتي المخارج أو التجويد/);
});

test('guardian consent remains mandatory for general student features while talent review uses a narrow capability', async () => {
  const policy = await read('../docs/architecture/talent-review-authorization.md');
  const guard = await read('../apps/api/src/modules/auth/platform-access.guard.ts');
  const decorator = await read('../apps/api/src/modules/auth/platform-access.decorator.ts');
  const accessTests = await read('../tests/platform-authorization.test.mjs');

  assert.match(guard, /policyMode === 'student_talent_review_request'/);
  assert.match(guard, /if \(!account\.guardian_consent_verified\)/);
  assert.match(guard, /GUARDIAN_CONSENT_REQUIRED/);
  assert.match(decorator, /AllowStudentTalentReviewRequest/);
  assert.match(policy, /student_talent_review_request/);
  assert.match(policy, /حتى إن كانت حالة الحساب `pending`/);
  assert.match(policy, /لا يجوز استخدام هذه السياسة لمسارات الصوت أو بقية ميزات الطالب/);
  assert.match(policy, /تُستخدم السياسة المحدودة حالياً في مساري الطالب/);
  assert.match(accessTests, /ordinary student features still require active account and verified guardian consent/);
  assert.match(accessTests, /scoped talent-review request capability permits pending students without guardian consent/);
});

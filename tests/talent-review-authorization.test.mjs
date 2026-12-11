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
  assert.match(policy, /لا يجوز اعتماد technically_approved إلا إذا بلغ المجموع 60\/100 على الأقل/);
  assert.match(policy, /اجتاز الطالب بوابتي المخارج والتجويد/);
});

test('the existing global guardian-consent gate is explicitly tracked as a blocker, not bypassed', async () => {
  const policy = await read('../docs/architecture/talent-review-authorization.md');
  const guard = await read('../apps/api/src/modules/auth/platform-access.guard.ts');

  assert.match(guard, /if \(!account\.guardian_consent_verified\)/);
  assert.match(guard, /GUARDIAN_CONSENT_REQUIRED/);
  assert.match(policy, /تعارض قائم يجب حله قبل إنشاء نقاط API/);
  assert.match(policy, /لا يجوز الالتفاف على الحارس أو تعطيل شرط الموافقة لكل ميزات الطلاب/);
  assert.match(policy, /أي استثناء مستقبلي يجب أن يكون محدوداً بمسارات المراجعة/);
});

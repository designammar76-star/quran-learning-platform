import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('talent discovery enforces the 60 percent threshold and mandatory recitation gates', async () => {
  const spec = await read('../docs/product/talent-discovery.md');
  const screen = await read('../apps/mobile/screens/student/TalentDiscoveryScreen.tsx');

  assert.match(spec, /الحد الأدنى للنتيجة الفنية الإجمالية: 60 من 100/);
  assert.match(spec, /سلامة مخارج الحروف شرط إلزامي مستقل/);
  assert.match(spec, /صحة أساسيات التجويد شرط إلزامي مستقل/);
  assert.match(spec, /القرار الفني النهائي بشري حصراً/);
  assert.match(screen, /٦٠٪/);
  assert.match(screen, /شرطان إلزاميان لا يمكن تجاوزهما/);
});

test('guardian approval is not a prerequisite for review submission or technical acceptance', async () => {
  const spec = await read('../docs/product/talent-discovery.md');
  const student = await read('../apps/mobile/screens/student/TalentDiscoveryScreen.tsx');
  const teacher = await read('../apps/mobile/screens/teacher/RecitationsScreen.tsx');

  assert.match(spec, /لا يتطلب موافقة ولي الأمر كشرط منتج لقبول الطلب/);
  assert.match(spec, /دون اشتراط موافقة ولي الأمر لقبول الطلب/);
  assert.match(student, /لا تُشترط موافقة ولي الأمر لقبول الطلب أو بدء التقييم الفني/);
  assert.match(teacher, /لا تُشترط موافقة ولي الأمر لقبول الطلب أو بدء التقييم الفني/);
});

test('public publishing is separate from private review and remains unavailable in preview', async () => {
  const spec = await read('../docs/product/talent-discovery.md');
  const screen = await read('../apps/mobile/screens/student/TalentDiscoveryScreen.tsx');
  const app = await read('../apps/mobile/App.tsx');

  // Accept the optional Markdown bold markers following the policy label.
  assert.match(spec, /النشر العام:\*{0,2}\s*قرار مستقل لاحق عن القبول الفني/);
  assert.match(spec, /التسجيلات خاصة افتراضياً/);
  assert.match(screen, /رفع التسجيل غير مفعّل بعد/);
  assert.match(screen, /قرار النشر منفصل عن قبول التلاوة/);
  assert.match(app, /TalentDiscovery/);
});

test('teacher review preview enforces score bounds, mandatory gates, and manual decisions', async () => {
  const teacher = await read('../apps/mobile/screens/teacher/RecitationsScreen.tsx');

  assert.match(teacher, /Math\.max\(0, Math\.min\(max, current\[key\] \+ delta\)\)/);
  assert.match(teacher, /total >= 60 && makharij === 'pass' && tajweed === 'pass'/);
  assert.match(teacher, /decision === 'technically_approved' && !eligible/);
  assert.match(teacher, /feedback\.trim\(\)\.length >= 8/);
  assert.match(teacher, /setSavedDecision\(decision\)/);
  assert.match(teacher, /لا توجد ملفات صوتية أو تسجيل أو تشغيل أو تنزيل أو رفع إلى خادم/);
  assert.doesNotMatch(teacher, /fetch\(|supabase\.|uploadBytes\(/);
  const student = await read('../apps/mobile/screens/student/TalentDiscoveryScreen.tsx');
  assert.match(student, /تقرير مراجعة توضيحي/);
  assert.match(student, /٧٤ \/ ١٠٠/);
  assert.match(student, /هذا مثال افتراضي فقط/);
  assert.match(student, /تجاوز ٦٠ نقطة لا يعني القبول الفني/);

});

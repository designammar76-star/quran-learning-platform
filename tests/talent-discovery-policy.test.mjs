import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('talent discovery requires the 60 percent threshold and mandatory recitation gates', async () => {
  const spec = await read('../docs/product/talent-discovery.md');
  const screen = await read('../apps/mobile/screens/student/TalentDiscoveryScreen.tsx');

  assert.match(spec, /60 من 100/);
  assert.match(spec, /سلامة مخارج الحروف شرط إلزامي/);
  assert.match(spec, /صحة أساسيات التجويد شرط إلزامي/);
  assert.match(spec, /القرار النهائي بشري حصراً/);
  assert.match(screen, /٦٠٪/);
  assert.match(screen, /شرطان إلزاميان لا يمكن تجاوزهما/);
});

test('talent recordings remain unavailable in preview until child-safety controls exist', async () => {
  const spec = await read('../docs/product/talent-discovery.md');
  const screen = await read('../apps/mobile/screens/student/TalentDiscoveryScreen.tsx');
  const app = await read('../apps/mobile/App.tsx');

  assert.match(spec, /لا يوجد تسجيل أو رفع أو تخزين صوت/);
  assert.match(spec, /موافقة ولي الأمر على معالجة التسجيل منفصلة عن موافقته على النشر/);
  assert.match(screen, /رفع التسجيل غير مفعّل بعد/);
  assert.match(screen, /تسجيل تلاوتي — قريباً/);
  assert.match(app, /TalentDiscovery/);
});

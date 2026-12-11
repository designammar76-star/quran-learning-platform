import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('mobile talent-review API uses authenticated student and teacher routes', async () => {
  const api = await read('../apps/mobile/src/api/talent-reviews.ts');
  assert.match(api, /\/talent-reviews\/me/);
  assert.match(api, /\/teacher\/talent-reviews\/assigned/);
  assert.match(api, /\/assessment/);
  assert.match(api, /Authorization: 'Bearer ' \+ token/);
  assert.match(api, /AbortController/);
  assert.match(api, /TALENT_REVIEW_RESPONSE_INVALID/);
});

test('student screen creates and lists real requests without activating audio upload', async () => {
  const screen = await read('../apps/mobile/screens/student/TalentDiscoveryScreen.tsx');
  assert.match(screen, /createTalentReviewRequest/);
  assert.match(screen, /fetchMyTalentReviews/);
  assert.match(screen, /لا تُشترط موافقة ولي الأمر/);
  assert.match(screen, /رفع الصوت ومعالجته غير متاحين حالياً/);
  assert.doesNotMatch(screen, /٦٠٪|60%|audio_url|storage_key/);
});

test('teacher screen loads assigned work and persists manual gate-based decisions', async () => {
  const screen = await read('../apps/mobile/screens/teacher/RecitationsScreen.tsx');
  assert.match(screen, /fetchAssignedTalentReviews/);
  assert.match(screen, /submitTalentReviewAssessment/);
  assert.match(screen, /expectedVersion: selected\.version/);
  assert.match(screen, /makharij === 'pass' && tajweed === 'pass'/);
  assert.match(screen, /لا يوجد مجموع نهائي أو عتبة رقمية معتمدة/);
  assert.doesNotMatch(screen, /٦٠|60|queue = \[/);
});

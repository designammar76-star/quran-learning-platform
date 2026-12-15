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

test('talent-review API keeps the request timeout active through response-body parsing', async () => {
  const api = await read('../apps/mobile/src/api/talent-reviews.ts');
  const endpointAt = api.indexOf('const url = endpoint(path)');
  const tryAt = api.indexOf('try {', endpointAt);
  const parseAt = api.indexOf('await response.json()', tryAt);
  const clearAt = api.indexOf('clearTimeout(timeout)', parseAt);
  assert.ok(endpointAt >= 0 && tryAt > endpointAt, 'runtime configuration must be validated before network error handling');
  assert.ok(parseAt > tryAt && clearAt > parseAt, 'timeout must cover response-body parsing');
  assert.match(api, /controller\.signal\.aborted \? 'PLATFORM_API_TIMEOUT' : 'PLATFORM_API_UNAVAILABLE'/);
});

test('talent-review client rejects non-finite, out-of-range, or incomplete assessment data', async () => {
  const api = await read('../apps/mobile/src/api/talent-reviews.ts');
  assert.match(api, /!Number\.isFinite\(score\) \|\| score < 0 \|\| score > 100/);
  assert.match(api, /typeof value\.createdAt !== 'string' \|\| !value\.createdAt/);
  assert.match(api, /TALENT_REVIEW_ASSESSMENT_INVALID/);
});

test('student screen creates and lists real requests without activating audio upload', async () => {
  const screen = await read('../apps/mobile/screens/student/TalentDiscoveryScreen.tsx');
  assert.match(screen, /createTalentReviewRequest/);
  assert.match(screen, /fetchMyTalentReviews/);
  assert.match(screen, /لا تُشترط موافقة ولي الأمر/);
  assert.match(screen, /رفع الصوت ومعالجته غير متاحين حالياً/);
  assert.doesNotMatch(screen, /٦٠٪|60%|audio_url|storage_key/);
});

test('student and teacher worklists clear stale child records on session changes and avoid false empty states on errors', async () => {
  const student = await read('../apps/mobile/screens/student/TalentDiscoveryScreen.tsx');
  const teacher = await read('../apps/mobile/screens/teacher/RecitationsScreen.tsx');
  assert.match(student, /useEffect\(\(\) => \{ setRequests\(\[\]\); setLoading\(true\); void refresh\(\); \}, \[refresh\]\)/);
  assert.ok(teacher.includes("useEffect(() => { setRequests([]); setSelectedId(null); setMemorizationAttempts([]); setSelectedAttemptId(null); setMemorizationFeedback(''); setLoading(true); void refresh(); }, [refresh]);"));
  assert.match(student, /requests\.length === 0 && !loading && !error/);
  assert.match(teacher, /!loading && requests\.length === 0 && !error/);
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

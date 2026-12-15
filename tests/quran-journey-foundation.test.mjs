import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('Quran catalog migration seeds 114 surahs and the canonical 114-stage sequence', async () => {
  const migration = await read('../infra/database/migrations/008_quran_catalog_and_journey_seed.sql');
  const metadata = JSON.parse(await read('../apps/mobile/data/quran-surahs.json'));
  const stages = JSON.parse(await read('../infra/database/seeds/journey-stage-map.json'));
  assert.equal(metadata.length, 114);
  assert.equal(stages.length, 114);
  assert.match(migration, /INSERT INTO quran_surahs/);
  assert.match(migration, /INSERT INTO journey_stages/);
  assert.match(migration, /ON CONFLICT \(stage_number\) DO UPDATE/);
  assert.ok(migration.includes('(1, 1)') && migration.includes('(2, 114)') && migration.includes('(114, 2)'));
  assert.match(migration, /tanzil-metadata-snapshot/);
});

test('Quran catalog and journey controllers enforce platform roles and server-owned state transitions', async () => {
  const quran = await read('../apps/api/src/modules/quran/quran.controller.ts');
  const journey = await read('../apps/api/src/modules/journey/journey.controller.ts');
  const service = await read('../apps/api/src/modules/journey/journey.service.ts');
  assert.match(quran, /@RequirePlatformRoles\('student', 'teacher'\)/);
  assert.match(quran, /@Get\('surahs'\)/);
  assert.match(journey, /@RequirePlatformRoles\('student'\)/);
  assert.match(journey, /@Get\('me'\)/);
  assert.match(journey, /@Post\('stages\/:stageNumber\/start'\)/);
  assert.match(journey, /@Post\\('stages\\/:stageNumber\\/attempts'\\)/);
  assert.match(service, /PREVIOUS_JOURNEY_STAGE_NOT_COMPLETED/);
  assert.match(service, /status IN \\('available','in_progress','needs_revision'\\)/);
  assert.doesNotMatch(service, /SET status = 'completed'/);
});

test('student journey screen renders real server progress rather than placeholder records', async () => {
  const screen = await read('../apps/mobile/screens/student/JourneyScreen.tsx');
  assert.match(screen, /fetchStudentJourney/);
  assert.match(screen, /startJourneyStage/);
  assert.match(screen, /journey\?\.stages\.length[\s\S]*journey\.stages\.map/);
  assert.doesNotMatch(screen, /const stages = \[/);
});

test('Quran reading progress uses an account-specific key', async () => {
  const helper = await read('../apps/mobile/utils/quran-reading-progress.js');
  const screen = await read('../apps/mobile/screens/student/QuranScreen.tsx');
  assert.match(helper, /getQuranReadingProgressStorageKey/);
  assert.match(screen, /getQuranReadingProgressStorageKey\(session\?\.user\.id\)/);
  assert.match(screen, /AsyncStorage\.getItem\(progressStorageKey\)/);
  assert.match(screen, /AsyncStorage\.setItem\(progressStorageKey/);
  assert.doesNotMatch(screen, /AsyncStorage\.getItem\(QURAN_READING_PROGRESS_STORAGE_KEY\)/);
});

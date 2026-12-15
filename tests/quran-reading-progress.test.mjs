import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const {
  QURAN_READING_PROGRESS_STORAGE_KEY,
  createReadingProgressRecord,
  getQuranReadingProgressStorageKey,
  parseReadingProgressRecord,
} = require('../apps/mobile/utils/quran-reading-progress.js');

test('reading progress records preserve a valid surah, page, verse, and timestamp', () => {
  const progress = createReadingProgressRecord(
    { surahNumber: 2, pageNumber: 3, verseKey: '2:5' },
    new Date('2026-12-11T08:30:00.000Z'),
  );

  assert.deepEqual(progress, {
    version: 1,
    surahNumber: 2,
    pageNumber: 3,
    verseKey: '2:5',
    updatedAt: '2026-12-11T08:30:00.000Z',
  });
  assert.equal(QURAN_READING_PROGRESS_STORAGE_KEY, '@hifzroom/quran-reading-progress/v1');
});

test('reading progress rejects invalid locations and malformed timestamps', () => {
  assert.equal(createReadingProgressRecord({ surahNumber: 0, pageNumber: 1, verseKey: '0:1' }), null);
  assert.equal(createReadingProgressRecord({ surahNumber: 115, pageNumber: 1, verseKey: '115:1' }), null);
  assert.equal(createReadingProgressRecord({ surahNumber: 1, pageNumber: 605, verseKey: '1:1' }), null);
  assert.equal(createReadingProgressRecord({ surahNumber: 2, pageNumber: 1, verseKey: '1:1' }), null);
  assert.equal(createReadingProgressRecord({ surahNumber: 2, pageNumber: 1, verseKey: '2:287' }), null);
  assert.equal(createReadingProgressRecord({ surahNumber: 2, pageNumber: 1, verseKey: '2:1' }, 'not-a-date'), null);
});

test('reading progress parser fails closed on malformed, incompatible, or corrupted values', () => {
  assert.equal(parseReadingProgressRecord(null), null);
  assert.equal(parseReadingProgressRecord('{broken'), null);
  assert.equal(parseReadingProgressRecord(JSON.stringify({ version: 2 })), null);
  assert.equal(parseReadingProgressRecord(JSON.stringify({
    version: 1,
    surahNumber: 1,
    pageNumber: 1,
    verseKey: '2:1',
    updatedAt: '2026-12-11T08:30:00.000Z',
  })), null);
  assert.equal(parseReadingProgressRecord(JSON.stringify({
    version: 1,
    surahNumber: 1,
    pageNumber: 1,
    verseKey: '1:1',
    updatedAt: 'yesterday',
  })), null);
});

test('reading progress parser restores a validated record without changing its values', () => {
  const record = createReadingProgressRecord(
    { surahNumber: 114, pageNumber: 604, verseKey: '114:6' },
    new Date('2026-12-11T08:30:00.000Z'),
  );

  assert.ok(record, 'the validator must accept three-digit surah numbers');
  assert.deepEqual(parseReadingProgressRecord(JSON.stringify(record)), record);
});

test('Quran reader hydrates saved progress before writing and exposes a continue-reading action', async () => {
  const reader = await readFile(new URL('../apps/mobile/screens/student/QuranScreen.tsx', import.meta.url), 'utf8');
  assert.match(reader, /AsyncStorage\.getItem\(progressStorageKey\)/);
  assert.match(reader, /readingProgressReadyForKey !== progressStorageKey/);
  assert.match(reader, /getQuranReadingProgressStorageKey\(session\?\.user\.id\)/);
  assert.match(reader, /setReadingProgressReady\(true\)/);
  assert.match(reader, /if \(!progressStorageKey \|\| !readingProgressReady \|\| readingProgressReadyForKey !== progressStorageKey/);
  assert.match(reader, /AsyncStorage\.setItem\(/);
  assert.match(reader, /متابعة القراءة/);
  assert.match(reader, /onPress=\{continueReading\}/);
});


test('reading progress storage keys are isolated by authenticated account', () => {
  const first = getQuranReadingProgressStorageKey('student-a');
  const second = getQuranReadingProgressStorageKey('student-b');
  assert.ok(first && second);
  assert.notEqual(first, second);
  assert.equal(getQuranReadingProgressStorageKey(null), null);
  assert.equal(getQuranReadingProgressStorageKey('  '), null);
});

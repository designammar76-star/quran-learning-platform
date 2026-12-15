import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const dataDirectory = new URL('../apps/mobile/data/', import.meta.url);
const quran = JSON.parse(await readFile(new URL('quran-uthmani.json', dataDirectory), 'utf8'));
const surahs = JSON.parse(await readFile(new URL('quran-surahs.json', dataDirectory), 'utf8'));
const pages = JSON.parse(await readFile(new URL('quran-pages.json', dataDirectory), 'utf8'));
const juzData = JSON.parse(await readFile(new URL('quran-juz.json', dataDirectory), 'utf8'));
const hizbData = JSON.parse(await readFile(new URL('quran-hizb.json', dataDirectory), 'utf8'));
const manzilData = JSON.parse(await readFile(new URL('quran-manzil.json', dataDirectory), 'utf8'));
const sajdaData = JSON.parse(await readFile(new URL('quran-sajda.json', dataDirectory), 'utf8'));
const hizbQuarterData = JSON.parse(await readFile(new URL('quran-hizb-quarter.json', dataDirectory), 'utf8'));
const rukuData = JSON.parse(await readFile(new URL('quran-ruku.json', dataDirectory), 'utf8'));

test('Quran corpus contains the complete 114-surah, 6,236-ayah structure', () => {
  assert.equal(surahs.length, 114);
  assert.equal(quran.ayahs.length, 6236);
  assert.equal(surahs.reduce((total, surah) => total + surah.ayah_count, 0), 6236);
  assert.deepEqual(surahs.map((surah) => surah.number), Array.from({ length: 114 }, (_, index) => index + 1));
});

test('every surah has its canonical ayah count and every verse key is unique', () => {
  const counts = new Map();
  const verseKeys = new Set();

  for (const ayah of quran.ayahs) {
    assert.match(ayah.verse_key, /^\d{1,3}:\d{1,3}$/);
    assert.equal(typeof ayah.text, 'string');
    assert.ok(ayah.text.trim().length > 0);
    assert.ok(!verseKeys.has(ayah.verse_key), `duplicate verse key: ${ayah.verse_key}`);
    verseKeys.add(ayah.verse_key);

    const surahNumber = Number(ayah.verse_key.split(':')[0]);
    counts.set(surahNumber, (counts.get(surahNumber) ?? 0) + 1);
  }

  for (const surah of surahs) {
    assert.equal(counts.get(surah.number), surah.ayah_count, `wrong ayah count for surah ${surah.number}`);
  }

  assert.equal(verseKeys.size, 6236);
  assert.equal(quran.ayahs[0].verse_key, '1:1');
  assert.equal(quran.ayahs.at(-1).verse_key, '114:6');
});

test('reader is wired to local Quran data and retains source attribution', async () => {
  const reader = await readFile(new URL('../apps/mobile/screens/student/QuranScreen.tsx', import.meta.url), 'utf8');
  const notice = await readFile(new URL('../apps/mobile/data/QURAN-DATA-SOURCES.md', import.meta.url), 'utf8');

  assert.match(reader, /quran-uthmani\.json/);
  assert.match(reader, /quran-surahs\.json/);
  assert.match(reader, /https:\/\/tanzil\.net/);
  assert.match(notice, /Tanzil Quran Text/);
  assert.match(notice, /CC BY 3\.0/);
  assert.match(reader, /const BASMALA_TEXT = quran\.ayahs\[0\]\.text/);
  assert.match(reader, /const beginsSurah = ayahNumber === 1 && surahNumber !== 1/);
  assert.match(reader, /surahNumber !== 9/);
});

test('Madinah Mushaf mapping contains 604 ordered, valid page boundaries', () => {
  assert.equal(pages.length, 604);
  assert.deepEqual(pages.map((item) => item.page), Array.from({ length: 604 }, (_, index) => index + 1));
  assert.deepEqual(pages[0], { page: 1, sura: 1, aya: 1 });
  assert.equal(pages.at(-1).page, 604);

  const surahCounts = new Map(surahs.map((surah) => [surah.number, surah.ayah_count]));
  const offsets = new Map();
  let offset = 0;
  for (const surah of surahs) {
    offsets.set(surah.number, offset);
    offset += surah.ayah_count;
  }

  const indexes = pages.map((item) => {
    assert.ok(surahCounts.has(item.sura));
    assert.ok(item.aya >= 1 && item.aya <= surahCounts.get(item.sura));
    return offsets.get(item.sura) + item.aya - 1;
  });

  assert.equal(indexes[0], 0);
  assert.ok(indexes.every((value, index) => index === 0 || value > indexes[index - 1]));

  // Every page must form one contiguous, non-overlapping slice of the canonical ayah array.
  assert.equal(indexes.at(-1) < quran.ayahs.length, true);
  let coveredAyahs = 0;
  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    const start = indexes[pageIndex];
    const end = pageIndex + 1 < indexes.length ? indexes[pageIndex + 1] : quran.ayahs.length;
    assert.ok(end > start, `page ${pageIndex + 1} must contain at least one ayah`);
    assert.equal(quran.ayahs[start].verse_key, `${pages[pageIndex].sura}:${pages[pageIndex].aya}`);
    coveredAyahs += end - start;
  }
  assert.equal(coveredAyahs, quran.ayahs.length, 'all canonical ayahs must belong to exactly one page');

  for (const surah of surahs) {
    const firstAyahIndex = offsets.get(surah.number);
    const containingPageIndex = indexes.findIndex((start, pageIndex) => {
      const end = pageIndex + 1 < indexes.length ? indexes[pageIndex + 1] : quran.ayahs.length;
      return firstAyahIndex >= start && firstAyahIndex < end;
    });
    assert.equal(containingPageIndex + 1, surah.page_start, `incorrect starting page for surah ${surah.number}`);
  }
});

test('reader uses the verified page map and supports page navigation', async () => {
  const reader = await readFile(new URL('../apps/mobile/screens/student/QuranScreen.tsx', import.meta.url), 'utf8');
  const notice = await readFile(new URL('../apps/mobile/data/QURAN-DATA-SOURCES.md', import.meta.url), 'utf8');

  assert.match(reader, /quran-pages[.]json/);
  assert.match(reader, /mushafPages/);
  assert.match(reader, /goToAdjacentPage/);
  assert.match(reader, /٠-٩۰-۹/);
  assert.ok(reader.includes("codePoint >= 0x06f0"));
  assert.ok(reader.includes("codePoint - 0x06f0"));
  assert.ok(reader.includes("codePoint - 0x0660"));
  assert.ok(reader.includes("/^\\d{1,3}$/"));
  assert.ok(reader.includes("quran-juz.json"));
  assert.ok(reader.includes("openJuz"));
  assert.match(reader, /التصفح حسب الجزء/);
  assert.match(reader, /الصفحة التالية/);
  assert.match(reader, /الصفحة السابقة/);
  assert.match(notice, /604 ordered page starts/);
});


test('Tanzil juz boundaries contain 30 ordered, valid Quran positions', () => {
  assert.equal(juzData.source, 'Tanzil Quran Metadata v1.0');
  assert.equal(juzData.license, 'CC BY 3.0');
  assert.equal(juzData.juz.length, 30);
  assert.deepEqual(juzData.juz.map((item) => item.juz), Array.from({ length: 30 }, (_, index) => index + 1));

  const verseIndexes = new Map(quran.ayahs.map((ayah, index) => [ayah.verse_key, index]));
  const indexes = juzData.juz.map((item) => {
    assert.equal(item.verse_key, `${item.sura}:${item.aya}`);
    assert.ok(verseIndexes.has(item.verse_key), `unknown juz boundary: ${item.verse_key}`);
    return verseIndexes.get(item.verse_key);
  });
  assert.equal(indexes[0], 0);
  assert.ok(indexes.every((value, index) => index === 0 || value > indexes[index - 1]));
  assert.equal(juzData.juz.at(-1).verse_key, '78:1');
});

test('reader maps each selected juz boundary to a valid mushaf page', async () => {
  const reader = await readFile(new URL('../apps/mobile/screens/student/QuranScreen.tsx', import.meta.url), 'utf8');
  assert.match(reader, /const juzBoundaries = .*quran-juz\.json/);
  assert.match(reader, /targetAyahIndex >= start && targetAyahIndex <= end/);
  assert.match(reader, /setSelectedPageNumber\(targetPage\.page\)/);
});


test('Tanzil hizb, manzil, and sajda metadata have complete valid boundaries', () => {
  const verseIndexes = new Map(quran.ayahs.map((ayah, index) => [ayah.verse_key, index]));
  const validateOrdered = (items, label) => {
    const indexes = items.map((item) => {
      assert.equal(item.verse_key, `${item.sura}:${item.aya}`);
      assert.ok(verseIndexes.has(item.verse_key), `unknown ${label} boundary: ${item.verse_key}`);
      return verseIndexes.get(item.verse_key);
    });
    assert.ok(indexes.every((value, index) => index === 0 || value > indexes[index - 1]), `${label} boundaries must be ordered`);
  };

  assert.equal(hizbData.hizbs.length, 60);
  assert.deepEqual(hizbData.hizbs.map((item) => item.hizb), Array.from({ length: 60 }, (_, index) => index + 1));
  assert.equal(hizbData.hizbs[0].verse_key, '1:1');
  validateOrdered(hizbData.hizbs, 'hizb');

  assert.equal(manzilData.manzils.length, 7);
  assert.deepEqual(manzilData.manzils.map((item) => item.index), Array.from({ length: 7 }, (_, index) => index + 1));
  validateOrdered(manzilData.manzils, 'manzil');

  assert.equal(sajdaData.sajdas.length, 15);
  assert.ok(sajdaData.sajdas.every((item) => ['recommended', 'obligatory'].includes(item.type)));
  validateOrdered(sajdaData.sajdas, 'sajda');
});

test('reader exposes verified hizb, manzil, and sajda navigation', async () => {
  const reader = await readFile(new URL('../apps/mobile/screens/student/QuranScreen.tsx', import.meta.url), 'utf8');
  assert.match(reader, /quran-hizb\.json/);
  assert.match(reader, /quran-manzil\.json/);
  assert.match(reader, /quran-sajda\.json/);
  assert.match(reader, /openReadingBoundary/);
  assert.match(reader, /sajdaMarkers\.has\(ayah\.verse_key\)/);
});


test('Tanzil hizb-quarter and ruku metadata contain all 240 and 556 ordered boundaries', () => {
  const verseIndexes = new Map(quran.ayahs.map((ayah, index) => [ayah.verse_key, index]));
  const validate = (items, expectedCount, label) => {
    assert.equal(items.length, expectedCount, `${label} count`);
    assert.deepEqual(items.map((item) => item.index), Array.from({ length: expectedCount }, (_, index) => index + 1));
    const indexes = items.map((item) => {
      assert.equal(item.verse_key, `${item.sura}:${item.aya}`);
      assert.ok(verseIndexes.has(item.verse_key), `unknown ${label} boundary: ${item.verse_key}`);
      return verseIndexes.get(item.verse_key);
    });
    assert.equal(indexes[0], 0);
    assert.ok(indexes.every((value, index) => index === 0 || value > indexes[index - 1]), `${label} boundaries must be strictly ordered`);
  };

  assert.equal(hizbQuarterData.source, 'Tanzil Quran Metadata v1.0');
  assert.equal(hizbQuarterData.license, 'CC BY 3.0');
  validate(hizbQuarterData.quarters, 240, 'hizb quarter');
  validate(rukuData.rukus, 556, 'ruku');
  assert.equal(hizbQuarterData.quarters.at(-1).verse_key, '100:9');
  assert.equal(rukuData.rukus.at(-1).verse_key, '114:1');
});

test('reader exposes hizb-quarter and ruku navigation using canonical verse boundaries', async () => {
  const reader = await readFile(new URL('../apps/mobile/screens/student/QuranScreen.tsx', import.meta.url), 'utf8');
  assert.match(reader, /quran-hizb-quarter\.json/);
  assert.match(reader, /quran-ruku\.json/);
  assert.match(reader, /التصفح حسب ربع الحزب/);
  assert.match(reader, /التصفح حسب الركوع/);
  assert.match(reader, /onPress=\{\(\) => openReadingBoundary\(item\)\}/);
});


test('reader preserves and visibly highlights the exact selected Quran boundary', async () => {
  const reader = await readFile(new URL('../apps/mobile/screens/student/QuranScreen.tsx', import.meta.url), 'utf8');
  assert.match(reader, /selectedBoundaryVerseKey/);
  assert.match(reader, /setSelectedBoundaryVerseKey\(boundary\.verse_key\)/);
  assert.match(reader, /ayah\.verse_key === selectedBoundaryVerseKey && styles\.ayahBlockTarget/);
  assert.match(reader, /موضع البداية المحدد/);
  assert.ok(reader.includes("selectedBoundaryAyah.verse_key.split(':')"));
  assert.match(reader, /setSelectedBoundaryVerseKey\(null\)/);
  assert.match(reader, /import type \{ ComponentRef \} from 'react'/);
  assert.match(reader, /useRef<ComponentRef<typeof ScrollView> \| null>\(null\)/);
  assert.match(reader, /scrollViewRef\.current\?\.scrollTo/);
  assert.match(reader, /onLayout=\{\(event\) => setReaderContentY\(event\.nativeEvent\.layout\.y\)\}/);
  assert.match(reader, /onLayout=\{\(event\) => setAyahListY\(event\.nativeEvent\.layout\.y\)\}/);
  assert.match(reader, /setSelectedBoundaryAyahY\(event\.nativeEvent\.layout\.y\)/);
  assert.match(reader, /readerContentY \+ ayahListY \+ selectedBoundaryAyahY/);
});


test('large Quran navigation indexes are collapsed and mounted on demand', async () => {
  const reader = await readFile(new URL('../apps/mobile/screens/student/QuranScreen.tsx', import.meta.url), 'utf8');
  assert.match(reader, /activeBrowseSection, setActiveBrowseSection/);
  for (const section of ['juz', 'hizb', 'quarter', 'ruku', 'manzil']) {
    assert.match(reader, new RegExp(`activeBrowseSection === '${section}'`));
  }
  assert.equal((reader.match(/accessibilityState=\{\{ expanded: activeBrowseSection ===/g) ?? []).length, 5);
  assert.equal((reader.match(/\? <View style=\{styles\.juzGrid\}>/g) ?? []).length, 5);
});


test('Quran surah search normalizes Arabic diacritics, alef variants, and Arabic digits', async () => {
  const reader = await readFile(new URL('../apps/mobile/screens/student/QuranScreen.tsx', import.meta.url), 'utf8');
  const slash = String.fromCharCode(92);
  assert.ok(reader.includes('function normalizeArabicSearchText(value: string): string'));
  assert.ok(reader.includes(".normalize('NFKD')"));
  assert.ok(reader.includes(slash + 'u064B-'));
  assert.ok(reader.includes(slash + 'u0640'));
  assert.ok(reader.includes(slash + 's+'));
  assert.ok(reader.includes('[أإآٱ]'));
  assert.ok(reader.includes('normalizeArabicSearchText(surah.name_arabic).includes(normalizedQuery)'));
  assert.ok(reader.includes('const normalizedQuery = normalizeArabicSearchText(query)'));
  assert.ok(reader.includes('function normalizeSearchDigits(value: string): string'));
});

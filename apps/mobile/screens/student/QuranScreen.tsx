import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../../src/auth/auth-provider';
import { fetchQuranSurahs } from '../../src/api/quran-journey';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { AppIcon } from '../../components/app-icon';
import type { StudentTabParamList } from '../../navigation/types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getQuranReadingProgressStorageKey,
  createReadingProgressRecord,
  parseReadingProgressRecord,
} from '../../utils/quran-reading-progress';

type RevelationType = 'Meccan' | 'Medinan';

type Surah = {
  number: number;
  name_arabic: string;
  name_english: string;
  name_transliteration: string;
  ayah_count: number;
  revelation_type: RevelationType;
  revelation_order: number;
  ruku_count: number;
  juz_start: number;
  page_start: number;
};

type Ayah = {
  verse_key: string;
  text: string;
};

type QuranDataset = {
  source: string;
  ayahs: Ayah[];
};

const surahs = require('../../data/quran-surahs.json') as Surah[];
const quran = require('../../data/quran-uthmani.json') as QuranDataset;
const BASMALA_TEXT = quran.ayahs[0].text;

type PageBoundary = { page: number; sura: number; aya: number };
type JuzBoundary = { juz: number; sura: number; aya: number; verse_key: string };
type ReadingBoundary = { sura: number; aya: number; verse_key: string };
type SajdaMarker = ReadingBoundary & { type: 'recommended' | 'obligatory' };

const pageBoundaries = require('../../data/quran-pages.json') as PageBoundary[];
const juzBoundaries = (require('../../data/quran-juz.json') as { juz: JuzBoundary[] }).juz;
const hizbBoundaries = (require('../../data/quran-hizb.json') as { hizbs: (ReadingBoundary & { hizb: number })[] }).hizbs;
const hizbQuarterBoundaries = (require('../../data/quran-hizb-quarter.json') as { quarters: (ReadingBoundary & { index: number })[] }).quarters;
const rukuBoundaries = (require('../../data/quran-ruku.json') as { rukus: (ReadingBoundary & { index: number })[] }).rukus;
const manzilBoundaries = (require('../../data/quran-manzil.json') as { manzils: (ReadingBoundary & { index: number })[] }).manzils;
const sajdaMarkers = new Set((require('../../data/quran-sajda.json') as { sajdas: SajdaMarker[] }).sajdas.map((item) => item.verse_key));
const ayahIndexByKey = new Map<string, number>();
quran.ayahs.forEach((ayah, index) => {
  ayahIndexByKey.set(ayah.verse_key, index);
});
const mushafPages = pageBoundaries.map((boundary, index) => {
  const startIndex = ayahIndexByKey.get(`${boundary.sura}:${boundary.aya}`);
  const nextBoundary = pageBoundaries[index + 1];
  const nextIndex = nextBoundary
    ? ayahIndexByKey.get(`${nextBoundary.sura}:${nextBoundary.aya}`)
    : quran.ayahs.length;

  if (startIndex === undefined || nextIndex === undefined || nextIndex <= startIndex) {
    throw new Error(`Invalid Madinah Mushaf page boundary at page ${boundary.page}`);
  }

  return {
    page: boundary.page,
    startVerseKey: quran.ayahs[startIndex].verse_key,
    endVerseKey: quran.ayahs[nextIndex - 1].verse_key,
    ayahs: quran.ayahs.slice(startIndex, nextIndex),
  };
});

type SurahFilter = 'all' | RevelationType;

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

function toArabicDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (digit) => ARABIC_DIGITS[Number(digit)]);
}

function normalizeSearchDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (digit) => {
    const codePoint = digit.charCodeAt(0);
    return String(codePoint >= 0x06f0 ? codePoint - 0x06f0 : codePoint - 0x0660);
  });
}

function normalizeArabicSearchText(value: string): string {
  return normalizeSearchDigits(value.trim())
    .normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/\u0640/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase();
}

const COLORS = {
  white: '#FFFFFF',
  deep: '#064C40',
  emerald: '#087C68',
  bright: '#20A88A',
  gold: '#D5A943',
  cream: '#FFF9EC',
  paper: '#FFFFFF',
  mint: '#EAF5F1',
  text: '#173A32',
  muted: '#75847E',
  border: '#E2ECE7',
};

export default function StudentQuranScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<StudentTabParamList>>();
  const { session } = useAuth();
  const progressStorageKey = getQuranReadingProgressStorageKey(session?.user.id);
  const [catalogSurahs, setCatalogSurahs] = useState<Surah[]>(surahs);
  useEffect(() => {
    let active = true;
    setCatalogSurahs(surahs);
    const token = session?.access_token;
    if (!token) return () => { active = false; };
    void fetchQuranSurahs(token).then(remote => {
      if (!active || remote.length !== 114) return;
      const byNumber = new Map(remote.map(item => [item.number, item]));
      const consistent = surahs.every(local => {
        const item = byNumber.get(local.number);
        return item && item.verseCount === local.ayah_count;
      });
      if (!consistent) return;
      setCatalogSurahs(surahs.map(local => {
        const item = byNumber.get(local.number);
        return item ? { ...local, name_arabic: item.arabicName, ayah_count: item.verseCount } : local;
      }));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [session?.access_token]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SurahFilter>('all');
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number | null>(null);
  const [selectedPageNumber, setSelectedPageNumber] = useState<number | null>(null);
  const [pageJumpValue, setPageJumpValue] = useState('');
  const [pageJumpError, setPageJumpError] = useState(false);
  const [selectedBoundaryVerseKey, setSelectedBoundaryVerseKey] = useState<string | null>(null);
  const [activeBrowseSection, setActiveBrowseSection] = useState<'juz' | 'hizb' | 'quarter' | 'ruku' | 'manzil' | null>('juz');
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const [readerContentY, setReaderContentY] = useState(0);
  const [ayahListY, setAyahListY] = useState(0);
  const [selectedBoundaryAyahY, setSelectedBoundaryAyahY] = useState<number | null>(null);
  const [readingProgressReady, setReadingProgressReady] = useState(false);
  const [readingProgressReadyForKey, setReadingProgressReadyForKey] = useState<string | null>(null);
  const [lastReadingProgress, setLastReadingProgress] = useState<ReturnType<typeof parseReadingProgressRecord>>(null);

  useEffect(() => {
    let active = true;
    setReadingProgressReady(false); setReadingProgressReadyForKey(null); setLastReadingProgress(null);
    setSelectedSurahNumber(null); setSelectedPageNumber(null); setSelectedBoundaryVerseKey(null);
    const restoreReadingProgress = async () => {
      if (!progressStorageKey) { setReadingProgressReady(true); return; }
      try {
        const storedValue = await AsyncStorage.getItem(progressStorageKey);
        const progress = parseReadingProgressRecord(storedValue);
        if (!progress) return;

        const verseIndex = ayahIndexByKey.get(progress.verseKey);
        const verse = verseIndex === undefined ? null : quran.ayahs[verseIndex];
        const page = mushafPages[progress.pageNumber - 1];
        const verseSurahNumber = verse ? Number(verse.verse_key.split(':')[0]) : null;
        const verseBelongsToPage = page?.ayahs.some((ayah) => ayah.verse_key === progress.verseKey) ?? false;

        if (!verse || !page || !verseBelongsToPage || verseSurahNumber !== progress.surahNumber) {
          return;
        }

        if (active) setLastReadingProgress(progress);
      } catch {
        // Reading progress is optional; storage failures must never block Quran access.
      } finally {
        if (active) { setReadingProgressReadyForKey(progressStorageKey); setReadingProgressReady(true); }
      }
    };

    void restoreReadingProgress();
    return () => {
      active = false;
    };
  }, [progressStorageKey]);

  const selectedSurah = selectedSurahNumber
    ? catalogSurahs.find((surah) => surah.number === selectedSurahNumber) ?? null
    : null;

  const filteredSurahs = useMemo(() => {
    const normalizedQuery = normalizeArabicSearchText(query);
    return catalogSurahs.filter((surah) => {
      const matchesQuery =
        !normalizedQuery ||
        normalizeArabicSearchText(surah.name_arabic).includes(normalizedQuery) ||
        normalizeArabicSearchText(surah.name_transliteration).includes(normalizedQuery) ||
        normalizeArabicSearchText(surah.name_english).includes(normalizedQuery) ||
        String(surah.number).includes(normalizedQuery);
      const matchesFilter = filter === 'all' || surah.revelation_type === filter;
      return matchesQuery && matchesFilter;
    });
  }, [catalogSurahs, filter, query]);

  const openReadingBoundary = (boundary: ReadingBoundary) => {
    const targetAyahIndex = ayahIndexByKey.get(boundary.verse_key);
    if (targetAyahIndex === undefined) return;
    const targetPage = mushafPages.find((page) => {
      const start = ayahIndexByKey.get(page.startVerseKey);
      const end = ayahIndexByKey.get(page.endVerseKey);
      return start !== undefined && end !== undefined && targetAyahIndex >= start && targetAyahIndex <= end;
    });
    if (!targetPage) return;
    setSelectedBoundaryAyahY(null);
    setSelectedBoundaryVerseKey(boundary.verse_key);
    setSelectedSurahNumber(boundary.sura);
    setSelectedPageNumber(targetPage.page);
    setPageJumpValue(String(targetPage.page));
    setPageJumpError(false);
  };

  const openJuz = (juzNumber: number) => openReadingBoundary(juzBoundaries[juzNumber - 1]);

  const openSurah = (number: number) => {
    const surah = catalogSurahs[number - 1];
    setSelectedBoundaryVerseKey(null);
    setSelectedSurahNumber(number);
    setSelectedPageNumber(surah.page_start);
    setPageJumpValue(String(surah.page_start));
  };

  const continueReading = () => {
    if (!lastReadingProgress) return;
    const [sura, aya] = lastReadingProgress.verseKey.split(':').map(Number);
    openReadingBoundary({ sura, aya, verse_key: lastReadingProgress.verseKey });
  };

  const selectedPage = selectedPageNumber
    ? mushafPages[selectedPageNumber - 1] ?? null
    : null;
  const selectedBoundaryAyah = selectedBoundaryVerseKey
    ? quran.ayahs[ayahIndexByKey.get(selectedBoundaryVerseKey) ?? -1] ?? null
    : null;
  const selectedBoundarySurah = selectedBoundaryAyah
    ? catalogSurahs[Number(selectedBoundaryAyah.verse_key.split(':')[0]) - 1]
    : null;

  useEffect(() => {
    if (!progressStorageKey || !readingProgressReady || readingProgressReadyForKey !== progressStorageKey || selectedSurahNumber === null || selectedPageNumber === null) return;

    const page = mushafPages[selectedPageNumber - 1];
    if (!page) return;

    const selectedSurahFirstAyah = page.ayahs.find(
      (ayah) => Number(ayah.verse_key.split(':')[0]) === selectedSurahNumber,
    );
    const verseKey =
      selectedBoundaryVerseKey && page.ayahs.some((ayah) => ayah.verse_key === selectedBoundaryVerseKey)
        ? selectedBoundaryVerseKey
        : selectedSurahFirstAyah?.verse_key ?? page.startVerseKey;
    const progress = createReadingProgressRecord({
      surahNumber: Number(verseKey.split(':')[0]),
      pageNumber: selectedPageNumber,
      verseKey,
    });

    if (!progress) return;
    setLastReadingProgress(progress);
    void AsyncStorage.setItem(progressStorageKey, JSON.stringify(progress)).catch(() => undefined);
  }, [progressStorageKey, readingProgressReady, readingProgressReadyForKey, selectedBoundaryVerseKey, selectedPageNumber, selectedSurahNumber]);

  useEffect(() => {
    if (!selectedBoundaryVerseKey || selectedBoundaryAyahY === null) return;
    scrollViewRef.current?.scrollTo({
      y: Math.max(0, readerContentY + ayahListY + selectedBoundaryAyahY - 110),
      animated: true,
    });
  }, [ayahListY, readerContentY, selectedBoundaryAyahY, selectedBoundaryVerseKey]);

  const goToAdjacentPage = (direction: -1 | 1) => {
    if (!selectedPageNumber) return;
    const nextPageNumber = selectedPageNumber + direction;
    if (nextPageNumber < 1 || nextPageNumber > 604) return;
    const nextPage = mushafPages[nextPageNumber - 1];
    setSelectedBoundaryVerseKey(null);
    setSelectedPageNumber(nextPageNumber);
    setPageJumpValue(String(nextPageNumber));
    setSelectedSurahNumber(Number(nextPage.startVerseKey.split(':')[0]));
  };

  const handlePageJump = () => {
    const normalized = normalizeSearchDigits(pageJumpValue.trim());
    const targetPage = Number(normalized);
    if (!/^\d{1,3}$/.test(normalized) || !Number.isInteger(targetPage) || targetPage < 1 || targetPage > 604) {
      setPageJumpError(true);
      return;
    }
    setPageJumpError(false);

    const target = mushafPages[targetPage - 1];
    if (!target) return;
    setSelectedBoundaryVerseKey(null);
    setSelectedPageNumber(targetPage);
    setPageJumpValue(String(targetPage));
    setSelectedSurahNumber(Number(target.startVerseKey.split(':')[0]));
  };

  const handleBack = () => {
    if (selectedSurah) {
      setSelectedSurahNumber(null);
      setSelectedPageNumber(null);
      return;
    }
    navigation.navigate('Home');
  };

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.brandMark}>
              <AppIcon name="book" color={COLORS.white} size={22} />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={selectedSurah ? 'العودة إلى فهرس السور' : 'العودة إلى الرئيسية'}
              onPress={handleBack}
              style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
            >
              <AppIcon name="arrowLeft" color={COLORS.white} size={17} />
              <Text style={styles.backText}>{selectedSurah ? 'فهرس السور' : 'الرئيسية'}</Text>
            </Pressable>
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.eyebrow}>HIFZROOM · QURAN</Text>
            <Text style={styles.heroTitle}>{selectedSurah ? selectedSurah.name_arabic : 'القرآن الكريم'}</Text>
            <Text style={styles.heroSubtitle}>
              {selectedSurah
                ? `${selectedSurah.name_transliteration} · صفحة ${toArabicDigits(selectedPageNumber ?? selectedSurah.page_start)}`
                : 'تصفّح سور القرآن الكريم واقرأ الآيات بالرسم العثماني'}
            </Text>
          </View>
          <View pointerEvents="none" style={styles.heroGlow} />
          <View pointerEvents="none" style={styles.heroArc} />
        </View>

        {selectedSurah && selectedPage ? (
          <View style={styles.readerContent} onLayout={(event) => setReaderContentY(event.nativeEvent.layout.y)}>
            <View style={styles.surahBanner}>
              <View style={styles.surahBannerTop}>
                <View style={styles.surahBadge}>
                  <Text style={styles.surahBadgeText}>{toArabicDigits(selectedPage.page)}</Text>
                </View>
                <View style={styles.surahBannerCopy}>
                  <Text style={styles.surahBannerName}>صفحة {toArabicDigits(selectedPage.page)}</Text>
                  <Text style={styles.surahBannerMeta}>
                    من {selectedPage.startVerseKey.replace(':', ' : ')} إلى {selectedPage.endVerseKey.replace(':', ' : ')} · مصحف المدينة
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.pageJumpBar}>
              <View style={styles.pageJumpLabelWrap}>
                <Text style={styles.pageJumpLabel}>انتقال إلى صفحة</Text>
                {pageJumpError ? <Text accessibilityRole="alert" style={styles.pageJumpError}>أدخل رقماً من 1 إلى 604</Text> : null}
              </View>
              <TextInput
                accessibilityLabel="رقم الصفحة من 1 إلى 604"
                value={pageJumpValue}
                onChangeText={(value) => {
                  setPageJumpValue(value);
                  setPageJumpError(false);
                }}
                keyboardType="number-pad"
                maxLength={3}
                placeholder="رقم الصفحة"
                placeholderTextColor="#98A59F"
                style={styles.pageJumpInput}
                textAlign="center"
                returnKeyType="go"
                onSubmitEditing={handlePageJump}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="الانتقال إلى الصفحة المدخلة"
                onPress={handlePageJump}
                style={({ pressed }) => [styles.pageJumpButton, pressed && styles.pressed]}
              >
                <Text style={styles.pageJumpButtonText}>انتقال</Text>
              </Pressable>
            </View>

            {selectedBoundaryAyah && selectedBoundarySurah ? (
              <View accessibilityLiveRegion="polite" style={styles.boundaryNotice}>
                <Text style={styles.boundaryNoticeTitle}>موضع البداية المحدد</Text>
                <Text style={styles.boundaryNoticeText}>
                  سورة {selectedBoundarySurah.name_arabic} · الآية {toArabicDigits(selectedBoundaryAyah.verse_key.split(':')[1])}
                </Text>
              </View>
            ) : null}

            <View style={styles.ayahList} onLayout={(event) => setAyahListY(event.nativeEvent.layout.y)}>
              {selectedPage.ayahs.map((ayah) => {
                const [surahPart, ayahPart] = ayah.verse_key.split(':');
                const surahNumber = Number(surahPart);
                const ayahNumber = Number(ayahPart);
                const ayahSurah = catalogSurahs[surahNumber - 1];
                const beginsSurah = ayahNumber === 1 && surahNumber !== 1;
                return (
                  <View
                    key={ayah.verse_key}
                    onLayout={(event) => {
                      if (ayah.verse_key === selectedBoundaryVerseKey) {
                        setSelectedBoundaryAyahY(event.nativeEvent.layout.y);
                      }
                    }}
                  >
                    {beginsSurah ? (
                      <View style={styles.surahPageDivider}>
                        <Text style={styles.surahPageName}>{ayahSurah.name_arabic}</Text>
                        <Text style={styles.surahPageMeta}>
                          {ayahSurah.revelation_type === 'Meccan' ? 'مكية' : 'مدنية'}
                        </Text>
                        {surahNumber !== 9 ? (
                          <Text style={styles.bismillah}>{BASMALA_TEXT}</Text>
                        ) : null}
                      </View>
                    ) : null}
                    <View style={[styles.ayahBlock, ayah.verse_key === selectedBoundaryVerseKey && styles.ayahBlockTarget]}>
                      <Text style={styles.ayahText}>{ayah.text}</Text>
                      <View style={styles.ayahNumberWrap}>
                        <View style={styles.ayahNumberRing}>
                          <Text style={styles.ayahNumber}>{toArabicDigits(ayahNumber)}</Text>
                        </View>
                        {sajdaMarkers.has(ayah.verse_key) ? <Text accessibilityLabel="موضع سجدة تلاوة" style={styles.sajdaMarker}>۩ سجدة</Text> : null}
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>

            <View style={styles.surahPager}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="الصفحة التالية"
                disabled={selectedPage.page === 604}
                onPress={() => goToAdjacentPage(1)}
                style={({ pressed }) => [
                  styles.pagerButton,
                  selectedPage.page === 604 && styles.pagerDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <AppIcon name="chevronLeft" color={COLORS.emerald} size={17} />
                <Text style={styles.pagerText}>الصفحة التالية</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="الصفحة السابقة"
                disabled={selectedPage.page === 1}
                onPress={() => goToAdjacentPage(-1)}
                style={({ pressed }) => [
                  styles.pagerButton,
                  selectedPage.page === 1 && styles.pagerDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.pagerText}>الصفحة السابقة</Text>
                <AppIcon name="chevronLeft" color={COLORS.emerald} size={17} />
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.indexContent}>
            <View style={styles.statsCard}>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>١١٤</Text>
                <Text style={styles.statLabel}>سورة</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statValue}>٦٬٢٣٦</Text>
                <Text style={styles.statLabel}>آية</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statValue}>٣٠</Text>
                <Text style={styles.statLabel}>جزءاً</Text>
              </View>
            </View>

            {lastReadingProgress ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="متابعة القراءة من آخر موضع محفوظ"
                onPress={continueReading}
                style={({ pressed }) => [styles.continueCard, pressed && styles.pressed]}
              >
                <View style={styles.continueCopy}>
                  <Text style={styles.continueTitle}>متابعة القراءة</Text>
                  <Text style={styles.continueMeta}>
                    سورة {surahs[lastReadingProgress.surahNumber - 1]?.name_arabic ?? ''} · صفحة {toArabicDigits(lastReadingProgress.pageNumber)}
                  </Text>
                </View>
                <View style={styles.continueIcon}>
                  <AppIcon name="book" color={COLORS.white} size={19} />
                </View>
              </Pressable>
            ) : null}

            <View style={styles.juzSection}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: activeBrowseSection === 'juz' }}
                accessibilityLabel="إظهار أو إخفاء التصفح حسب الجزء"
                onPress={() => setActiveBrowseSection(activeBrowseSection === 'juz' ? null : 'juz')}
                style={styles.juzHeading}
              >
                <View style={styles.browseHeadingCopy}>
                  <Text style={styles.juzTitle}>التصفح حسب الجزء</Text>
                  <Text style={styles.juzSubtitle}>٣٠ جزءاً · وفق حدود مصحف المدينة</Text>
                </View>
                <Text style={styles.sectionExpandLabel}>{activeBrowseSection === 'juz' ? 'إخفاء' : 'عرض'}</Text>
              </Pressable>
              {activeBrowseSection === 'juz' ? <View style={styles.juzGrid}>
                {juzBoundaries.map((item) => (
                  <Pressable
                    key={item.juz}
                    accessibilityRole="button"
                    accessibilityLabel={`فتح الجزء ${item.juz}`}
                    onPress={() => openJuz(item.juz)}
                    style={({ pressed }) => [styles.juzChip, pressed && styles.pressed]}
                  >
                    <Text style={styles.juzChipText}>{toArabicDigits(item.juz)}</Text>
                  </Pressable>
                ))}
              </View> : null}
            </View>

            <View style={styles.juzSection}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: activeBrowseSection === 'hizb' }}
                accessibilityLabel="إظهار أو إخفاء التصفح حسب الحزب"
                onPress={() => setActiveBrowseSection(activeBrowseSection === 'hizb' ? null : 'hizb')}
                style={styles.juzHeading}
              >
                <View style={styles.browseHeadingCopy}>
                  <Text style={styles.juzTitle}>التصفح حسب الحزب</Text>
                  <Text style={styles.juzSubtitle}>٦٠ حزباً · بداية كل حزب</Text>
                </View>
                <Text style={styles.sectionExpandLabel}>{activeBrowseSection === 'hizb' ? 'إخفاء' : 'عرض'}</Text>
              </Pressable>
              {activeBrowseSection === 'hizb' ? <View style={styles.juzGrid}>
                {hizbBoundaries.map((item) => (
                  <Pressable key={item.hizb} accessibilityRole="button" accessibilityLabel={`فتح الحزب ${item.hizb}`} onPress={() => openReadingBoundary(item)} style={({ pressed }) => [styles.juzChip, pressed && styles.pressed]}>
                    <Text style={styles.juzChipText}>{toArabicDigits(item.hizb)}</Text>
                  </Pressable>
                ))}
              </View> : null}
            </View>

            <View style={styles.juzSection}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: activeBrowseSection === 'quarter' }}
                accessibilityLabel="إظهار أو إخفاء التصفح حسب ربع الحزب"
                onPress={() => setActiveBrowseSection(activeBrowseSection === 'quarter' ? null : 'quarter')}
                style={styles.juzHeading}
              >
                <View style={styles.browseHeadingCopy}>
                  <Text style={styles.juzTitle}>التصفح حسب ربع الحزب</Text>
                  <Text style={styles.juzSubtitle}>٢٤٠ ربعاً · بداية كل ربع</Text>
                </View>
                <Text style={styles.sectionExpandLabel}>{activeBrowseSection === 'quarter' ? 'إخفاء' : 'عرض'}</Text>
              </Pressable>
              {activeBrowseSection === 'quarter' ? <View style={styles.juzGrid}>
                {hizbQuarterBoundaries.map((item) => (
                  <Pressable key={item.index} accessibilityRole="button" accessibilityLabel={`فتح ربع الحزب ${item.index}`} onPress={() => openReadingBoundary(item)} style={({ pressed }) => [styles.juzChip, pressed && styles.pressed]}>
                    <Text style={styles.juzChipText}>{toArabicDigits(item.index)}</Text>
                  </Pressable>
                ))}
              </View> : null}
            </View>

            <View style={styles.juzSection}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: activeBrowseSection === 'ruku' }}
                accessibilityLabel="إظهار أو إخفاء التصفح حسب الركوع"
                onPress={() => setActiveBrowseSection(activeBrowseSection === 'ruku' ? null : 'ruku')}
                style={styles.juzHeading}
              >
                <View style={styles.browseHeadingCopy}>
                  <Text style={styles.juzTitle}>التصفح حسب الركوع</Text>
                  <Text style={styles.juzSubtitle}>٥٥٦ ركوعاً · بداية كل ركوع</Text>
                </View>
                <Text style={styles.sectionExpandLabel}>{activeBrowseSection === 'ruku' ? 'إخفاء' : 'عرض'}</Text>
              </Pressable>
              {activeBrowseSection === 'ruku' ? <View style={styles.juzGrid}>
                {rukuBoundaries.map((item) => (
                  <Pressable key={item.index} accessibilityRole="button" accessibilityLabel={`فتح الركوع ${item.index}`} onPress={() => openReadingBoundary(item)} style={({ pressed }) => [styles.juzChip, pressed && styles.pressed]}>
                    <Text style={styles.juzChipText}>{toArabicDigits(item.index)}</Text>
                  </Pressable>
                ))}
              </View> : null}
            </View>

            <View style={styles.juzSection}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: activeBrowseSection === 'manzil' }}
                accessibilityLabel="إظهار أو إخفاء منازل التلاوة"
                onPress={() => setActiveBrowseSection(activeBrowseSection === 'manzil' ? null : 'manzil')}
                style={styles.juzHeading}
              >
                <View style={styles.browseHeadingCopy}>
                  <Text style={styles.juzTitle}>منازل التلاوة</Text>
                  <Text style={styles.juzSubtitle}>سبع منازل</Text>
                </View>
                <Text style={styles.sectionExpandLabel}>{activeBrowseSection === 'manzil' ? 'إخفاء' : 'عرض'}</Text>
              </Pressable>
              {activeBrowseSection === 'manzil' ? <View style={styles.juzGrid}>
                {manzilBoundaries.map((item) => (
                  <Pressable key={item.index} accessibilityRole="button" accessibilityLabel={`فتح المنزلة ${item.index}`} onPress={() => openReadingBoundary(item)} style={({ pressed }) => [styles.juzChip, pressed && styles.pressed]}>
                    <Text style={styles.juzChipText}>{toArabicDigits(item.index)}</Text>
                  </Pressable>
                ))}
              </View> : null}
            </View>

            <View style={styles.sectionHeading}>
              <View style={styles.sectionCopy}>
                <Text style={styles.sectionTitle}>فهرس السور</Text>
                <Text style={styles.sectionSubtitle}>اختر سورة لبدء القراءة وفق صفحات مصحف المدينة.</Text>
              </View>
              <AppIcon name="book" color={COLORS.emerald} size={22} />
            </View>

            <View style={styles.searchBox}>
              <AppIcon name="search" color={COLORS.muted} size={19} />
              <TextInput
                accessibilityLabel="البحث عن سورة"
                value={query}
                onChangeText={setQuery}
                placeholder="ابحث باسم السورة أو رقمها..."
                placeholderTextColor="#98A59F"
                returnKeyType="search"
                style={styles.searchInput}
                textAlign="right"
              />
              {query.length > 0 ? (
                <Pressable accessibilityRole="button" accessibilityLabel="مسح البحث" onPress={() => setQuery('')}>
                  <AppIcon name="x" color={COLORS.muted} size={17} />
                </Pressable>
              ) : null}
            </View>

            <View style={styles.filters}>
              {([
                { key: 'all', label: 'الكل' },
                { key: 'Meccan', label: 'مكية' },
                { key: 'Medinan', label: 'مدنية' },
              ] as const).map((item) => {
                const active = filter === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setFilter(item.key)}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                  >
                    <Text style={[styles.filterText, active && styles.filterTextActive]}>{item.label}</Text>
                  </Pressable>
                );
              })}
              <Text style={styles.resultsCount}>{filteredSurahs.length} نتيجة</Text>
            </View>

            {filteredSurahs.length ? (
              <View style={styles.surahGrid}>
                {filteredSurahs.map((surah) => (
                  <Pressable
                    key={surah.number}
                    accessibilityRole="button"
                    accessibilityLabel={`فتح سورة ${surah.name_arabic}`}
                    onPress={() => openSurah(surah.number)}
                    style={({ pressed }) => [styles.surahCard, pressed && styles.cardPressed]}
                  >
                    <View style={styles.surahCardTop}>
                      <View style={styles.surahNumber}>
                        <Text style={styles.surahNumberText}>{toArabicDigits(surah.number)}</Text>
                      </View>
                      <AppIcon name="chevronLeft" color="#9BAAA3" size={17} />
                    </View>
                    <Text style={styles.surahName}>{surah.name_arabic}</Text>
                    <Text style={styles.surahTransliteration}>{surah.name_transliteration}</Text>
                    <View style={styles.surahCardFooter}>
                      <Text style={styles.surahCardMeta}>{surah.ayah_count} آية</Text>
                      <View style={[styles.revelationDot, surah.revelation_type === 'Medinan' && styles.revelationDotMedinan]} />
                      <Text style={styles.surahCardMeta}>{surah.revelation_type === 'Meccan' ? 'مكية' : 'مدنية'}</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : (
              <View style={styles.emptyState}>
                <AppIcon name="search" color={COLORS.emerald} size={26} />
                <Text style={styles.emptyTitle}>لم نعثر على سورة</Text>
                <Text style={styles.emptyBody}>تحقق من كتابة الاسم أو جرّب رقم السورة.</Text>
              </View>
            )}
          </View>
        )}

        <View style={styles.attribution}>
          <Text style={styles.attributionText}>النص القرآني بالرسم العثماني · رواية حفص عن عاصم</Text>
          <Text style={styles.attributionText}>المصدر: مشروع تنزيل (Tanzil Project) · الإصدار 1.1</Text>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL('https://tanzil.net').catch(() => undefined)}>
            <Text style={styles.attributionLink}>tanzil.net · CC BY 3.0</Text>
          </Pressable>
          <Text style={styles.attributionNote}>النص محفوظ داخل التطبيق للقراءة دون اتصال. لا يتضمن هذا الإصدار ترجمة أو تفسيراً أو تلاوات صوتية.</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.cream },
  scrollContent: { paddingBottom: 34 },
  hero: {
    minHeight: 190,
    paddingHorizontal: 19,
    paddingTop: 15,
    paddingBottom: 27,
    backgroundColor: COLORS.deep,
    borderBottomLeftRadius: 29,
    borderBottomRightRadius: 29,
    overflow: 'hidden',
  },
  heroTop: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', zIndex: 2 },
  brandMark: { width: 42, height: 42, borderRadius: 15, backgroundColor: '#FFFFFF1A', borderWidth: 1, borderColor: '#FFFFFF35', alignItems: 'center', justifyContent: 'center' },
  backButton: { minHeight: 40, flexDirection: 'row-reverse', alignItems: 'center', gap: 7, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: '#FFFFFF45', backgroundColor: '#FFFFFF15' },
  backText: { color: COLORS.white, fontSize: 11, fontWeight: '800' },
  heroCopy: { alignItems: 'flex-end', marginTop: 22, zIndex: 2 },
  eyebrow: { color: '#BCE4D4', fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  heroTitle: { color: COLORS.white, fontSize: 27, fontWeight: '900', marginTop: 6, textAlign: 'right' },
  heroSubtitle: { color: '#E0F2EA', fontSize: 11, lineHeight: 19, marginTop: 4, textAlign: 'right' },
  heroGlow: { position: 'absolute', top: -125, left: -75, width: 270, height: 235, borderRadius: 150, backgroundColor: COLORS.bright, opacity: 0.48 },
  heroArc: { position: 'absolute', top: -120, right: -130, width: 330, height: 250, borderRadius: 180, borderWidth: 1, borderColor: '#B9E4D4', opacity: 0.25 },
  indexContent: { paddingHorizontal: 16, paddingTop: 17, gap: 16 },
  statsCard: { minHeight: 92, backgroundColor: COLORS.paper, borderWidth: 1, borderColor: COLORS.border, borderRadius: 21, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 8, marginTop: -1 },
  statItem: { flex: 1, alignItems: 'center', gap: 3 },
  statValue: { color: COLORS.deep, fontSize: 20, fontWeight: '900' },
  statLabel: { color: COLORS.muted, fontSize: 10, fontWeight: '700' },
  statDivider: { width: 1, height: 42, backgroundColor: COLORS.border },
  continueCard: { minHeight: 76, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 15, paddingVertical: 12, borderRadius: 18, backgroundColor: COLORS.deep, borderWidth: 1, borderColor: '#0C6655' },
  continueCopy: { flex: 1, alignItems: 'flex-end', gap: 5 },
  continueTitle: { color: COLORS.white, fontSize: 14, fontWeight: '900' },
  continueMeta: { color: '#CDE9DD', fontSize: 10, fontWeight: '700' },
  continueIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: '#FFFFFF20', alignItems: 'center', justifyContent: 'center' },
  sajdaMarker: { color: COLORS.gold, fontSize: 10, fontWeight: '800', marginTop: 4 },
  juzSection: { backgroundColor: COLORS.paper, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, padding: 12, gap: 10 },
  juzHeading: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 5 },
  browseHeadingCopy: { flex: 1, alignItems: 'flex-end', gap: 3 },
  sectionExpandLabel: { color: COLORS.emerald, fontSize: 10, fontWeight: '900', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 9, backgroundColor: COLORS.mint },
  juzTitle: { color: COLORS.text, fontSize: 12, fontWeight: '900' },
  juzSubtitle: { color: COLORS.muted, fontSize: 9 },
  juzGrid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 7 },
  juzChip: { width: '14%', minWidth: 35, minHeight: 36, borderRadius: 11, backgroundColor: COLORS.mint, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D6EAE0' },
  juzChipText: { color: COLORS.emerald, fontSize: 11, fontWeight: '900' },
  sectionHeading: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' },
  sectionCopy: { alignItems: 'flex-end', gap: 3 },
  sectionTitle: { color: COLORS.text, fontSize: 17, fontWeight: '900' },
  sectionSubtitle: { color: COLORS.muted, fontSize: 10 },
  searchBox: { minHeight: 49, flexDirection: 'row-reverse', alignItems: 'center', gap: 9, backgroundColor: COLORS.paper, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, paddingHorizontal: 13 },
  searchInput: { flex: 1, color: COLORS.text, fontSize: 12, paddingVertical: 9 },
  filters: { flexDirection: 'row-reverse', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  filterChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 30, backgroundColor: '#F0F2EF', borderWidth: 1, borderColor: '#E7ECE8' },
  filterChipActive: { backgroundColor: COLORS.mint, borderColor: '#C8E5D8' },
  filterText: { color: COLORS.muted, fontSize: 10, fontWeight: '800' },
  filterTextActive: { color: COLORS.emerald },
  resultsCount: { color: COLORS.muted, fontSize: 10, fontWeight: '700', marginStart: 'auto' },
  surahGrid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10 },
  surahCard: { width: '47%', minHeight: 127, backgroundColor: COLORS.paper, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, padding: 12, gap: 5 },
  surahCardTop: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' },
  surahNumber: { width: 30, height: 30, borderRadius: 11, backgroundColor: COLORS.mint, alignItems: 'center', justifyContent: 'center' },
  surahNumberText: { color: COLORS.emerald, fontSize: 10, fontWeight: '900' },
  surahName: { color: COLORS.text, fontSize: 17, fontWeight: '900', textAlign: 'right' },
  surahTransliteration: { color: COLORS.muted, fontSize: 9, textAlign: 'right' },
  surahCardFooter: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, marginTop: 'auto' },
  surahCardMeta: { color: COLORS.muted, fontSize: 9, fontWeight: '700' },
  revelationDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: COLORS.gold },
  revelationDotMedinan: { backgroundColor: COLORS.emerald },
  readerContent: { paddingHorizontal: 16, paddingTop: 17, gap: 14 },
  surahBanner: { backgroundColor: COLORS.paper, borderWidth: 1, borderColor: COLORS.border, borderRadius: 20, padding: 15, gap: 14 },
  surahBannerTop: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  surahBadge: { width: 43, height: 43, borderRadius: 15, backgroundColor: COLORS.mint, alignItems: 'center', justifyContent: 'center' },
  surahBadgeText: { color: COLORS.emerald, fontSize: 14, fontWeight: '900' },
  surahBannerCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  surahBannerName: { color: COLORS.deep, fontSize: 21, fontWeight: '900' },
  surahBannerMeta: { color: COLORS.muted, fontSize: 10, textAlign: 'right' },
  pageJumpBar: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, padding: 11, borderRadius: 16, backgroundColor: COLORS.paper, borderWidth: 1, borderColor: COLORS.border },
  pageJumpLabelWrap: { flex: 1, gap: 3 },
  pageJumpLabel: { color: COLORS.text, fontSize: 10, fontWeight: '800' },
  pageJumpError: { color: '#C74747', fontSize: 9, fontWeight: '700' },
  pageJumpInput: { minWidth: 74, minHeight: 40, paddingHorizontal: 8, borderRadius: 11, borderWidth: 1, borderColor: COLORS.border, color: COLORS.deep, fontSize: 13, fontWeight: '900', backgroundColor: '#FAFCFA' },
  pageJumpButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 15, borderRadius: 11, backgroundColor: COLORS.emerald },
  pageJumpButtonText: { color: COLORS.white, fontSize: 10, fontWeight: '900' },
  surahPageDivider: { alignItems: 'center', gap: 5, paddingVertical: 17, borderBottomWidth: 1, borderBottomColor: COLORS.border, marginBottom: 5 },
  surahPageName: { color: COLORS.deep, fontSize: 22, fontWeight: '900' },
  surahPageMeta: { color: COLORS.muted, fontSize: 10, fontWeight: '700' },
  bismillahWrap: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 14, alignItems: 'center' },
  bismillah: { color: COLORS.deep, fontSize: 22, lineHeight: 40, fontWeight: '700', textAlign: 'center' },
  boundaryNotice: { marginBottom: 10, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#FFF8E8', borderWidth: 1, borderColor: '#EAD39A', alignItems: 'center', gap: 3 },
  boundaryNoticeTitle: { color: '#80601C', fontSize: 10, fontWeight: '900' },
  boundaryNoticeText: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  ayahList: { backgroundColor: COLORS.paper, borderWidth: 1, borderColor: COLORS.border, borderRadius: 20, paddingHorizontal: 15, paddingVertical: 5 },
  ayahBlock: { paddingVertical: 17, borderBottomWidth: 1, borderBottomColor: '#EEF2EF', alignItems: 'center', gap: 12 },
  ayahBlockTarget: { backgroundColor: '#FFF8E8', borderWidth: 1, borderColor: '#E4C66F', borderRadius: 14, paddingHorizontal: 10 },
  ayahText: { width: '100%', color: '#163D33', fontSize: 25, lineHeight: 52, textAlign: 'center', writingDirection: 'rtl', includeFontPadding: true },
  ayahNumberWrap: { alignItems: 'center', justifyContent: 'center' },
  ayahNumberRing: { minWidth: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: '#C9DFD4', backgroundColor: '#F4FAF6', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  ayahNumber: { color: COLORS.emerald, fontSize: 10, fontWeight: '800' },
  surahPager: { flexDirection: 'row-reverse', justifyContent: 'space-between', gap: 10 },
  pagerButton: { minHeight: 43, flexDirection: 'row-reverse', alignItems: 'center', gap: 5, backgroundColor: COLORS.mint, borderRadius: 14, paddingHorizontal: 12 },
  pagerText: { color: COLORS.emerald, fontSize: 10, fontWeight: '900' },
  pagerDisabled: { opacity: 0.35 },
  emptyState: { minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: 9, backgroundColor: COLORS.paper, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border },
  emptyTitle: { color: COLORS.text, fontSize: 14, fontWeight: '900' },
  emptyBody: { color: COLORS.muted, fontSize: 10, textAlign: 'center' },
  attribution: { marginHorizontal: 16, marginTop: 20, padding: 14, alignItems: 'center', gap: 5, backgroundColor: '#F2F7F3', borderRadius: 16, borderWidth: 1, borderColor: '#E1ECE5' },
  attributionText: { color: COLORS.muted, fontSize: 9, textAlign: 'center' },
  attributionLink: { color: COLORS.emerald, fontSize: 10, fontWeight: '900', textDecorationLine: 'underline' },
  attributionNote: { color: '#87958E', fontSize: 9, lineHeight: 16, textAlign: 'center', marginTop: 3 },
  pressed: { opacity: 0.76 },
  cardPressed: { opacity: 0.8, transform: [{ scale: 0.985 }] },
});

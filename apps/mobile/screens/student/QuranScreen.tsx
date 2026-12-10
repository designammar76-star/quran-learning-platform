import { useMemo, useState } from 'react';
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
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { AppIcon } from '../../components/app-icon';
import type { StudentTabParamList } from '../../navigation/types';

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

const versesBySurah: Record<number, Ayah[]> = {};
for (const ayah of quran.ayahs) {
  const surahNumber = Number(ayah.verse_key.split(':')[0]);
  if (!versesBySurah[surahNumber]) versesBySurah[surahNumber] = [];
  versesBySurah[surahNumber].push(ayah);
}

type SurahFilter = 'all' | RevelationType;

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

function toArabicDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (digit) => ARABIC_DIGITS[Number(digit)]);
}

function normalizeSearchDigits(value: string): string {
  return value.replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)));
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
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SurahFilter>('all');
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number | null>(null);

  const selectedSurah = selectedSurahNumber
    ? surahs.find((surah) => surah.number === selectedSurahNumber) ?? null
    : null;

  const filteredSurahs = useMemo(() => {
    const normalizedQuery = normalizeSearchDigits(query.trim()).toLowerCase();
    return surahs.filter((surah) => {
      const matchesQuery =
        !normalizedQuery ||
        surah.name_arabic.includes(normalizedQuery) ||
        surah.name_transliteration.toLowerCase().includes(normalizedQuery) ||
        surah.name_english.toLowerCase().includes(normalizedQuery) ||
        String(surah.number).includes(normalizedQuery);
      const matchesFilter = filter === 'all' || surah.revelation_type === filter;
      return matchesQuery && matchesFilter;
    });
  }, [filter, query]);

  const openSurah = (number: number) => {
    setSelectedSurahNumber(number);
  };

  const goToAdjacentSurah = (direction: -1 | 1) => {
    if (!selectedSurah) return;
    const nextNumber = selectedSurah.number + direction;
    if (nextNumber >= 1 && nextNumber <= 114) setSelectedSurahNumber(nextNumber);
  };

  const handleBack = () => {
    if (selectedSurah) {
      setSelectedSurahNumber(null);
      return;
    }
    navigation.navigate('Home');
  };

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.deep} />
      <ScrollView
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
                ? `${selectedSurah.name_transliteration} · ${selectedSurah.ayah_count} آية`
                : 'تصفّح سور القرآن الكريم واقرأ الآيات بالرسم العثماني'}
            </Text>
          </View>
          <View pointerEvents="none" style={styles.heroGlow} />
          <View pointerEvents="none" style={styles.heroArc} />
        </View>

        {selectedSurah ? (
          <View style={styles.readerContent}>
            <View style={styles.surahBanner}>
              <View style={styles.surahBannerTop}>
                <View style={styles.surahBadge}>
                  <Text style={styles.surahBadgeText}>{selectedSurah.number}</Text>
                </View>
                <View style={styles.surahBannerCopy}>
                  <Text style={styles.surahBannerName}>{selectedSurah.name_arabic}</Text>
                  <Text style={styles.surahBannerMeta}>
                    {selectedSurah.revelation_type === 'Meccan' ? 'مكية' : 'مدنية'} · {selectedSurah.ayah_count} آية · الجزء {selectedSurah.juz_start}
                  </Text>
                </View>
              </View>
              {selectedSurah.number !== 1 && selectedSurah.number !== 9 ? (
                <View style={styles.bismillahWrap}>
                  <Text style={styles.bismillah}>{BASMALA_TEXT}</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.ayahList}>
              {(versesBySurah[selectedSurah.number] ?? []).map((ayah) => {
                const ayahNumber = Number(ayah.verse_key.split(':')[1]);
                return (
                  <View key={ayah.verse_key} style={styles.ayahBlock}>
                    <Text style={styles.ayahText}>{ayah.text}</Text>
                    <View style={styles.ayahNumberWrap}>
                      <View style={styles.ayahNumberRing}>
                        <Text style={styles.ayahNumber}>{toArabicDigits(ayahNumber)}</Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>

            <View style={styles.surahPager}>
              <Pressable
                accessibilityRole="button"
                disabled={selectedSurah.number === 114}
                onPress={() => goToAdjacentSurah(1)}
                style={({ pressed }) => [
                  styles.pagerButton,
                  selectedSurah.number === 114 && styles.pagerDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <AppIcon name="chevronLeft" color={COLORS.emerald} size={17} />
                <Text style={styles.pagerText}>السورة التالية</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={selectedSurah.number === 1}
                onPress={() => goToAdjacentSurah(-1)}
                style={({ pressed }) => [
                  styles.pagerButton,
                  selectedSurah.number === 1 && styles.pagerDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.pagerText}>السورة السابقة</Text>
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

            <View style={styles.sectionHeading}>
              <View style={styles.sectionCopy}>
                <Text style={styles.sectionTitle}>فهرس السور</Text>
                <Text style={styles.sectionSubtitle}>اختر سورة لعرض آياتها كاملة.</Text>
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
  surahCard: { width: '48%', minHeight: 127, backgroundColor: COLORS.paper, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, padding: 12, gap: 5 },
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
  bismillahWrap: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 14, alignItems: 'center' },
  bismillah: { color: COLORS.deep, fontSize: 22, lineHeight: 40, fontWeight: '700', textAlign: 'center' },
  ayahList: { backgroundColor: COLORS.paper, borderWidth: 1, borderColor: COLORS.border, borderRadius: 20, paddingHorizontal: 15, paddingVertical: 5 },
  ayahBlock: { paddingVertical: 17, borderBottomWidth: 1, borderBottomColor: '#EEF2EF', alignItems: 'center', gap: 12 },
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

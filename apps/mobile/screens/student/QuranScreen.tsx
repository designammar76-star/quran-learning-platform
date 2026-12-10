import { useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { StudentTabParamList } from '../../navigation/types';
import { AppIcon } from '../../components/app-icon';
import {
  PreviewCard,
  PreviewEmptyState,
  PreviewPage,
  PreviewPill,
  PreviewSection,
} from '../../components/preview-ui';
import { StyleSheet, Text, TextInput, View } from 'react-native';

const surahs = [
  { number: 1, name: 'الفاتحة', verses: 7 },
  { number: 114, name: 'الناس', verses: 6 },
  { number: 113, name: 'الفلق', verses: 5 },
  { number: 112, name: 'الإخلاص', verses: 4 },
  { number: 111, name: 'المسد', verses: 5 },
  { number: 110, name: 'النصر', verses: 3 },
  { number: 109, name: 'الكافرون', verses: 6 },
  { number: 108, name: 'الكوثر', verses: 3 },
  { number: 107, name: 'الماعون', verses: 7 },
  { number: 106, name: 'قريش', verses: 4 },
  { number: 105, name: 'الفيل', verses: 5 },
  { number: 104, name: 'الهمزة', verses: 9 },
];

export default function StudentQuranScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<StudentTabParamList>>();
  const [query, setQuery] = useState('');
  const filteredSurahs = useMemo(() => {
    const normalized = query.trim();
    return surahs.filter((surah) =>
      surah.name.includes(normalized) || String(surah.number).includes(normalized),
    );
  }, [query]);

  return (
    <PreviewPage
      role="student"
      title="دليل سور القرآن"
      subtitle="فهرس تعريفي للبحث والتنقل مستقبلاً، دون عرض نص الآيات."
      onBack={() => navigation.navigate('Home')}
    >
      <PreviewCard tone="cream">
        <View style={styles.sourceNotice}>
          <AppIcon name="shield" color="#A77B24" size={21} />
          <Text style={styles.sourceTitle}>مصدر النص القرآني قيد الاعتماد</Text>
        </View>
        <Text style={styles.sourceBody}>هذه الصفحة تعرض أسماء السور وأرقامها وعدد آياتها فقط. لن نعرض آيات حتى نعتمد مصدراً موثوقاً ونراجع الترخيص والرسم والضبط وخط المصحف.</Text>
      </PreviewCard>

      <PreviewSection title="فهرس السور" subtitle="يمكن البحث بالاسم أو رقم السورة.">
        <View style={styles.searchBox}>
          <AppIcon name="search" color="#75847E" size={19} />
          <TextInput
            accessibilityLabel="البحث عن سورة"
            value={query}
            onChangeText={setQuery}
            placeholder="ابحث عن سورة..."
            placeholderTextColor="#92A099"
            returnKeyType="search"
            style={styles.searchInput}
            textAlign="right"
          />
        </View>
        <View style={styles.resultsHeading}>
          <Text style={styles.resultsCount}>{filteredSurahs.length} سورة في العينة</Text>
          <PreviewPill label="فهرس تجريبي" tone="muted" />
        </View>
        {filteredSurahs.length ? (
          filteredSurahs.map((surah) => (
            <PreviewCard key={surah.number}>
              <View style={styles.surahRow}>
                <View style={styles.surahNumber}>
                  <Text style={styles.surahNumberText}>{surah.number}</Text>
                </View>
                <View style={styles.surahCopy}>
                  <Text style={styles.surahName}>{surah.name}</Text>
                  <Text style={styles.surahMeta}>{surah.verses} آيات · بيانات تعريفية فقط</Text>
                </View>
                <AppIcon name="book" color="#087C68" size={21} />
              </View>
            </PreviewCard>
          ))
        ) : (
          <PreviewEmptyState title="لم نعثر على سورة بهذا البحث" body="جرّب كتابة الاسم أو رقم السورة." icon="search" />
        )}
      </PreviewSection>
    </PreviewPage>
  );
}

const styles = StyleSheet.create({
  sourceNotice: { flexDirection: 'row-reverse', alignItems: 'center', gap: 9 },
  sourceTitle: { color: '#76591D', fontSize: 13, fontWeight: '900', textAlign: 'right', flex: 1 },
  sourceBody: { color: '#6F623F', fontSize: 10, lineHeight: 19, textAlign: 'right' },
  searchBox: { minHeight: 48, borderRadius: 15, borderWidth: 1, borderColor: '#DDE7E1', backgroundColor: '#FFFFFF', flexDirection: 'row-reverse', alignItems: 'center', paddingHorizontal: 13, gap: 9 },
  searchInput: { flex: 1, color: '#173A32', fontSize: 12, paddingVertical: 9 },
  resultsHeading: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginTop: 1 },
  resultsCount: { color: '#75847E', fontSize: 10, fontWeight: '700' },
  surahRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  surahNumber: { width: 37, height: 37, borderRadius: 13, backgroundColor: '#EAF5F1', alignItems: 'center', justifyContent: 'center' },
  surahNumberText: { color: '#087C68', fontSize: 12, fontWeight: '900' },
  surahCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  surahName: { color: '#173A32', fontSize: 14, fontWeight: '900' },
  surahMeta: { color: '#75847E', fontSize: 9 },
});

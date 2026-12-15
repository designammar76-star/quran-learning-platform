import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { StudentTabParamList } from '../../navigation/types';
import { AppIcon } from '../../components/app-icon';
import {
  PreviewCard,
  PreviewPage,
  PreviewPill,
  PreviewRow,
  PreviewSection,
} from '../../components/preview-ui';
import { StyleSheet, Text, View } from 'react-native';

const stages = [
  { number: 1, name: 'الفاتحة', state: 'نقطة البداية', tone: 'green' as const },
  { number: 2, name: 'الناس', state: 'تالية في الترتيب', tone: 'muted' as const },
  { number: 3, name: 'الفلق', state: 'تالية في الترتيب', tone: 'muted' as const },
  { number: 4, name: 'الإخلاص', state: 'تالية في الترتيب', tone: 'muted' as const },
  { number: 5, name: 'المسد', state: 'تالية في الترتيب', tone: 'muted' as const },
  { number: 6, name: 'النصر', state: 'تالية في الترتيب', tone: 'muted' as const },
  { number: 7, name: 'الكافرون', state: 'تالية في الترتيب', tone: 'muted' as const },
  { number: 8, name: 'الكوثر', state: 'تالية في الترتيب', tone: 'muted' as const },
];

export default function StudentJourneyScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<StudentTabParamList>>();

  return (
    <PreviewPage
      role="student"
      title="رحلة الحفظ"
      subtitle="مسار تدريجي من الفاتحة إلى البقرة عبر ١١٤ مرحلة."
      onBack={() => navigation.navigate('Home')}
    >
      <PreviewCard tone="cream">
        <View style={styles.journeyTop}>
          <View style={styles.journeyIcon}>
            <AppIcon name="mapPin" color="#A77B24" size={25} />
          </View>
          <View style={styles.journeyCopy}>
            <Text style={styles.journeyTitle}>مسارك القرآني</Text>
            <Text style={styles.journeyBody}>ترتيب المراحل مأخوذ من خريطة الرحلة المعتمدة في المشروع.</Text>
          </View>
        </View>
        <PreviewRow label="إجمالي المراحل" value="١١٤ مرحلة" icon="book" />
        <PreviewRow label="قاعدة الانتقال" value="اختبار ثم اعتماد المعلم" icon="check" />
      </PreviewCard>

      <PreviewSection title="بداية المسار" subtitle="عينة من أول ثماني مراحل؛ ليست سجلاً لإنجاز طالب.">
        {stages.map((stage) => (
          <PreviewCard key={stage.number}>
            <View style={styles.stageRow}>
              <View style={styles.stageNumber}>
                <Text style={styles.stageNumberText}>{stage.number}</Text>
              </View>
              <View style={styles.stageCopy}>
                <Text style={styles.stageName}>{stage.name}</Text>
                <Text style={styles.stageState}>{stage.state}</Text>
              </View>
              <PreviewPill
                label={stage.number === 1 ? 'البداية' : 'ضمن المسار'}
                tone={stage.number === 1 ? 'green' : 'muted'}
              />
            </View>
          </PreviewCard>
        ))}
      </PreviewSection>

      <PreviewCard tone="mint">
        <Text style={styles.ruleTitle}>كيف تُفتح المرحلة التالية؟</Text>
        <Text style={styles.ruleBody}>لا تنتقل المرحلة تلقائياً. يشترط اجتياز الاختبار واعتماد المعلم، وتُقرأ حالة الطالب من الخادم عند اكتمال الربط.</Text>
      </PreviewCard>
    </PreviewPage>
  );
}

const styles = StyleSheet.create({
  journeyTop: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  journeyIcon: { width: 52, height: 52, borderRadius: 17, backgroundColor: '#FFF1C9', alignItems: 'center', justifyContent: 'center' },
  journeyCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  journeyTitle: { color: '#173A32', fontSize: 15, fontWeight: '900', textAlign: 'right' },
  journeyBody: { color: '#64756F', fontSize: 10, lineHeight: 18, textAlign: 'right' },
  stageRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  stageNumber: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#EAF5F1', alignItems: 'center', justifyContent: 'center' },
  stageNumberText: { color: '#087C68', fontSize: 12, fontWeight: '900' },
  stageCopy: { flex: 1, alignItems: 'flex-end', gap: 3 },
  stageName: { color: '#173A32', fontSize: 13, fontWeight: '900' },
  stageState: { color: '#75847E', fontSize: 9 },
  ruleTitle: { color: '#173A32', fontSize: 13, fontWeight: '900', textAlign: 'right' },
  ruleBody: { color: '#536E63', fontSize: 11, lineHeight: 20, textAlign: 'right' },
});

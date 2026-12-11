import { StyleSheet, Text, View } from 'react-native';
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

const COLORS = {
  deep: '#064C40',
  emerald: '#087C68',
  text: '#173A32',
  muted: '#64756F',
  border: '#E2ECE7',
  gold: '#A77B24',
};

const stages = [
  { number: '١', title: 'تسجيل التلاوة', description: 'يسجل الطالب المقطع المطلوب بعد تفعيل التسجيل وموافقة ولي الأمر.' },
  { number: '٢', title: 'مراجعة المعلم', description: 'يفحص معلم مختص المخارج وأساسيات التجويد وجمال الأداء.' },
  { number: '٣', title: 'قرار القبول', description: 'لا يُقبل المقطع إلا بعد اجتياز الشروط الإلزامية وموافقة المعلم.' },
];

export default function TalentDiscoveryScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<StudentTabParamList>>();

  return (
    <PreviewPage
      role="student"
      title="اكتشاف المواهب"
      subtitle="مساحة آمنة نحتفي فيها بإتقانك وجمال تلاوتك."
      onBack={() => navigation.navigate('Home')}
    >
      <PreviewCard tone="mint">
        <View style={styles.heroRow}>
          <View style={styles.heroIcon}>
            <AppIcon name="sparkles" color="#A77B24" size={27} />
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.heroTitle}>صوتك الجميل يستحق أن يُسمع</Text>
            <Text style={styles.heroBody}>شارك تلاوتك بعد مراجعتها، وقد تصبح من الأصوات المميزة في مجتمع حفظروم.</Text>
          </View>
        </View>
        <View style={styles.scoreLine}>
          <Text style={styles.scoreLabel}>الحد الأدنى للإتقان</Text>
          <Text style={styles.scoreValue}>٦٠٪</Text>
        </View>
        <View style={styles.meterTrack}><View style={styles.meterFill} /></View>
        <Text style={styles.note}>النسبة وحدها لا تكفي: سلامة مخارج الحروف وأساسيات التجويد شرطان إلزاميان لا يمكن تجاوزهما.</Text>
      </PreviewCard>

      <PreviewSection title="كيف تصل موهبتك إلى القسم؟" subtitle="ثلاث مراحل واضحة قبل ظهور أي تسجيل للآخرين.">
        {stages.map((stage) => (
          <PreviewCard key={stage.number}>
            <View style={styles.stageRow}>
              <View style={styles.stageNumber}><Text style={styles.stageNumberText}>{stage.number}</Text></View>
              <View style={styles.stageCopy}>
                <Text style={styles.stageTitle}>{stage.title}</Text>
                <Text style={styles.stageDescription}>{stage.description}</Text>
              </View>
            </View>
          </PreviewCard>
        ))}
      </PreviewSection>

      <PreviewSection title="معايير التقييم" subtitle="قرار القبول النهائي للمعلم المختص، وليس لخوارزمية آلية.">
        <PreviewCard>
          <View style={styles.criteriaRow}>
            <AppIcon name="shield" color={COLORS.emerald} size={20} />
            <View style={styles.criteriaCopy}>
              <Text style={styles.criteriaTitle}>شروط إلزامية</Text>
              <Text style={styles.criteriaBody}>مخارج حروف سليمة، وأساسيات تجويد صحيحة. الإخفاق في أي منهما يعني عدم القبول حتى لو تجاوزت النتيجة ٦٠٪.</Text>
            </View>
          </View>
          <View style={styles.separator} />
          <View style={styles.criteriaRow}>
            <AppIcon name="trophy" color={COLORS.gold} size={20} />
            <View style={styles.criteriaCopy}>
              <Text style={styles.criteriaTitle}>التقييم الفني</Text>
              <Text style={styles.criteriaBody}>إتقان التلاوة، وضوح الصوت، حسن الأداء، والالتزام بآداب التلاوة.</Text>
            </View>
          </View>
          <View style={styles.separator} />
          <View style={styles.criteriaRow}>
            <AppIcon name="users" color={COLORS.emerald} size={20} />
            <View style={styles.criteriaCopy}>
              <Text style={styles.criteriaTitle}>اعتماد بشري</Text>
              <Text style={styles.criteriaBody}>المعلم المختص يستمع إلى التسجيل ويعتمد القبول أو يطلب إعادة التسجيل أو يرفضه مع ملاحظات تعليمية.</Text>
            </View>
          </View>
        </PreviewCard>
      </PreviewSection>

      <PreviewCard tone="cream">
        <View style={styles.noticeHeading}>
          <AppIcon name="lock" color={COLORS.gold} size={19} />
          <Text style={styles.noticeTitle}>خصوصيتك أولاً</Text>
        </View>
        <Text style={styles.noticeBody}>يبقى التسجيل خاصاً أثناء المراجعة. ولا يُنشر في مساحة اكتشاف المواهب إلا بعد موافقة المعلم المختص وموافقة ولي الأمر على النشر العام. لا نعرض اسم الطفل الكامل أو بياناته الشخصية للعامة.</Text>
        <View style={styles.statusRow}><PreviewPill label="رفع التسجيل غير مفعّل بعد" tone="muted" /></View>
        <Text style={styles.disabledCopy}>سيُتاح التسجيل عندما تكتمل خدمة الصوت وسياسة موافقة ولي الأمر والحفظ الآمن والحذف.</Text>
        <View style={styles.disabledButton}>
          <AppIcon name="mic" color="#87958E" size={17} />
          <Text style={styles.disabledButtonText}>تسجيل تلاوتي — قريباً</Text>
        </View>
      </PreviewCard>

      <PreviewEmptyState
        icon="book"
        title="كل تلاوة متقنة إنجاز"
        body="حتى إن لم يتم قبول التسجيل للنشر، سيحصل الطالب على ملاحظات تساعده على التحسن."
      />
    </PreviewPage>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  heroIcon: { width: 52, height: 52, borderRadius: 18, backgroundColor: '#FFF2D2', alignItems: 'center', justifyContent: 'center' },
  heroCopy: { flex: 1, alignItems: 'flex-end', gap: 5 },
  heroTitle: { color: COLORS.deep, fontSize: 16, fontWeight: '900', textAlign: 'right' },
  heroBody: { color: COLORS.muted, fontSize: 11, lineHeight: 19, textAlign: 'right' },
  scoreLine: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  scoreLabel: { color: COLORS.text, fontSize: 11, fontWeight: '800' },
  scoreValue: { color: COLORS.gold, fontSize: 22, fontWeight: '900' },
  meterTrack: { height: 9, borderRadius: 9, backgroundColor: '#DCEBE3', overflow: 'hidden' },
  meterFill: { width: '60%', height: '100%', borderRadius: 9, backgroundColor: '#D5A943' },
  note: { color: '#76591D', fontSize: 10, lineHeight: 18, textAlign: 'right' },
  stageRow: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 11 },
  stageNumber: { width: 31, height: 31, borderRadius: 12, backgroundColor: '#EAF5F1', alignItems: 'center', justifyContent: 'center' },
  stageNumberText: { color: COLORS.emerald, fontSize: 13, fontWeight: '900' },
  stageCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  stageTitle: { color: COLORS.text, fontSize: 12, fontWeight: '900' },
  stageDescription: { color: COLORS.muted, fontSize: 10, lineHeight: 18, textAlign: 'right' },
  criteriaRow: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 10 },
  criteriaCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  criteriaTitle: { color: COLORS.text, fontSize: 12, fontWeight: '900' },
  criteriaBody: { color: COLORS.muted, fontSize: 10, lineHeight: 18, textAlign: 'right' },
  separator: { height: 1, backgroundColor: COLORS.border },
  noticeHeading: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  noticeTitle: { color: '#76591D', fontSize: 12, fontWeight: '900' },
  noticeBody: { color: '#6F623F', fontSize: 10, lineHeight: 19, textAlign: 'right' },
  statusRow: { alignItems: 'flex-end' },
  disabledCopy: { color: COLORS.muted, fontSize: 10, lineHeight: 17, textAlign: 'right' },
  disabledButton: { minHeight: 44, borderRadius: 15, backgroundColor: '#EEF1EF', flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8 },
  disabledButtonText: { color: '#87958E', fontSize: 11, fontWeight: '800' },
});

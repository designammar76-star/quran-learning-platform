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
  { number: '١', title: 'إرسال التلاوة', description: 'يرفع الطالب المقطع للمراجعة بعد الاطلاع على سياسة الخصوصية، ولا تُشترط موافقة ولي الأمر لقبول الطلب أو بدء التقييم الفني.' },
  { number: '٢', title: 'مراجعة المعلم', description: 'يستمع معلم مختص إلى التسجيل ويقيّم المخارج وأساسيات التجويد وجودة الأداء.' },
  { number: '٣', title: 'قرار فني يدوي', description: 'يصدر المعلم قرار القبول أو طلب التحسين أو الرفض مع ملاحظات واضحة.' },
];

export default function TalentDiscoveryScreen({ onBack }: { onBack?: () => void } = {}) {
  const navigation = useNavigation<BottomTabNavigationProp<StudentTabParamList>>();

  return (
    <PreviewPage
      role="student"
      title="اكتشاف المواهب"
      subtitle="مساحة نحتفي فيها بإتقان التلاوة وجمال الأداء."
      onBack={onBack ?? (() => navigation.navigate('Home'))}
    >
      <PreviewCard tone="mint">
        <View style={styles.heroRow}>
          <View style={styles.heroIcon}>
            <AppIcon name="sparkles" color="#A77B24" size={27} />
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.heroTitle}>صوتك الجميل يستحق أن يُسمع</Text>
            <Text style={styles.heroBody}>أرسل تلاوتك إلى المعلمين المختصين لتحصل على تقييم فني عادل وملاحظات تساعدك على التطور.</Text>
          </View>
        </View>
        <View style={styles.scoreLine}>
          <Text style={styles.scoreLabel}>الحد الأدنى للإتقان</Text>
          <Text style={styles.scoreValue}>٦٠٪</Text>
        </View>
        <View style={styles.meterTrack}><View style={styles.meterFill} /></View>
        <Text style={styles.note}>النسبة وحدها لا تكفي: سلامة مخارج الحروف وصحة أساسيات التجويد شرطان إلزاميان لا يمكن تجاوزهما.</Text>
      </PreviewCard>

      <PreviewSection title="رحلة تسجيلك" subtitle="قبول التسجيل للمراجعة منفصل عن قرار نشره للعامة.">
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

      <PreviewSection title="معايير التقييم" subtitle="القرار النهائي لمعلم مختص، وليس لخوارزمية آلية.">
        <PreviewCard>
          <View style={styles.criteriaRow}>
            <AppIcon name="shield" color={COLORS.emerald} size={20} />
            <View style={styles.criteriaCopy}>
              <Text style={styles.criteriaTitle}>شروط إلزامية</Text>
              <Text style={styles.criteriaBody}>سلامة مخارج الحروف وصحة أساسيات التجويد. الإخفاق في أي منهما يمنع القبول الفني حتى لو تجاوزت النتيجة ٦٠٪.</Text>
            </View>
          </View>
          <View style={styles.separator} />
          <View style={styles.criteriaRow}>
            <AppIcon name="trophy" color={COLORS.gold} size={20} />
            <View style={styles.criteriaCopy}>
              <Text style={styles.criteriaTitle}>التقييم الفني</Text>
              <Text style={styles.criteriaBody}>صحة التلاوة والضبط، وضوح الصوت، حسن الأداء وجمال الصوت، والالتزام بآداب التلاوة.</Text>
            </View>
          </View>
          <View style={styles.separator} />
          <View style={styles.criteriaRow}>
            <AppIcon name="users" color={COLORS.emerald} size={20} />
            <View style={styles.criteriaCopy}>
              <Text style={styles.criteriaTitle}>مراجعة بشرية</Text>
              <Text style={styles.criteriaBody}>المعلم المختص يستمع إلى التسجيل بنفسه ويوثق الدرجة وملاحظاته وقراره.</Text>
            </View>
          </View>
        </PreviewCard>
      </PreviewSection>

      <PreviewSection title="كيف ستصلك النتيجة؟" subtitle="مثال تعليمي يوضح شكل التغذية الراجعة بعد مراجعة المعلم.">
        <PreviewCard>
          <View style={styles.reportHeader}>
            <View style={styles.reportCopy}>
              <Text style={styles.criteriaTitle}>تقرير مراجعة توضيحي</Text>
              <Text style={styles.stageDescription}>سورة الناس · نموذج افتراضي</Text>
            </View>
            <PreviewPill label="يحتاج إلى تحسين" tone="gold" />
          </View>
          <View style={styles.reportScore}>
            <Text style={styles.reportScoreLabel}>النتيجة الرقمية</Text>
            <Text style={styles.reportScoreValue}>٧٤ / ١٠٠</Text>
          </View>
          <View style={styles.reportGateRow}>
            <Text style={styles.reportGateValue}>اجتاز</Text>
            <Text style={styles.reportGateLabel}>سلامة مخارج الحروف</Text>
          </View>
          <View style={styles.reportGateRow}>
            <Text style={styles.reportGateWarning}>يحتاج إلى مراجعة</Text>
            <Text style={styles.reportGateLabel}>أساسيات التجويد</Text>
          </View>
          <View style={styles.reportFeedback}>
            <Text style={styles.criteriaTitle}>ملاحظة المعلم</Text>
            <Text style={styles.criteriaBody}>أحسنت في وضوح القراءة. راجع أحكام النون الساكنة والتنوين، ثم أعد المحاولة بهدوء.</Text>
          </View>
          <Text style={styles.reportDisclaimer}>هذا مثال افتراضي فقط. تجاوز ٦٠ نقطة لا يعني القبول الفني إذا لم تُجتز البوابتان الإلزاميتان.</Text>
        </PreviewCard>
      </PreviewSection>

      <PreviewCard tone="cream">
        <View style={styles.noticeHeading}>
          <AppIcon name="lock" color={COLORS.gold} size={19} />
          <Text style={styles.noticeTitle}>خصوصيتك أولاً</Text>
        </View>
        <Text style={styles.noticeBody}>يبقى التسجيل خاصاً أثناء المراجعة، ولا يظهر للعامة بمجرد إرساله أو اجتيازه التقييم الفني. قرار النشر منفصل عن قبول التلاوة، ويخضع لمراجعة الخصوصية والتحقق من الأذونات والمتطلبات القانونية اللازمة بحسب العمر والبلد.</Text>
        <View style={styles.statusRow}><PreviewPill label="رفع التسجيل غير مفعّل بعد" tone="muted" /></View>
        <Text style={styles.disabledCopy}>سيُتاح التسجيل بعد تجهيز الحفظ الآمن، وصلاحيات المعلمين، وسياسة الاحتفاظ والحذف والإبلاغ.</Text>
        <View style={styles.disabledButton}>
          <AppIcon name="mic" color="#87958E" size={17} />
          <Text style={styles.disabledButtonText}>تسجيل تلاوتي — قريباً</Text>
        </View>
      </PreviewCard>

      <PreviewEmptyState
        icon="book"
        title="كل تلاوة متقنة إنجاز"
        body="إذا احتاجت تلاوتك إلى تحسين، ستحصل على ملاحظات تعليمية تساعدك على التقدم."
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
  reportHeader: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  reportCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  reportScore: { backgroundColor: '#F0F8F4', borderRadius: 13, padding: 11, gap: 3 },
  reportScoreLabel: { color: COLORS.muted, fontSize: 9, textAlign: 'right' },
  reportScoreValue: { color: COLORS.deep, fontSize: 21, fontWeight: '900', textAlign: 'right' },
  reportGateRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  reportGateLabel: { color: COLORS.text, fontSize: 10, fontWeight: '800' },
  reportGateValue: { color: COLORS.emerald, fontSize: 10, fontWeight: '900' },
  reportGateWarning: { color: '#A77B24', fontSize: 10, fontWeight: '900' },
  reportFeedback: { backgroundColor: '#F8FAF8', borderRadius: 12, padding: 11, gap: 6 },
  reportDisclaimer: { color: COLORS.muted, fontSize: 9, lineHeight: 16, textAlign: 'right' },
  noticeHeading: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  noticeTitle: { color: '#76591D', fontSize: 12, fontWeight: '900' },
  noticeBody: { color: '#6F623F', fontSize: 10, lineHeight: 19, textAlign: 'right' },
  statusRow: { alignItems: 'flex-end' },
  disabledCopy: { color: COLORS.muted, fontSize: 10, lineHeight: 17, textAlign: 'right' },
  disabledButton: { minHeight: 44, borderRadius: 15, backgroundColor: '#EEF1EF', flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8 },
  disabledButtonText: { color: '#87958E', fontSize: 11, fontWeight: '800' },
});

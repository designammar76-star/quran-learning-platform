import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { TeacherTabParamList } from '../../navigation/types';
import { AppIcon } from '../../components/app-icon';
import {
  PreviewCard,
  PreviewPage,
  PreviewPill,
  PreviewRow,
  PreviewSection,
} from '../../components/preview-ui';

type CriterionKey = 'accuracy' | 'clarity' | 'performance' | 'etiquette';
type Decision = 'technically_approved' | 'needs_resubmission' | 'technically_rejected';
type GateValue = 'pass' | 'fail' | null;

const criteria: { key: CriterionKey; label: string; max: number; description: string }[] = [
  { key: 'accuracy', label: 'صحة التلاوة والضبط', max: 40, description: 'سلامة القراءة والضبط العام للآيات.' },
  { key: 'clarity', label: 'وضوح التسجيل وثباته', max: 20, description: 'وضوح الصوت وخلوه من التشويش المؤثر.' },
  { key: 'performance', label: 'حسن الأداء وجمال الصوت', max: 25, description: 'جودة الأداء دون تقديم جمال الصوت على صحة التلاوة.' },
  { key: 'etiquette', label: 'آداب التلاوة', max: 15, description: 'الالتزام بآداب التلاوة والوقار.' },
];

const initialScores: Record<CriterionKey, number> = {
  accuracy: 0,
  clarity: 0,
  performance: 0,
  etiquette: 0,
};

const queue = [
  { id: 'request-01', student: 'طالب تجريبي ١', surah: 'الفاتحة', submitted: 'طلب توضيحي · لا يحتوي على ملف صوتي' },
  { id: 'request-02', student: 'طالب تجريبي ٢', surah: 'الناس', submitted: 'طلب توضيحي · لا يحتوي على ملف صوتي' },
];

const decisionLabels: Record<Decision, string> = {
  technically_approved: 'قبول فني',
  needs_resubmission: 'طلب تحسين / إعادة',
  technically_rejected: 'رفض مسبب',
};

export default function TeacherRecitationsScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<TeacherTabParamList>>();
  const [selectedId, setSelectedId] = useState(queue[0].id);
  const [scores, setScores] = useState<Record<CriterionKey, number>>(initialScores);
  const [makharij, setMakharij] = useState<GateValue>(null);
  const [tajweed, setTajweed] = useState<GateValue>(null);
  const [feedback, setFeedback] = useState('');
  const [savedDecision, setSavedDecision] = useState<Decision | null>(null);

  const selected = useMemo(() => queue.find((item) => item.id === selectedId) ?? queue[0], [selectedId]);
  const total = criteria.reduce((sum, criterion) => sum + scores[criterion.key], 0);
  const gatesComplete = makharij !== null && tajweed !== null;
  const eligible = total >= 60 && makharij === 'pass' && tajweed === 'pass';
  const feedbackRequired = feedback.trim().length >= 8;

  const chooseRequest = (id: string) => {
    setSelectedId(id);
    setScores(initialScores);
    setMakharij(null);
    setTajweed(null);
    setFeedback('');
    setSavedDecision(null);
  };

  const updateScore = (key: CriterionKey, delta: number, max: number) => {
    setScores((current) => ({
      ...current,
      [key]: Math.max(0, Math.min(max, current[key] + delta)),
    }));
    setSavedDecision(null);
  };

  const saveDecision = (decision: Decision) => {
    if (!gatesComplete) {
      Alert.alert('استكمال التقييم', 'يجب تسجيل نتيجة سلامة المخارج وأساسيات التجويد أولاً.');
      return;
    }
    if (decision === 'technically_approved' && !eligible) {
      Alert.alert('لا يمكن اعتماد القبول الفني', 'يشترط بلوغ ٦٠٪ واجتياز بوابتي المخارج والتجويد معاً.');
      return;
    }
    if (!feedbackRequired) {
      Alert.alert('أضف ملاحظات تعليمية', 'اكتب ملاحظة واضحة لا تقل عن ٨ أحرف قبل اعتماد القرار.');
      return;
    }
    setSavedDecision(decision);
    Alert.alert('حُفظ القرار محلياً', 'هذه معاينة تفاعلية فقط؛ لم يُرسل القرار إلى خادم ولم يُحفظ في حساب حقيقي.');
  };

  return (
    <PreviewPage
      role="teacher"
      title="مركز التسميع والتقييم"
      subtitle="مراجعة يدوية منظمة مع بوابات قبول مستقلة."
      onBack={() => navigation.navigate('Home')}
    >
      <PreviewCard tone="cream">
        <View style={styles.noticeHeading}>
          <AppIcon name="mic" color="#A77B24" size={23} />
          <Text style={styles.noticeTitle}>التسجيل الصوتي غير مفعّل</Text>
        </View>
        <Text style={styles.noticeBody}>هذه بيئة معاينة محلية ببيانات افتراضية. لا توجد ملفات صوتية أو تسجيل أو تشغيل أو تنزيل أو رفع إلى خادم. سيبقى ذلك معطلاً حتى تجهيز التخزين الآمن وصلاحيات الوصول والاحتفاظ والحذف.</Text>
      </PreviewCard>

      <PreviewSection title="طابور المراجعة" subtitle="طلبات توضيحية فقط، وليست طلبات طلاب حقيقيين." trailing="٢ طلب">
        {queue.map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityState={{ selected: selectedId === item.id }}
            onPress={() => chooseRequest(item.id)}
            style={({ pressed }) => [styles.queueItem, selectedId === item.id && styles.queueItemSelected, pressed && styles.pressed]}
          >
            <View style={styles.queueIcon}><AppIcon name="mic" color="#087C68" size={20} /></View>
            <View style={styles.queueCopy}>
              <Text style={styles.student}>{item.student}</Text>
              <Text style={styles.surah}>سورة {item.surah}</Text>
              <Text style={styles.queueMeta}>{item.submitted}</Text>
            </View>
            <PreviewPill label={savedDecision && selectedId === item.id ? decisionLabels[savedDecision] : 'بانتظار المراجعة'} tone={savedDecision && selectedId === item.id ? 'green' : 'muted'} />
          </Pressable>
        ))}
      </PreviewSection>

      <PreviewSection title="نموذج التقييم اليدوي" subtitle="الدرجات والقرار هنا محليان ولا يمثلان تقييماً فعلياً.">
        <PreviewCard>
          <View style={styles.reviewHeader}>
            <View style={styles.sessionCopy}>
              <Text style={styles.student}>{selected.student}</Text>
              <Text style={styles.surah}>سورة {selected.surah} · طلب تجريبي</Text>
            </View>
            <PreviewPill label="لا يوجد صوت للمراجعة" tone="gold" />
          </View>

          <View style={styles.totalPanel}>
            <Text style={styles.totalLabel}>المجموع الرقمي</Text>
            <Text style={styles.totalValue}>{total} / 100</Text>
            <View style={styles.totalTrack}><View style={[styles.totalFill, { width: total + '%' }]} /></View>
            <Text style={styles.totalHint}>{total >= 60 ? 'تجاوز الحد الرقمي الأدنى' : 'المطلوب ٦٠ نقطة على الأقل'}</Text>
          </View>

          <Text style={styles.formTitle}>عناصر العلامة (١٠٠ نقطة)</Text>
          {criteria.map((criterion) => (
            <View key={criterion.key} style={styles.criterion}>
              <View style={styles.criterionTop}>
                <Text style={styles.scoreText}>{scores[criterion.key]} / {criterion.max}</Text>
                <Text style={styles.criterionTitle}>{criterion.label}</Text>
              </View>
              <Text style={styles.criterionDescription}>{criterion.description}</Text>
              <View style={styles.stepper}>
                <Pressable accessibilityRole="button" accessibilityLabel={'زيادة درجة ' + criterion.label} onPress={() => updateScore(criterion.key, 5, criterion.max)} style={styles.stepButton}><Text style={styles.stepText}>+</Text></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={'إنقاص درجة ' + criterion.label} onPress={() => updateScore(criterion.key, -5, criterion.max)} style={styles.stepButton}><Text style={styles.stepText}>−</Text></Pressable>
                <Text style={styles.stepHint}>تغيير بمقدار ٥ نقاط</Text>
              </View>
            </View>
          ))}

          <View style={styles.gateBlock}>
            <Text style={styles.formTitle}>بوابتا القبول الإلزاميتان</Text>
            <GateSelector title="سلامة مخارج الحروف" value={makharij} onChange={(value) => { setMakharij(value); setSavedDecision(null); }} />
            <GateSelector title="صحة أساسيات التجويد" value={tajweed} onChange={(value) => { setTajweed(value); setSavedDecision(null); }} />
            <Text style={styles.gateHint}>لا تعوّض العلامة الرقمية عن الإخفاق في أي بوابة إلزامية.</Text>
          </View>

          <View style={styles.decisionBlock}>
            <Text style={styles.formTitle}>ملاحظات المعلم</Text>
            <TextInput
              accessibilityLabel="ملاحظات التقييم"
              value={feedback}
              onChangeText={(value) => { setFeedback(value); setSavedDecision(null); }}
              placeholder="اكتب ملاحظات تعليمية واضحة..."
              placeholderTextColor="#92A099"
              multiline
              textAlign="right"
              style={styles.feedbackInput}
            />
            <Text style={styles.gateHint}>الملاحظات مطلوبة قبل اعتماد أي قرار.</Text>
            <Text style={styles.formTitle}>القرار البشري النهائي</Text>
            <DecisionButton label="قبول فني" tone="green" disabled={!eligible || !gatesComplete || !feedbackRequired} onPress={() => saveDecision('technically_approved')} />
            <DecisionButton label="طلب تحسين / إعادة التسجيل" tone="gold" disabled={!gatesComplete || !feedbackRequired} onPress={() => saveDecision('needs_resubmission')} />
            <DecisionButton label="رفض مسبب" tone="red" disabled={!gatesComplete || !feedbackRequired} onPress={() => saveDecision('technically_rejected')} />
            {savedDecision ? (
              <View style={styles.savedNotice}>
                <PreviewPill label="تم اعتماد القرار في المعاينة" tone="green" />
                <Text style={styles.savedText}>{decisionLabels[savedDecision]} · {total}/100</Text>
              </View>
            ) : null}
          </View>
        </PreviewCard>
      </PreviewSection>

      <PreviewSection title="قواعد سير العمل">
        <PreviewCard tone="mint">
          <PreviewRow label="القبول الفني" value="٦٠٪ + اجتياز البوابتين" icon="shield" />
          <PreviewRow label="قرار المعلم" value="يدوي مع ملاحظات" icon="check" />
          <PreviewRow label="النشر العام" value="مرحلة مستقلة لاحقة" />
          <Text style={styles.ruleText}>لا تُشترط موافقة ولي الأمر لقبول الطلب أو بدء التقييم الفني أو إدراجه في طابور المراجعة. ولا يعني القبول الفني السماح بالنشر العام.</Text>
        </PreviewCard>
      </PreviewSection>
    </PreviewPage>
  );
}

function GateSelector({ title, value, onChange }: { title: string; value: GateValue; onChange: (value: GateValue) => void }) {
  return (
    <View style={styles.gateRow}>
      <Text style={styles.gateTitle}>{title}</Text>
      <View style={styles.gateActions}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: value === 'pass' }} onPress={() => onChange('pass')} style={[styles.gateButton, value === 'pass' && styles.gatePass]}><Text style={[styles.gateButtonText, value === 'pass' && styles.gateSelectedText]}>اجتاز</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: value === 'fail' }} onPress={() => onChange('fail')} style={[styles.gateButton, value === 'fail' && styles.gateFail]}><Text style={[styles.gateButtonText, value === 'fail' && styles.gateSelectedText]}>لم يجتز</Text></Pressable>
      </View>
    </View>
  );
}

function DecisionButton({ label, tone, disabled, onPress }: { label: string; tone: 'green' | 'gold' | 'red'; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.decisionButton, tone === 'green' && styles.decisionGreen, tone === 'gold' && styles.decisionGold, tone === 'red' && styles.decisionRed, disabled && styles.decisionDisabled]}>
      <Text style={[styles.decisionText, tone === 'gold' && styles.decisionGoldText, tone === 'red' && styles.decisionRedText, disabled && styles.decisionDisabledText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  noticeHeading: { flexDirection: 'row-reverse', alignItems: 'center', gap: 9 },
  noticeTitle: { color: '#76591D', fontSize: 13, fontWeight: '900', textAlign: 'right' },
  noticeBody: { color: '#6F623F', fontSize: 10, lineHeight: 19, textAlign: 'right' },
  queueItem: { minHeight: 76, backgroundColor: '#FFFFFF', borderColor: '#E2ECE7', borderWidth: 1, borderRadius: 17, padding: 11, flexDirection: 'row-reverse', alignItems: 'center', gap: 9 },
  queueItemSelected: { borderColor: '#087C68', backgroundColor: '#F0F8F4' },
  queueIcon: { width: 39, height: 39, borderRadius: 13, backgroundColor: '#EAF5F1', alignItems: 'center', justifyContent: 'center' },
  queueCopy: { flex: 1, alignItems: 'flex-end', gap: 3 },
  queueMeta: { color: '#87958E', fontSize: 8, textAlign: 'right' },
  reviewHeader: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sessionCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  student: { color: '#173A32', fontSize: 12, fontWeight: '900' },
  surah: { color: '#75847E', fontSize: 9 },
  totalPanel: { backgroundColor: '#F0F8F4', borderRadius: 15, padding: 13, gap: 6 },
  totalLabel: { color: '#64756F', fontSize: 10, textAlign: 'right' },
  totalValue: { color: '#064C40', fontSize: 24, fontWeight: '900', textAlign: 'right' },
  totalTrack: { height: 8, borderRadius: 8, backgroundColor: '#DCEBE3', overflow: 'hidden' },
  totalFill: { height: '100%', backgroundColor: '#087C68', borderRadius: 8 },
  totalHint: { color: '#64756F', fontSize: 9, textAlign: 'right' },
  formTitle: { color: '#173A32', fontSize: 12, fontWeight: '900', textAlign: 'right' },
  criterion: { borderBottomWidth: 1, borderBottomColor: '#EEF2EF', paddingVertical: 8, gap: 5 },
  criterionTop: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  criterionTitle: { color: '#173A32', fontSize: 11, fontWeight: '800' },
  criterionDescription: { color: '#75847E', fontSize: 9, textAlign: 'right' },
  scoreText: { color: '#087C68', fontSize: 11, fontWeight: '900' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepButton: { width: 34, height: 32, borderRadius: 10, backgroundColor: '#EAF5F1', alignItems: 'center', justifyContent: 'center' },
  stepText: { color: '#087C68', fontSize: 18, fontWeight: '900' },
  stepHint: { color: '#87958E', fontSize: 9 },
  gateBlock: { backgroundColor: '#FFFCF4', borderWidth: 1, borderColor: '#EEE4C9', borderRadius: 14, padding: 11, gap: 10 },
  gateRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  gateTitle: { color: '#173A32', fontSize: 10, fontWeight: '800', flex: 1, textAlign: 'right' },
  gateActions: { flexDirection: 'row', gap: 6 },
  gateButton: { borderWidth: 1, borderColor: '#DDE7E1', borderRadius: 9, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: '#FFFFFF' },
  gatePass: { backgroundColor: '#087C68', borderColor: '#087C68' },
  gateFail: { backgroundColor: '#A34D43', borderColor: '#A34D43' },
  gateButtonText: { color: '#64756F', fontSize: 9, fontWeight: '800' },
  gateSelectedText: { color: '#FFFFFF' },
  gateHint: { color: '#75847E', fontSize: 9, lineHeight: 16, textAlign: 'right' },
  decisionBlock: { gap: 9 },
  feedbackInput: { minHeight: 86, borderWidth: 1, borderColor: '#DDE7E1', borderRadius: 13, padding: 11, color: '#173A32', fontSize: 11, textAlignVertical: 'top', backgroundColor: '#FFFFFF' },
  decisionButton: { minHeight: 43, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  decisionGreen: { backgroundColor: '#087C68', borderColor: '#087C68' },
  decisionGold: { backgroundColor: '#FFF6DF', borderColor: '#EEDDAF' },
  decisionRed: { backgroundColor: '#FCEDEB', borderColor: '#EED1CD' },
  decisionDisabled: { backgroundColor: '#EEF1EF', borderColor: '#E4E9E6' },
  decisionText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  decisionGoldText: { color: '#8F6A22' },
  decisionRedText: { color: '#A34D43' },
  decisionDisabledText: { color: '#9AA59F' },
  savedNotice: { alignItems: 'flex-end', gap: 5, backgroundColor: '#F0F8F4', borderRadius: 12, padding: 10 },
  savedText: { color: '#087C68', fontSize: 10, fontWeight: '800' },
  ruleText: { color: '#64756F', fontSize: 10, lineHeight: 18, textAlign: 'right' },
  pressed: { opacity: 0.75 },
});

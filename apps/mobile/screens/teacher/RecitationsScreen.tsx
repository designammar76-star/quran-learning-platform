import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { TeacherTabParamList } from '../../navigation/types';
import { AppIcon } from '../../components/app-icon';
import { PreviewCard, PreviewEmptyState, WorkspacePage, PreviewPill, PreviewSection } from '../../components/preview-ui';
import { useAuth } from '../../src/auth/auth-provider';
import { fetchAssignedTalentReviews, submitTalentReviewAssessment } from '../../src/api/talent-reviews';
import type { TalentReviewRequest } from '../../src/api/talent-reviews';
import { createRecitationPlaybackUrl, fetchTeacherMemorizationAttempts, reviewTeacherMemorizationAttempt } from '../../src/api/quran-journey';
import type { TeacherMemorizationAttempt } from '../../src/api/quran-journey';

type Criterion = 'accuracy' | 'clarity' | 'performance' | 'etiquette';
type Decision = 'technically_approved' | 'needs_resubmission' | 'technically_rejected';
type Gate = 'pass' | 'fail' | null;
const criteria: { key: Criterion; label: string; description: string }[] = [
  { key: 'accuracy', label: 'صحة التلاوة والضبط', description: 'سلامة القراءة والضبط العام للآيات.' },
  { key: 'clarity', label: 'وضوح التسجيل وثباته', description: 'وضوح الصوت وخلوه من التشويش المؤثر.' },
  { key: 'performance', label: 'حسن الأداء وجمال الصوت', description: 'جودة الأداء دون تقديم جمال الصوت على صحة التلاوة.' },
  { key: 'etiquette', label: 'آداب التلاوة', description: 'الالتزام بآداب التلاوة والوقار.' },
];
const decisionLabels: Record<Decision, string> = {
  technically_approved: 'قبول فني', needs_resubmission: 'طلب تحسين / إعادة', technically_rejected: 'رفض مسبب',
};

export default function TeacherRecitationsScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<TeacherTabParamList>>();
  const { session } = useAuth();
  const token = session?.access_token;
  const [requests, setRequests] = useState<TalentReviewRequest[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scores, setScores] = useState<Record<Criterion, number>>({ accuracy: 0, clarity: 0, performance: 0, etiquette: 0 });
  const [makharij, setMakharij] = useState<Gate>(null);
  const [tajweed, setTajweed] = useState<Gate>(null);
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [memorizationAttempts, setMemorizationAttempts] = useState<TeacherMemorizationAttempt[]>([]);
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(null);
  const [memorizationFeedback, setMemorizationFeedback] = useState('');
  const [memorizationSaving, setMemorizationSaving] = useState(false);
  const [openingAudio, setOpeningAudio] = useState(false);

  const refresh = useCallback(async () => {
    if (!token) { setRequests([]); setMemorizationAttempts([]); setSelectedAttemptId(null); setLoading(false); return; }
    setError(null);
    try {
      const [rows, attempts] = await Promise.all([fetchAssignedTalentReviews(token), fetchTeacherMemorizationAttempts(token)]);
      setRequests(rows);
      setMemorizationAttempts(attempts);
      setSelectedAttemptId(current => attempts.some(item => item.id === current) ? current : attempts[0]?.id ?? null);
      setSelectedId(current => rows.some(row => row.id === current) ? current : rows[0]?.id ?? null);
    } catch { setError('تعذر تحميل الطلبات المسندة. تحقق من الاتصال ثم أعد المحاولة.'); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => { setRequests([]); setSelectedId(null); setMemorizationAttempts([]); setSelectedAttemptId(null); setMemorizationFeedback(''); setLoading(true); void refresh(); }, [refresh]);

  const selected = useMemo(() => requests.find(item => item.id === selectedId) ?? null, [requests, selectedId]);
  const gatesComplete = makharij !== null && tajweed !== null;
  const canApprove = makharij === 'pass' && tajweed === 'pass';
  const resetForm = () => {
    setScores({ accuracy: 0, clarity: 0, performance: 0, etiquette: 0 });
    setMakharij(null); setTajweed(null); setFeedback('');
  };
  const chooseRequest = (id: string) => { setSelectedId(id); resetForm(); };

  const saveDecision = async (decision: Decision) => {
    if (!token || !selected || saving) return;
    if (!gatesComplete) { Alert.alert('استكمال التقييم', 'سجّل نتيجة المخارج والتجويد أولاً.'); return; }
    if (decision === 'technically_approved' && !canApprove) {
      Alert.alert('لا يمكن اعتماد القبول الفني', 'يشترط اجتياز بوابتي المخارج والتجويد معاً.'); return;
    }
    if (!feedback.trim()) { Alert.alert('أضف ملاحظات تعليمية', 'الملاحظات مطلوبة قبل إرسال القرار.'); return; }
    setSaving(true);
    try {
      await submitTalentReviewAssessment(token, selected.id, {
        scores, gates: { makharij, tajweed }, feedback: feedback.trim(),
        decision, expectedVersion: selected.version,
      });
      Alert.alert('تم حفظ التقييم', 'سُجل القرار الفني في الخادم. النشر العام مسار مستقل.');
      resetForm();
      await refresh();
    } catch (e) {
      const code = (e as { code?: string }).code;
      Alert.alert('تعذر حفظ التقييم',
        code === 'TALENT_REVIEW_STALE_OR_NOT_ASSESSABLE' || code === 'TALENT_REVIEW_ASSESSMENT_CONFLICT'
          ? 'تغير الطلب أو تمت مراجعته. حدّث القائمة قبل المتابعة.'
          : 'لم يُحفظ القرار. تحقق من صلاحية الإسناد والاتصال ثم أعد المحاولة.');
      await refresh();
    } finally { setSaving(false); }
  };

  const selectedAttempt = memorizationAttempts.find(item => item.id === selectedAttemptId) ?? null;
  const playAudioAsset = async (assetId: string) => {
    if (!token || !assetId || openingAudio) return;
    setOpeningAudio(true);
    try {
      const result = await createRecitationPlaybackUrl(token,assetId);
      await Linking.openURL(result.playbackUrl);
    } catch {
      Alert.alert('تعذر تشغيل التسجيل','قد يكون التسجيل محذوفًا أو انتهت صلاحيته أو لم يعد مسندًا إلى حسابك.');
    } finally { setOpeningAudio(false); }
  };
  const playAttemptAudio = async () => {
    if (selectedAttempt?.audioAssetId) await playAudioAsset(selectedAttempt.audioAssetId);
  };

  const saveMemorizationDecision = async (decision: 'passed' | 'needs_revision' | 'rejected') => {
    if (!token || !selectedAttempt || memorizationSaving) return;
    if (!memorizationFeedback.trim()) { Alert.alert('ملاحظات المعلم مطلوبة', 'اكتب ملاحظات واضحة قبل حفظ القرار.'); return; }
    setMemorizationSaving(true);
    try {
      const result = await reviewTeacherMemorizationAttempt(token, selectedAttempt.id, selectedAttempt.version, decision, memorizationFeedback.trim());
      Alert.alert('تم حفظ قرار التسميع', result.stageCompleted ? 'اعتمد الخادم المرحلة وفتح المرحلة التالية.' : 'تم تسجيل القرار وإعادة المرحلة للطالب للمراجعة.');
      setMemorizationFeedback('');
      await refresh();
    } catch {
      Alert.alert('تعذر حفظ القرار', 'قد تكون المحاولة تغيرت أو لم تعد مسندة إليك. حدّث القائمة ثم حاول مجدداً.');
      await refresh();
    } finally { setMemorizationSaving(false); }
  };

  return (
    <WorkspacePage role="teacher" title="مركز التسميع والتقييم" subtitle="طلبات مسندة إليك وتقييم يدوي محفوظ على الخادم."
      onBack={() => navigation.navigate('Home')}>
      <PreviewCard tone="cream">
        <View style={styles.noticeHeading}><AppIcon name="mic" color="#A77B24" size={22} /><Text style={styles.noticeTitle}>ملفات الصوت غير مفعّلة</Text></View>
        <Text style={styles.noticeBody}>هذه المرحلة تعرض بيانات الطلبات وتتيح توثيق التقييم الفني فقط. لا يوجد رفع أو تشغيل أو تنزيل أو تخزين للتسجيلات حتى استكمال ضوابط حماية الصوت والخصوصية.</Text>
      </PreviewCard>
      <PreviewSection title="الطلبات المسندة" subtitle="تعرض هذه القائمة الطلبات المسندة إلى حساب المعلم الحالي فقط." trailing={String(requests.length)}>
        {loading ? <ActivityIndicator color="#087C68" /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {!loading && requests.length === 0 && !error ? <PreviewEmptyState icon="book" title="لا توجد طلبات مسندة" body="ستظهر هنا الطلبات التي تسندها الإدارة إلى حسابك." /> : null}
        {requests.map(item => <Pressable key={item.id} onPress={() => chooseRequest(item.id)}
          accessibilityRole="button" accessibilityState={{ selected: selectedId === item.id }}
          style={[styles.queueItem, selectedId === item.id && styles.queueSelected]}>
          <View style={styles.queueIcon}><AppIcon name="clipboard" color="#087C68" size={19} /></View>
          <View style={styles.queueCopy}>
            <Text style={styles.queueTitle}>طلب مراجعة · {item.id.slice(0, 8)}</Text>
            <Text style={styles.queueMeta}>الفئة العمرية: {item.ageBand ?? 'غير محددة'} · الإصدار {item.version}</Text>
          </View>
          <PreviewPill label="بانتظار التقييم" tone="muted" />
        </Pressable>)}
        <Pressable accessibilityRole="button" onPress={() => { setLoading(true); void refresh(); }} style={styles.refreshButton}>
          <AppIcon name="clock" color="#087C68" size={15} /><Text style={styles.refreshText}>تحديث القائمة</Text>
        </Pressable>
      </PreviewSection>
      {selected ? <PreviewSection title="نموذج التقييم اليدوي" subtitle="لا يوجد مجموع نهائي أو عتبة رقمية معتمدة حالياً.">
        <PreviewCard>
          <Text style={styles.selectedTitle}>طلب {selected.id}</Text>
          {selected.audioAssetId ? <Pressable disabled={openingAudio} onPress={() => void playAudioAsset(selected.audioAssetId!)} style={styles.refreshButton}><AppIcon name="mic" color="#087C68" size={15} /><Text style={styles.refreshText}>{openingAudio ? 'جارٍ تجهيز رابط التشغيل...' : 'تشغيل تسجيل الموهبة · رابط مؤقت'}</Text></Pressable> : <Text style={styles.helper}>لا يوجد تسجيل صوتي مرفق بهذا الطلب بعد.</Text>
          <Text style={styles.helper}>أدخل درجة مستقلة لكل معيار من ٠ إلى ١٠٠. لا تُجمع الدرجات ولا يُشتق منها قرار آلي.</Text>
          {criteria.map(item => <View key={item.key} style={styles.criterion}>
            <View style={styles.criterionTop}><Text style={styles.score}>{scores[item.key]} / 100</Text><Text style={styles.criterionTitle}>{item.label}</Text></View>
            <Text style={styles.helper}>{item.description}</Text>
            <View style={styles.stepper}>
              <Pressable accessibilityRole="button" accessibilityLabel={'زيادة ' + item.label} onPress={() => setScores(current => ({ ...current, [item.key]: Math.min(100, current[item.key] + 5) }))} style={styles.stepButton}><Text style={styles.stepText}>+</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={'إنقاص ' + item.label} onPress={() => setScores(current => ({ ...current, [item.key]: Math.max(0, current[item.key] - 5) }))} style={styles.stepButton}><Text style={styles.stepText}>−</Text></Pressable>
            </View>
          </View>)}
          <View style={styles.gateBlock}>
            <Text style={styles.criterionTitle}>البوابتان الإلزاميتان</Text>
            <GateSelector title="سلامة مخارج الحروف" value={makharij} onChange={setMakharij} />
            <GateSelector title="صحة أساسيات التجويد" value={tajweed} onChange={setTajweed} />
            <Text style={styles.helper}>لا يمكن اختيار القبول الفني إذا لم تجتز التلاوة البوابتين.</Text>
          </View>
          <Text style={styles.criterionTitle}>ملاحظات المعلم</Text>
          <TextInput value={feedback} onChangeText={setFeedback} multiline textAlign="right" accessibilityLabel="ملاحظات التقييم"
            placeholder="اكتب ملاحظات تعليمية واضحة..." placeholderTextColor="#92A099" style={styles.feedback} maxLength={2000} />
          <DecisionButton label={decisionLabels.technically_approved} disabled={!gatesComplete || !canApprove || !feedback.trim() || saving} onPress={() => void saveDecision('technically_approved')} />
          <DecisionButton label={decisionLabels.needs_resubmission} disabled={!gatesComplete || !feedback.trim() || saving} onPress={() => void saveDecision('needs_resubmission')} tone="gold" />
          <DecisionButton label={decisionLabels.technically_rejected} disabled={!gatesComplete || !feedback.trim() || saving} onPress={() => void saveDecision('technically_rejected')} tone="red" />
          {saving ? <ActivityIndicator color="#087C68" /> : null}
        </PreviewCard>
      </PreviewSection> : null}
      <PreviewSection title="محاولات الحفظ والتسميع المباشر" subtitle="اعتماد المرحلة لا يتم إلا من حساب المعلم المعتمد والخادم." trailing={String(memorizationAttempts.length)}>
        {memorizationAttempts.length === 0 ? <PreviewEmptyState icon="book" title="لا توجد محاولات بانتظارك" body="ستظهر هنا محاولات الطلاب المرتبطين بك بعد إرسالها." /> : null}
        {memorizationAttempts.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: selectedAttemptId === item.id }} onPress={() => { setSelectedAttemptId(item.id); setMemorizationFeedback(''); }} style={[styles.queueItem, selectedAttemptId === item.id && styles.queueSelected]}>
          <View style={styles.queueIcon}><AppIcon name="book" color="#087C68" size={19} /></View>
          <View style={styles.queueCopy}><Text style={styles.queueTitle}>{item.studentName} · {item.surahName}</Text><Text style={styles.queueMeta}>المرحلة {item.stageNumber} · {item.ageBand ?? 'العمر غير محدد'} · الإصدار {item.version}</Text></View>
          <PreviewPill label="تسميع مباشر" tone="gold" />
        </Pressable>)}
        {selectedAttempt ? <PreviewCard>
          <Text style={styles.selectedTitle}>تقييم تسميع {selectedAttempt.studentName}</Text>
          <Text style={styles.helper}>استمع إلى الطالب في جلسة التسميع المباشر، ثم اختر قرارك التعليمي. لا يُستخدم قرار آلي أو حد نجاح رقمي.</Text>
          {selectedAttempt.audioAssetId ? <Pressable disabled={openingAudio} onPress={() => void playAttemptAudio()} style={styles.refreshButton}><AppIcon name="mic" color="#087C68" size={15} /><Text style={styles.refreshText}>{openingAudio ? 'جارٍ تجهيز رابط التشغيل...' : 'تشغيل التسجيل الخاص · رابط مؤقت'}</Text></Pressable> : <Text style={styles.helper}>لا يوجد ملف صوتي مرتبط بهذه المحاولة؛ يمكن للمعلم تقييمها في جلسة مباشرة.</Text>
          <TextInput value={memorizationFeedback} onChangeText={setMemorizationFeedback} multiline textAlign="right" accessibilityLabel="ملاحظات تسميع الحفظ" placeholder="دوّن ملاحظات الحفظ والتجويد..." placeholderTextColor="#92A099" style={styles.feedback} maxLength={2000} />
          <DecisionButton label="اعتماد المرحلة وإكمالها" disabled={memorizationSaving || !memorizationFeedback.trim()} onPress={() => void saveMemorizationDecision('passed')} />
          <DecisionButton label="طلب إعادة المحاولة" tone="gold" disabled={memorizationSaving || !memorizationFeedback.trim()} onPress={() => void saveMemorizationDecision('needs_revision')} />
          <DecisionButton label="رفض المحاولة" tone="red" disabled={memorizationSaving || !memorizationFeedback.trim()} onPress={() => void saveMemorizationDecision('rejected')} />
          {memorizationSaving ? <ActivityIndicator color="#087C68" /> : null}
        </PreviewCard> : null}
      </PreviewSection>
    </WorkspacePage>
  );
}

function GateSelector({ title, value, onChange }: { title: string; value: Gate; onChange: (value: Gate) => void }) {
  return <View style={styles.gateRow}><Text style={styles.gateTitle}>{title}</Text><View style={styles.gateActions}>
    <Pressable accessibilityRole="button" accessibilityState={{ selected: value === 'pass' }} onPress={() => onChange('pass')} style={[styles.gateButton, value === 'pass' && styles.gatePass]}><Text style={[styles.gateText, value === 'pass' && styles.gateSelected]}>اجتاز</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityState={{ selected: value === 'fail' }} onPress={() => onChange('fail')} style={[styles.gateButton, value === 'fail' && styles.gateFail]}><Text style={[styles.gateText, value === 'fail' && styles.gateSelected]}>لم يجتز</Text></Pressable>
  </View></View>;
}
function DecisionButton({ label, disabled, onPress, tone = 'green' }: { label: string; disabled: boolean; onPress: () => void; tone?: 'green' | 'gold' | 'red' }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={[styles.decision, tone === 'green' && styles.decisionGreen, tone === 'gold' && styles.decisionGold, tone === 'red' && styles.decisionRed, disabled && styles.disabled]}>
    <Text style={[styles.decisionText, tone !== 'green' && styles.secondaryDecision, disabled && styles.disabledText]}>{label}</Text>
  </Pressable>;
}
const styles = StyleSheet.create({
  noticeHeading: { flexDirection: 'row-reverse', alignItems: 'center', gap: 9 },
  noticeTitle: { color: '#76591D', fontSize: 13, fontWeight: '900' },
  noticeBody: { color: '#6F623F', fontSize: 10, lineHeight: 19, textAlign: 'right' },
  error: { color: '#A34D43', fontSize: 11, textAlign: 'right' },
  queueItem: { minHeight: 70, flexDirection: 'row-reverse', alignItems: 'center', gap: 9, padding: 11, borderWidth: 1, borderColor: '#E2ECE7', borderRadius: 15 },
  queueSelected: { borderColor: '#087C68', backgroundColor: '#F0F8F4' },
  queueIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#EAF5F1', alignItems: 'center', justifyContent: 'center' },
  queueCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  queueTitle: { color: '#173A32', fontSize: 11, fontWeight: '900' },
  queueMeta: { color: '#75847E', fontSize: 9, textAlign: 'right' },
  refreshButton: { minHeight: 39, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: '#EAF5F1', borderRadius: 12 },
  refreshText: { color: '#087C68', fontSize: 10, fontWeight: '800' },
  selectedTitle: { color: '#173A32', fontSize: 12, fontWeight: '900', textAlign: 'right' },
  helper: { color: '#75847E', fontSize: 9, lineHeight: 16, textAlign: 'right' },
  criterion: { borderBottomWidth: 1, borderBottomColor: '#EEF2EF', paddingVertical: 9, gap: 6 },
  criterionTop: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  criterionTitle: { color: '#173A32', fontSize: 11, fontWeight: '900', textAlign: 'right' },
  score: { color: '#087C68', fontSize: 11, fontWeight: '900' },
  stepper: { flexDirection: 'row', gap: 8 },
  stepButton: { width: 34, height: 32, borderRadius: 10, backgroundColor: '#EAF5F1', alignItems: 'center', justifyContent: 'center' },
  stepText: { color: '#087C68', fontSize: 18, fontWeight: '900' },
  gateBlock: { backgroundColor: '#FFFCF4', borderColor: '#EEE4C9', borderWidth: 1, borderRadius: 14, padding: 11, gap: 10 },
  gateRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  gateTitle: { flex: 1, color: '#173A32', fontSize: 10, fontWeight: '800', textAlign: 'right' },
  gateActions: { flexDirection: 'row', gap: 6 },
  gateButton: { borderWidth: 1, borderColor: '#DDE7E1', borderRadius: 9, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: '#FFFFFF' },
  gatePass: { backgroundColor: '#087C68', borderColor: '#087C68' },
  gateFail: { backgroundColor: '#A34D43', borderColor: '#A34D43' },
  gateText: { color: '#64756F', fontSize: 9, fontWeight: '800' },
  gateSelected: { color: '#FFFFFF' },
  feedback: { minHeight: 86, borderWidth: 1, borderColor: '#DDE7E1', borderRadius: 13, padding: 11, color: '#173A32', fontSize: 11, textAlignVertical: 'top', backgroundColor: '#FFFFFF' },
  decision: { minHeight: 43, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  decisionGreen: { backgroundColor: '#087C68', borderColor: '#087C68' },
  decisionGold: { backgroundColor: '#FFF6DF', borderColor: '#EEDDAF' },
  decisionRed: { backgroundColor: '#FCEDEB', borderColor: '#EED1CD' },
  decisionText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  secondaryDecision: { color: '#8F6A22' },
  disabled: { backgroundColor: '#EEF1EF', borderColor: '#E4E9E6' },
  disabledText: { color: '#9AA59F' },
});

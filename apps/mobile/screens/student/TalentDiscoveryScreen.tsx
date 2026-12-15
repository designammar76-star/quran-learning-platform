import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { StudentTabParamList } from '../../navigation/types';
import { AppIcon } from '../../components/app-icon';
import { PreviewCard, PreviewEmptyState, WorkspacePage, PreviewPill, PreviewSection } from '../../components/preview-ui';
import { useAuth } from '../../src/auth/auth-provider';
import { createTalentReviewRequest, fetchMyTalentReviews, resubmitTalentReviewRequest } from '../../src/api/talent-reviews';
import type { TalentReviewRequest, TalentReviewStatus } from '../../src/api/talent-reviews';

const statusLabels: Record<TalentReviewStatus, string> = {
  draft: 'مسودة', submitted: 'بانتظار الإسناد', assigned: 'قيد المراجعة',
  needs_resubmission: 'مطلوب تحسين التلاوة', technically_approved: 'اجتياز فني',
  technically_rejected: 'لم تجتز المراجعة الفنية', publication_pending: 'بانتظار قرار النشر',
  published: 'منشور', withdrawn: 'مسحوب',
};
const openStatuses: TalentReviewStatus[] = ['draft', 'submitted', 'assigned', 'technically_approved', 'publication_pending'];

export default function TalentDiscoveryScreen({ onBack }: { onBack?: () => void } = {}) {
  const navigation = useNavigation<BottomTabNavigationProp<StudentTabParamList>>();
  const { session } = useAuth();
  const token = session?.access_token;
  const [requests, setRequests] = useState<TalentReviewRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!token) { setRequests([]); setLoading(false); return; }
    setError(null);
    try { setRequests(await fetchMyTalentReviews(token)); }
    catch { setError('تعذر تحميل طلباتك حالياً. تحقق من الاتصال ثم أعد المحاولة.'); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => { setRequests([]); setLoading(true); void refresh(); }, [refresh]);
  const hasOpenRequest = requests.some(item => openStatuses.includes(item.status));
  const needsResubmission = requests.find(item => item.status === 'needs_resubmission');

  const resubmit = async () => {
    if (!token || !needsResubmission || submitting) return;
    setSubmitting(true);
    try {
      await resubmitTalentReviewRequest(token, needsResubmission.id, needsResubmission.version);
      Alert.alert('تمت إعادة إرسال الطلب', 'عاد طلبك إلى قائمة المراجعة بعد تحديثه.');
      await refresh();
    } catch {
      Alert.alert('تعذرت إعادة الإرسال', 'ربما تغيرت حالة الطلب. حدّث القائمة ثم حاول مجدداً.');
      await refresh();
    } finally { setSubmitting(false); }
  };

  const submit = async () => {
    if (!token || submitting || hasOpenRequest) return;
    setSubmitting(true);
    try {
      await createTalentReviewRequest(token);
      Alert.alert('تم إرسال طلب المراجعة', 'أُضيف طلبك الخاص إلى قائمة المراجعة. لا يلزم رفع ملف صوتي في هذه المرحلة.');
      await refresh();
    } catch (e) {
      const code = (e as { code?: string }).code;
      Alert.alert('تعذر إرسال الطلب', code === 'TALENT_REVIEW_ALREADY_OPEN'
        ? 'لديك طلب مراجعة مفتوح بالفعل. حدّث القائمة لعرض حالته.'
        : 'لم يُرسل الطلب. تحقق من اكتمال ملف الطالب والاتصال ثم أعد المحاولة.');
      await refresh();
    } finally { setSubmitting(false); }
  };

  return (
    <WorkspacePage role="student" title="اكتشاف المواهب" subtitle="اطلب مراجعة فنية بشرية لتلاوتك وتابع مراحلها."
      onBack={onBack ?? (() => navigation.navigate('Home'))}>
      <PreviewCard tone="mint">
        <View style={styles.heroRow}>
          <View style={styles.heroIcon}><AppIcon name="sparkles" color="#A77B24" size={26} /></View>
          <View style={styles.heroCopy}>
            <Text style={styles.heroTitle}>خطوة جديدة في رحلتك القرآنية</Text>
            <Text style={styles.body}>يمكنك إرسال طلب مراجعة خاص الآن. يتولى معلم مختص التقييم يدوياً، ويظل قرار النشر منفصلاً عن التقييم الفني.</Text>
          </View>
        </View>
      </PreviewCard>
      <PreviewSection title="طلب المراجعة" subtitle="إنشاء الطلب لا يتطلب رفع تسجيل صوتي في هذه المرحلة.">
        <PreviewCard>
          {loading ? <ActivityIndicator color="#087C68" /> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {needsResubmission ? <View style={styles.actionGroup}>
            <View style={styles.notice}><AppIcon name="info" color="#A77B24" size={18} /><Text style={styles.body}>طلبك السابق يحتاج إلى تحسين. اقرأ ملاحظات المعلم أدناه ثم أعد إرسال الطلب بعد المراجعة.</Text></View>
            <Pressable accessibilityRole="button" disabled={submitting || loading} onPress={() => void resubmit()} style={[styles.submitButton, (submitting || loading) && styles.disabled]}>
              {submitting ? <ActivityIndicator color="#FFFFFF" /> : <AppIcon name="arrowLeft" color="#FFFFFF" size={17} />}
              <Text style={styles.submitText}>إعادة إرسال الطلب بعد التحسين</Text>
            </Pressable>
          </View> : hasOpenRequest ? <View style={styles.notice}><AppIcon name="info" color="#A77B24" size={18} /><Text style={styles.body}>لديك طلب مفتوح بالفعل. يمكنك متابعة حالته أدناه؛ لا حاجة لإنشاء طلب مكرر.</Text></View> :
            <Pressable accessibilityRole="button" disabled={submitting || loading} onPress={() => void submit()} style={[styles.submitButton, (submitting || loading) && styles.disabled]}>
              {submitting ? <ActivityIndicator color="#FFFFFF" /> : <AppIcon name="arrowLeft" color="#FFFFFF" size={17} />}
              <Text style={styles.submitText}>إرسال طلب المراجعة</Text>
            </Pressable>}
          <Text style={styles.privacy}>لا تُشترط موافقة ولي الأمر لإنشاء طلب المراجعة أو إدخاله إلى الطابور أو بدء التقييم الفني. رفع الصوت ومعالجته غير متاحين حالياً إلى حين استكمال متطلبات الخصوصية والأمان.</Text>
        </PreviewCard>
      </PreviewSection>
      <PreviewSection title="طلباتي" subtitle="الحالات الفعلية التي يعيدها الخادم، وليست بيانات تجريبية." trailing={String(requests.length)}>
        {requests.length === 0 && !loading && !error ? <PreviewEmptyState icon="book" title="لا توجد طلبات بعد" body="عندما ترسل طلب مراجعة سيظهر هنا مع آخر حالة مسجلة." /> :
          requests.map(item => <PreviewCard key={item.id}>
            <View style={styles.requestHeader}>
              <Text style={styles.requestDate}>{new Date(item.createdAt).toLocaleDateString('ar')}</Text>
              <PreviewPill label={statusLabels[item.status]} tone={item.status === 'technically_approved' || item.status === 'published' ? 'green' : item.status === 'technically_rejected' ? 'red' : 'gold'} />
            </View>
            <Text style={styles.requestId}>طلب مراجعة · {item.id.slice(0, 8)}</Text>
            <Text style={styles.body}>رقم الإصدار: {item.version}</Text>
            {item.assessment ? <View style={styles.assessment}>
              <Text style={styles.assessmentTitle}>تغذية المعلم الراجعة</Text>
              <Text style={styles.body}>المخارج: {item.assessment.gates.makharij === 'pass' ? 'اجتاز' : 'لم يجتز'} · التجويد: {item.assessment.gates.tajweed === 'pass' ? 'اجتاز' : 'لم يجتز'}</Text>
              <Text style={styles.body}>صحة التلاوة {item.assessment.scores.accuracy}/100 · الوضوح {item.assessment.scores.clarity}/100</Text>
              <Text style={styles.body}>الأداء {item.assessment.scores.performance}/100 · آداب التلاوة {item.assessment.scores.etiquette}/100</Text>
              <Text style={styles.feedback}>{item.assessment.feedback}</Text>
            </View> : null}
          </PreviewCard>)}
        <Pressable accessibilityRole="button" onPress={() => { setLoading(true); void refresh(); }} style={styles.refreshButton}>
          <AppIcon name="clock" color="#087C68" size={15} /><Text style={styles.refreshText}>تحديث الحالة</Text>
        </Pressable>
      </PreviewSection>
      <PreviewSection title="كيف تتم المراجعة؟">
        <PreviewCard>
          <View style={styles.stage}><Text style={styles.stageNumber}>١</Text><View style={styles.stageCopy}><Text style={styles.stageTitle}>إرسال الطلب الخاص</Text><Text style={styles.body}>يُسجل الطلب في حسابك ويظهر في طابور الإدارة.</Text></View></View>
          <View style={styles.stage}><Text style={styles.stageNumber}>٢</Text><View style={styles.stageCopy}><Text style={styles.stageTitle}>إسناد إلى معلم مختص</Text><Text style={styles.body}>تتحقق المنصة من اعتماد المعلم قبل إسناد الطلب.</Text></View></View>
          <View style={styles.stage}><Text style={styles.stageNumber}>٣</Text><View style={styles.stageCopy}><Text style={styles.stageTitle}>قرار فني بشري</Text><Text style={styles.body}>يعتمد القرار على مراجعة المعلم وبوابتي المخارج والتجويد، دون قرار آلي أو نسبة نجاح نهائية معتمدة حالياً.</Text></View></View>
        </PreviewCard>
      </PreviewSection>
      <PreviewCard tone="cream">
        <View style={styles.notice}><AppIcon name="lock" color="#A77B24" size={18} /><Text style={styles.noticeTitle}>خصوصيتك أولاً</Text></View>
        <Text style={styles.body}>لا تُرفع أو تُخزّن أو تُشغّل تسجيلات صوتية ضمن هذه المرحلة. لا يؤدي الاجتياز الفني تلقائياً إلى النشر العام؛ فالنشر قرار مستقل لاحق.</Text>
      </PreviewCard>
    </WorkspacePage>
  );
}
const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  heroIcon: { width: 52, height: 52, borderRadius: 18, backgroundColor: '#FFF2D2', alignItems: 'center', justifyContent: 'center' },
  heroCopy: { flex: 1, alignItems: 'flex-end', gap: 5 },
  heroTitle: { color: '#064C40', fontSize: 15, fontWeight: '900', textAlign: 'right' },
  body: { color: '#64756F', fontSize: 10, lineHeight: 18, textAlign: 'right' },
  privacy: { color: '#76591D', fontSize: 9, lineHeight: 17, textAlign: 'right' },
  notice: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  actionGroup: { gap: 10 },
  assessment: { backgroundColor: '#F0F8F4', borderRadius: 12, padding: 10, gap: 6 },
  assessmentTitle: { color: '#173A32', fontSize: 11, fontWeight: '900', textAlign: 'right' },
  feedback: { color: '#173A32', fontSize: 10, lineHeight: 19, textAlign: 'right', backgroundColor: '#FFFFFF', borderRadius: 9, padding: 9 },
  noticeTitle: { color: '#76591D', fontSize: 12, fontWeight: '900' },
  submitButton: { minHeight: 47, borderRadius: 14, backgroundColor: '#087C68', flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8 },
  submitText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  disabled: { opacity: 0.55 },
  error: { color: '#A34D43', fontSize: 10, textAlign: 'right' },
  requestHeader: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' },
  requestDate: { color: '#75847E', fontSize: 9 },
  requestId: { color: '#173A32', fontSize: 12, fontWeight: '900', textAlign: 'right' },
  refreshButton: { minHeight: 39, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: '#EAF5F1', borderRadius: 12 },
  refreshText: { color: '#087C68', fontSize: 10, fontWeight: '800' },
  stage: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 10, paddingVertical: 7 },
  stageNumber: { color: '#087C68', backgroundColor: '#EAF5F1', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, fontWeight: '900' },
  stageCopy: { flex: 1, alignItems: 'flex-end', gap: 3 },
  stageTitle: { color: '#173A32', fontSize: 11, fontWeight: '900' },
});

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppIcon } from '../../components/app-icon';
import { useAuth } from '../../src/auth/auth-provider';
import {
  assignAdminTalentReview,
  fetchAdminTalentReviewQueue,
  fetchVerifiedTalentReviewTeachers,
} from '../../src/api/talent-reviews';
import type {
  AdminTalentReviewTeacher,
  TalentReviewRequest,
} from '../../src/api/talent-reviews';

const COLORS = {
  deep: '#064C40',
  emerald: '#087C68',
  mint: '#EAF5F1',
  cream: '#FFF8E9',
  white: '#FFFFFF',
  text: '#173A32',
  muted: '#64756F',
  border: '#E2ECE7',
  red: '#A34D43',
  gold: '#A77B24',
};

function formatDate(value: string | null | undefined): string {
  if (!value) return 'غير محدد';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'غير محدد' : date.toLocaleDateString('ar', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function AdminTalentReviewsScreen() {
  const { session, signOut } = useAuth();
  const token = session?.access_token;
  const [requests, setRequests] = useState<TalentReviewRequest[]>([]);
  const [teachers, setTeachers] = useState<AdminTalentReviewTeacher[]>([]);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!token) {
      setRequests([]);
      setTeachers([]);
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const [queue, verifiedTeachers] = await Promise.all([
        fetchAdminTalentReviewQueue(token),
        fetchVerifiedTalentReviewTeachers(token),
      ]);
      setRequests(queue);
      setTeachers(verifiedTeachers);
      setSelectedRequestId(current => queue.some(item => item.id === current) ? current : queue[0]?.id ?? null);
      setSelectedTeacherId(current => verifiedTeachers.some(item => item.id === current) ? current : verifiedTeachers[0]?.id ?? null);
    } catch {
      setError('تعذر تحميل قائمة الطلبات أو المعلمين المعتمدين. تحقق من الاتصال والصلاحيات ثم أعد المحاولة.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => { void refresh(); }, [refresh]);

  const selectedRequest = useMemo(
    () => requests.find(item => item.id === selectedRequestId) ?? null,
    [requests, selectedRequestId],
  );
  const selectedTeacher = useMemo(
    () => teachers.find(item => item.id === selectedTeacherId) ?? null,
    [teachers, selectedTeacherId],
  );

  const performAssignment = async () => {
    if (!token || !selectedRequest || !selectedTeacher || assigning) return;
    setAssigning(true);
    try {
      await assignAdminTalentReview(token, selectedRequest.id, selectedTeacher.id, selectedRequest.version);
      Alert.alert('تم إسناد الطلب', 'أُسند الطلب إلى المعلم المعتمد، وسيظهر في قائمة طلباته.');
      setSelectedRequestId(null);
      await refresh();
    } catch (cause) {
      const code = (cause as { code?: string }).code;
      Alert.alert(
        'تعذر إسناد الطلب',
        code === 'TALENT_REVIEW_STALE_OR_NOT_ASSIGNABLE' || code === 'TALENT_REVIEW_ASSIGNMENT_CONFLICT'
          ? 'تغير الطلب أو أُسند مسبقاً. حدّث القائمة قبل المحاولة مجدداً.'
          : code === 'VERIFIED_TEACHER_REQUIRED'
            ? 'لم يعد حساب المعلم مستوفياً لشروط الاعتماد.'
            : 'لم يكتمل الإسناد. تحقق من الصلاحيات والاتصال ثم أعد المحاولة.',
      );
      await refresh();
    } finally {
      setAssigning(false);
    }
  };

  const confirmAssignment = () => {
    if (!selectedRequest || !selectedTeacher) return;
    Alert.alert(
      'تأكيد إسناد الطلب',
      'سيُسند الطلب ' + selectedRequest.id.slice(0, 8) + ' إلى ' + selectedTeacher.displayName + '.',
      [
        { text: 'إلغاء', style: 'cancel' },
        { text: 'تأكيد الإسناد', onPress: () => { void performAssignment(); } },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.deep} />
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={styles.brandMark}><AppIcon name="shield" color={COLORS.white} size={21} /></View>
          <Pressable accessibilityRole="button" onPress={() => {
            Alert.alert('تسجيل الخروج', 'هل تريد إنهاء جلسة الإدارة؟', [
              { text: 'إلغاء', style: 'cancel' },
              { text: 'تسجيل الخروج', style: 'destructive', onPress: () => { void signOut(); } },
            ]);
          }} style={styles.signOut}>
            <Text style={styles.signOutText}>خروج</Text>
            <AppIcon name="arrowLeft" color={COLORS.white} size={15} />
          </Pressable>
        </View>
        <Text style={styles.eyebrow}>HIFZROOM · ADMINISTRATION</Text>
        <Text style={styles.title}>إدارة طلبات اكتشاف المواهب</Text>
        <Text style={styles.subtitle}>راجع الطلبات الواردة وأسندها إلى معلمين نشطين ومعتمدين.</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void refresh(); }} tintColor={COLORS.emerald} />}
      >
        <View style={styles.notice}>
          <AppIcon name="info" color={COLORS.emerald} size={18} />
          <Text style={styles.noticeText}>تعرض الإدارة الحد الأدنى من بيانات الطلب. لا توجد ملفات صوتية متاحة في هذه المرحلة، والاعتماد الفني منفصل عن النشر العام.</Text>
        </View>

        <View style={styles.metrics}>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>{requests.length}</Text>
            <Text style={styles.metricLabel}>طلبات بانتظار الإسناد</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>{teachers.length}</Text>
            <Text style={styles.metricLabel}>معلمون معتمدون متاحون</Text>
          </View>
        </View>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>طابور الطلبات</Text>
          <Text style={styles.sectionMeta}>الأقدم أولاً</Text>
        </View>
        {loading ? <ActivityIndicator color={COLORS.emerald} size="large" style={styles.loader} /> : null}
        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => { setLoading(true); void refresh(); }} style={styles.retryButton}>
              <Text style={styles.retryText}>إعادة المحاولة</Text>
            </Pressable>
          </View>
        ) : null}
        {!loading && !error && requests.length === 0 ? (
          <View style={styles.emptyCard}>
            <AppIcon name="checkCircle" color={COLORS.emerald} size={28} />
            <Text style={styles.emptyTitle}>لا توجد طلبات تنتظر الإسناد</Text>
            <Text style={styles.emptyBody}>ستظهر الطلبات الجديدة هنا بعد إرسالها من الطلاب.</Text>
          </View>
        ) : null}

        {requests.map(item => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityState={{ selected: selectedRequestId === item.id }}
            onPress={() => setSelectedRequestId(item.id)}
            style={[styles.requestCard, selectedRequestId === item.id && styles.requestSelected]}
          >
            <View style={styles.requestTop}>
              <View style={styles.statusPill}><Text style={styles.statusText}>بانتظار الإسناد</Text></View>
              <Text style={styles.requestId}>طلب · {item.id.slice(0, 8)}</Text>
            </View>
            <View style={styles.requestMetaRow}>
              <Text style={styles.requestMeta}>{item.ageBand ?? 'الفئة العمرية غير محددة'}</Text>
              <Text style={styles.requestMeta}>تاريخ الإرسال: {formatDate(item.submittedAt)}</Text>
            </View>
            <Text style={styles.version}>إصدار الطلب {item.version}</Text>
          </Pressable>
        ))}

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>اختيار المعلم المعتمد</Text>
          <Text style={styles.sectionMeta}>{teachers.length} متاح</Text>
        </View>
        {!loading && teachers.length === 0 ? (
          <View style={styles.emptyCard}>
            <AppIcon name="users" color={COLORS.gold} size={26} />
            <Text style={styles.emptyTitle}>لا يوجد معلم معتمد متاح حالياً</Text>
            <Text style={styles.emptyBody}>لا يمكن الإسناد إلا إلى حساب نشط اجتاز التحقق واعتمدته الإدارة.</Text>
          </View>
        ) : null}
        {teachers.map(teacher => (
          <Pressable
            key={teacher.id}
            accessibilityRole="button"
            accessibilityState={{ selected: selectedTeacherId === teacher.id }}
            onPress={() => setSelectedTeacherId(teacher.id)}
            style={[styles.teacherCard, selectedTeacherId === teacher.id && styles.teacherSelected]}
          >
            <View style={[styles.radio, selectedTeacherId === teacher.id && styles.radioSelected]}>
              {selectedTeacherId === teacher.id ? <View style={styles.radioDot} /> : null}
            </View>
            <View style={styles.teacherCopy}>
              <Text style={styles.teacherName}>{teacher.displayName}</Text>
              <Text style={styles.teacherMeta}>حساب نشط · معلم معتمد</Text>
            </View>
            <AppIcon name="graduationCap" color={COLORS.emerald} size={20} />
          </Pressable>
        ))}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !selectedRequest || !selectedTeacher || assigning }}
          disabled={!selectedRequest || !selectedTeacher || assigning}
          onPress={confirmAssignment}
          style={[styles.assignButton, (!selectedRequest || !selectedTeacher || assigning) && styles.assignDisabled]}
        >
          {assigning ? <ActivityIndicator color={COLORS.white} /> : <AppIcon name="checkCircle" color={COLORS.white} size={18} />}
          <Text style={styles.assignText}>{assigning ? 'جارٍ الإسناد...' : 'تأكيد إسناد الطلب'}</Text>
        </Pressable>
        <Text style={styles.footer}>الإسناد مسجل باسم المدير في سجل الأحداث، ويُتحقق من إصدار الطلب عند التنفيذ.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  header: { backgroundColor: COLORS.deep, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 25, borderBottomLeftRadius: 26, borderBottomRightRadius: 26 },
  headerTop: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  brandMark: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#FFFFFF20', alignItems: 'center', justifyContent: 'center' },
  signOut: { minHeight: 36, flexDirection: 'row-reverse', alignItems: 'center', gap: 6, paddingHorizontal: 11, borderWidth: 1, borderColor: '#FFFFFF50', borderRadius: 12 },
  signOutText: { color: COLORS.white, fontSize: 10, fontWeight: '800' },
  eyebrow: { color: '#BCE4D4', fontSize: 9, fontWeight: '900', textAlign: 'right', letterSpacing: 1 },
  title: { color: COLORS.white, fontSize: 22, fontWeight: '900', textAlign: 'right', marginTop: 7 },
  subtitle: { color: '#E0F2EA', fontSize: 11, lineHeight: 19, textAlign: 'right', marginTop: 5 },
  content: { padding: 16, paddingBottom: 35, gap: 12 },
  notice: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 9, backgroundColor: COLORS.mint, borderColor: '#D7EDE3', borderWidth: 1, borderRadius: 14, padding: 12 },
  noticeText: { flex: 1, color: '#536E63', fontSize: 10, lineHeight: 18, textAlign: 'right' },
  metrics: { flexDirection: 'row-reverse', gap: 10 },
  metric: { flex: 1, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, borderRadius: 15, padding: 13, alignItems: 'center', gap: 4 },
  metricValue: { color: COLORS.emerald, fontSize: 22, fontWeight: '900' },
  metricLabel: { color: COLORS.muted, fontSize: 9, fontWeight: '800', textAlign: 'center' },
  sectionHeading: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  sectionTitle: { color: COLORS.text, fontSize: 15, fontWeight: '900' },
  sectionMeta: { color: COLORS.muted, fontSize: 10, fontWeight: '700' },
  loader: { marginVertical: 18 },
  requestCard: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, borderRadius: 15, padding: 13, gap: 9 },
  requestSelected: { borderColor: COLORS.emerald, backgroundColor: '#F0F8F4' },
  requestTop: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  requestId: { color: COLORS.text, fontSize: 11, fontWeight: '900' },
  statusPill: { backgroundColor: '#FFF6DF', borderRadius: 20, paddingHorizontal: 9, paddingVertical: 5 },
  statusText: { color: COLORS.gold, fontSize: 9, fontWeight: '900' },
  requestMetaRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', gap: 8 },
  requestMeta: { color: COLORS.muted, fontSize: 9, textAlign: 'right' },
  version: { color: '#91A099', fontSize: 9, textAlign: 'right' },
  teacherCard: { minHeight: 60, flexDirection: 'row-reverse', alignItems: 'center', gap: 10, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, paddingHorizontal: 12 },
  teacherSelected: { borderColor: COLORS.emerald, backgroundColor: '#F0F8F4' },
  teacherCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  teacherName: { color: COLORS.text, fontSize: 11, fontWeight: '900' },
  teacherMeta: { color: COLORS.muted, fontSize: 9 },
  radio: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.5, borderColor: '#AAB8B0', alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: COLORS.emerald },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: COLORS.emerald },
  assignButton: { minHeight: 48, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 9, backgroundColor: COLORS.emerald, borderRadius: 14, marginTop: 5 },
  assignDisabled: { backgroundColor: '#AAB8B0' },
  assignText: { color: COLORS.white, fontSize: 12, fontWeight: '900' },
  errorCard: { backgroundColor: '#FCEDEB', borderColor: '#EED1CD', borderWidth: 1, borderRadius: 14, padding: 13, gap: 10 },
  errorText: { color: COLORS.red, fontSize: 10, lineHeight: 18, textAlign: 'right' },
  retryButton: { alignSelf: 'flex-end', paddingHorizontal: 13, paddingVertical: 8, backgroundColor: COLORS.white, borderRadius: 10 },
  retryText: { color: COLORS.emerald, fontSize: 10, fontWeight: '900' },
  emptyCard: { alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, borderRadius: 15, padding: 20, gap: 8 },
  emptyTitle: { color: COLORS.text, fontSize: 12, fontWeight: '900', textAlign: 'center' },
  emptyBody: { color: COLORS.muted, fontSize: 10, lineHeight: 17, textAlign: 'center' },
  footer: { color: '#8A9A91', fontSize: 9, lineHeight: 16, textAlign: 'center', marginTop: 4 },
});

import { AppText as Text } from '../../src/theme/app-theme';
import { mobileDesignTokens as tokens } from '../../src/theme/design-tokens';
import { GraduationCap } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { apiErrorMessage, classroomTypeLabel, formatArabicDate } from '../../src/api/api-ui';
import {
  approveClassroomJoinRequest,
  createClassroom,
  listClassroomJoinRequests,
  listMyClassrooms,
  type Classroom,
  type ClassroomJoinRequest,
  type ClassroomType,
} from '../../src/api/classrooms';

export default function TeacherClassroomsScreen() {
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [requests, setRequests] = useState<ClassroomJoinRequest[]>([]);
  const [selectedRequestsClassroom, setSelectedRequestsClassroom] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [classroomType, setClassroomType] = useState<ClassroomType>('group');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refresh(showLoader = true) {
    if (showLoader) setLoading(true);
    setError('');
    try {
      const result = await listMyClassrooms();
      setClassrooms(result.items);
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'تعذر تحميل الغرف التعليمية.'));
    } finally {
      if (showLoader) setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleCreateClassroom() {
    setError('');
    setNotice('');
    if (title.trim().length < 2) {
      setError('اكتب اسماً واضحاً للحلقة (حرفان على الأقل).');
      return;
    }

    setCreating(true);
    try {
      const created = await createClassroom({
        type: classroomType,
        title: title.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
      });
      setTitle('');
      setDescription('');
      setShowCreateForm(false);
      setNotice('أُنشئت الحلقة بنجاح. شارك معرّفها مع الطلاب الذين تريد استقبال طلباتهم.');
      await refresh(false);
      setSelectedRequestsClassroom(null);
      void created;
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'تعذر إنشاء الحلقة. تأكد من اعتماد حساب المعلم ووجود اتصال بالخادم.'));
    } finally {
      setCreating(false);
    }
  }

  async function handleShare(classroom: Classroom) {
    try {
      await Share.share({
        message:
          'للانضمام إلى حلقة "' + classroom.title + '" في تطبيق تعلم القرآن، أرسل هذا المعرّف للطالب:\n' +
          classroom.id,
      });
    } catch {
      setError('تعذرت مشاركة معرّف الحلقة من الجهاز.');
    }
  }

  async function toggleRequests(classroomId: string) {
    setError('');
    if (selectedRequestsClassroom === classroomId) {
      setSelectedRequestsClassroom(null);
      setRequests([]);
      return;
    }

    setSelectedRequestsClassroom(classroomId);
    setRequestsLoading(true);
    try {
      const result = await listClassroomJoinRequests(classroomId);
      setRequests(result.requests);
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'تعذر تحميل طلبات الانضمام لهذه الحلقة.'));
      setRequests([]);
    } finally {
      setRequestsLoading(false);
    }
  }

  async function approve(classroomId: string, request: ClassroomJoinRequest) {
    setError('');
    setNotice('');
    setApprovingId(request.userId);
    try {
      await approveClassroomJoinRequest(classroomId, request.userId);
      setNotice('تمت الموافقة على انضمام ' + request.displayName + '.');
      const [nextRequests] = await Promise.all([
        listClassroomJoinRequests(classroomId),
        refresh(false),
      ]);
      setRequests(nextRequests.requests);
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'تعذر قبول طلب الانضمام.'));
    } finally {
      setApprovingId(null);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <View style={styles.eyebrowRow}>
          <GraduationCap size={16} color={tokens.color.brand} strokeWidth={2.4} />
          <Text style={styles.eyebrow}>إدارة التعليم</Text>
        </View>
        <Text style={styles.title}>حلقاتي التعليمية</Text>
        <Text style={styles.description}>
          أنشئ حلقات جماعية أو فردية، ثم راجع طلبات الطلاب ووافق على العضويات من هنا.
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => setShowCreateForm((current) => !current)}
        style={styles.primaryButton}
      >
        <Text style={styles.primaryButtonText}>{showCreateForm ? 'إغلاق نموذج الإنشاء' : '+ إنشاء حلقة جديدة'}</Text>
      </Pressable>

      {showCreateForm ? (
        <View style={styles.formCard}>
          <Text style={styles.sectionTitle}>تفاصيل الحلقة</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="اسم الحلقة"
            placeholderTextColor={tokens.color.inputPlaceholder}
            style={styles.input}
            maxLength={120}
            textAlign="right"
          />
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="وصف مختصر (اختياري)"
            placeholderTextColor={tokens.color.inputPlaceholder}
            style={[styles.input, styles.multiline]}
            maxLength={500}
            multiline
            textAlign="right"
          />
          <View style={styles.choiceRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setClassroomType('group')}
              style={[styles.choice, classroomType === 'group' && styles.choiceActive]}
            >
              <Text style={[styles.choiceText, classroomType === 'group' && styles.choiceTextActive]}>جماعية</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setClassroomType('individual')}
              style={[styles.choice, classroomType === 'individual' && styles.choiceActive]}
            >
              <Text style={[styles.choiceText, classroomType === 'individual' && styles.choiceTextActive]}>فردية</Text>
            </Pressable>
          </View>
          <Text style={styles.helper}>ستُسند المهام لاحقاً إلى الطلاب ذوي العضوية النشطة في الحلقة.</Text>
          <Pressable
            accessibilityRole="button"
            disabled={creating}
            onPress={handleCreateClassroom}
            style={[styles.primaryButton, creating && styles.disabledButton]}
          >
            {creating ? <ActivityIndicator color={tokens.color.surface} /> : <Text style={styles.primaryButtonText}>إنشاء الحلقة</Text>}
          </Pressable>
        </View>
      ) : null}

      {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>الغرف المسجلة</Text>
        <Pressable accessibilityRole="button" onPress={() => void refresh()} style={styles.textButton}>
          <Text style={styles.textButtonLabel}>تحديث</Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color={tokens.color.brand} size="large" style={styles.loader} />
      ) : classrooms.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.cardTitle}>لا توجد حلقات بعد</Text>
          <Text style={styles.body}>أنشئ حلقة أولى لتبدأ استقبال طلبات الطلاب وتكليفهم بالمهام.</Text>
        </View>
      ) : classrooms.map((classroom) => (
        <View key={classroom.id} style={styles.classroomCard}>
          <View style={styles.cardTop}>
            <Text style={styles.type}>{classroomTypeLabel(classroom.type)}</Text>
            <Text style={styles.status}>{classroom.status === 'active' ? 'نشطة' : classroom.status}</Text>
          </View>
          <Text style={styles.cardTitle}>{classroom.title}</Text>
          {classroom.description ? <Text style={styles.body}>{classroom.description}</Text> : null}
          <View style={styles.metrics}>
            <Text style={styles.metric}>الطلاب: {classroom.memberCount ?? 0}</Text>
            <Text style={styles.metric}>طلبات معلّقة: {classroom.pendingRequestCount ?? 0}</Text>
          </View>
          <Text style={styles.meta}>إنشئت في: {formatArabicDate(classroom.createdAt)}</Text>
          <View style={styles.actionRow}>
            <Pressable accessibilityRole="button" onPress={() => void handleShare(classroom)} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>مشاركة المعرّف</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => void toggleRequests(classroom.id)} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>
                {selectedRequestsClassroom === classroom.id ? 'إخفاء الطلبات' : 'طلبات الانضمام'}
              </Text>
            </Pressable>
          </View>

          {selectedRequestsClassroom === classroom.id ? (
            <View style={styles.requestsPanel}>
              <Text style={styles.sectionTitle}>طلبات الانضمام</Text>
              {requestsLoading ? (
                <ActivityIndicator color={tokens.color.brand} />
              ) : requests.length === 0 ? (
                <Text style={styles.body}>لا توجد طلبات معلّقة لهذه الحلقة.</Text>
              ) : requests.map((request) => (
                <View key={request.userId} style={styles.requestRow}>
                  <View style={styles.requestInfo}>
                    <Text style={styles.requestName}>{request.displayName}</Text>
                    <Text style={styles.meta}>تاريخ الطلب: {formatArabicDate(request.requestedAt)}</Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    disabled={approvingId === request.userId}
                    onPress={() => void approve(classroom.id, request)}
                    style={[styles.approveButton, approvingId === request.userId && styles.disabledButton]}
                  >
                    {approvingId === request.userId
                      ? <ActivityIndicator color={tokens.color.surface} size="small" />
                      : <Text style={styles.approveText}>موافقة</Text>}
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  eyebrowRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: tokens.space.sm },
  container: { flexGrow: 1, padding: 20, paddingBottom: 36, gap: 16, backgroundColor: tokens.color.canvas },
  header: { gap: 7 },
  eyebrow: { textAlign: 'right', color: tokens.color.brand, fontWeight: '800', fontSize: 13 },
  title: { textAlign: 'right', color: tokens.color.text, fontSize: 27, fontWeight: '900' },
  description: { textAlign: 'right', color: tokens.color.muted, fontSize: 14, lineHeight: 23 },
  primaryButton: { minHeight: tokens.touchTarget.universal, borderRadius: 15, backgroundColor: tokens.color.brand, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: tokens.color.surface, fontSize: 14, fontWeight: '800' },
  formCard: { borderRadius: 20, backgroundColor: tokens.color.brandSoft, padding: 16, gap: 12 },
  sectionTitle: { color: tokens.color.text, textAlign: 'right', fontSize: 17, fontWeight: '800' },
  input: { minHeight: tokens.touchTarget.universal, borderWidth: 1, borderColor: tokens.color.fieldBorder, borderRadius: 13, backgroundColor: tokens.color.surface, color: tokens.color.text, paddingHorizontal: 13, fontSize: 14 },
  multiline: { minHeight: 82, paddingTop: 12, textAlignVertical: 'top' },
  choiceRow: { flexDirection: 'row-reverse', gap: 10 },
  choice: { flex: 1, minHeight: tokens.touchTarget.universal, backgroundColor: tokens.color.surface, borderWidth: 1, borderColor: tokens.color.fieldBorder, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  choiceActive: { backgroundColor: tokens.color.brand, borderColor: tokens.color.brand },
  choiceText: { color: tokens.color.secondaryText, fontWeight: '700' },
  choiceTextActive: { color: tokens.color.surface },
  helper: { color: tokens.color.secondaryMuted, textAlign: 'right', fontSize: 12, lineHeight: 20 },
  notice: { color: tokens.color.brand, fontWeight: '700', textAlign: 'right', lineHeight: 22 },
  error: { color: tokens.color.error, textAlign: 'right', lineHeight: 22 },
  sectionHeader: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  textButton: { minHeight: tokens.touchTarget.universal, minWidth: tokens.touchTarget.universal, alignItems: 'center', justifyContent: 'center', padding: 8 },
  textButtonLabel: { color: tokens.color.brand, fontWeight: '800' },
  loader: { marginTop: 25 },
  emptyCard: { backgroundColor: tokens.color.surface, borderWidth: 1, borderColor: tokens.color.border, borderRadius: 18, padding: 18, gap: 8 },
  body: { color: tokens.color.muted, textAlign: 'right', lineHeight: 22, fontSize: 13 },
  classroomCard: { backgroundColor: tokens.color.surface, borderWidth: 1, borderColor: tokens.color.border, borderRadius: 20, padding: 16, gap: 10 },
  cardTop: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  type: { color: tokens.color.brand, fontWeight: '800', fontSize: 12 },
  status: { color: tokens.color.muted, fontSize: 12 },
  cardTitle: { color: tokens.color.text, textAlign: 'right', fontSize: 18, fontWeight: '800' },
  metrics: { flexDirection: 'row-reverse', justifyContent: 'space-between' },
  metric: { color: tokens.color.secondaryText, fontSize: 12, fontWeight: '700' },
  meta: { color: tokens.color.meta, textAlign: 'right', fontSize: 11 },
  actionRow: { flexDirection: 'row-reverse', gap: 8 },
  secondaryButton: { flex: 1, minHeight: tokens.touchTarget.universal, borderRadius: 12, borderWidth: 1, borderColor: tokens.color.brandBorder, backgroundColor: tokens.color.surfaceSoft, alignItems: 'center', justifyContent: 'center' },
  secondaryButtonText: { color: tokens.color.brand, fontWeight: '800', fontSize: 12 },
  requestsPanel: { backgroundColor: tokens.color.brandTint, borderRadius: 15, padding: 13, gap: 12 },
  requestRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: tokens.color.borderSoft, paddingTop: 10, gap: 10 },
  requestInfo: { flex: 1, gap: 4 },
  requestName: { color: tokens.color.text, textAlign: 'right', fontWeight: '800', fontSize: 14 },
  approveButton: { minWidth: 82, minHeight: tokens.touchTarget.universal, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: tokens.color.brand, paddingHorizontal: 12 },
  approveText: { color: tokens.color.surface, fontWeight: '800', fontSize: 12 },
  disabledButton: { opacity: 0.55 },
});

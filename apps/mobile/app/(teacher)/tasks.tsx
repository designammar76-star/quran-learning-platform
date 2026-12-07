import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiErrorMessage, formatArabicDate, taskStatusLabel, taskTypeLabel } from '../../src/api/api-ui';
import {
  createClassroomTask,
  listMyTasks,
  listTaskSubmissions,
  reviewTaskSubmission,
  type TaskListItem,
  type TaskReviewStatus,
  type TaskSubmission,
  type TaskType,
} from '../../src/api/tasks';
import { listMyClassrooms, type Classroom } from '../../src/api/classrooms';

export default function TeacherTasksScreen() {
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [tasks, setTasks] = useState<TaskListItem[]>([]);
  const [classroomId, setClassroomId] = useState('');
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [taskType, setTaskType] = useState<TaskType>('reading');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<TaskSubmission[]>([]);
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refresh(showLoader = true) {
    if (showLoader) setLoading(true);
    setError('');
    try {
      const [classroomResult, taskResult] = await Promise.all([
        listMyClassrooms(),
        listMyTasks(),
      ]);
      setClassrooms(classroomResult.items);
      setTasks(taskResult.items);
      setClassroomId((current) => current || classroomResult.items[0]?.id || '');
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'تعذر تحميل مهامك أو حلقاتك.'));
    } finally {
      if (showLoader) setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function loadSubmissions(taskId: string) {
    setSubmissionsLoading(true);
    setError('');
    try {
      const result = await listTaskSubmissions(taskId);
      setSubmissions(result.items);
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'تعذر تحميل تسليمات المهمة.'));
      setSubmissions([]);
    } finally {
      setSubmissionsLoading(false);
    }
  }

  async function handleCreateTask() {
    setError('');
    setNotice('');
    if (!classroomId) {
      setError('أنشئ حلقة نشطة أولاً قبل إضافة مهمة.');
      return;
    }
    if (title.trim().length < 2 || instructions.trim().length < 1) {
      setError('أدخل عنوان المهمة وتعليماتها قبل الحفظ.');
      return;
    }

    setCreating(true);
    try {
      const created = await createClassroomTask(classroomId, {
        title: title.trim(),
        instructions: instructions.trim(),
        taskType,
      });
      setTitle('');
      setInstructions('');
      setShowCreateForm(false);
      setNotice('أُنشئت المهمة وأُسندت إلى ' + created.assignmentCount + ' طالب مؤهل في الحلقة.');
      await refresh(false);
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'تعذر إنشاء المهمة. تأكد من وجود طلاب مؤهلين في الحلقة.'));
    } finally {
      setCreating(false);
    }
  }

  async function toggleSubmissions(taskId: string) {
    if (selectedTaskId === taskId) {
      setSelectedTaskId(null);
      setSubmissions([]);
      return;
    }
    setSelectedTaskId(taskId);
    setFeedbackDrafts({});
    await loadSubmissions(taskId);
  }

  async function handleReview(
    taskId: string,
    submission: TaskSubmission,
    status: Exclude<TaskReviewStatus, 'submitted'>,
  ) {
    const feedback = (feedbackDrafts[submission.id] ?? '').trim();
    if (status !== 'passed' && !feedback) {
      setError('اكتب ملاحظة توضح سبب طلب التعديل أو عدم قبول التسليم.');
      return;
    }

    setError('');
    setNotice('');
    setReviewingId(submission.id);
    try {
      await reviewTaskSubmission(taskId, submission.id, status, feedback || undefined);
      setNotice(status === 'passed'
        ? 'تم اعتماد التسليم.'
        : status === 'needs_revision'
          ? 'أُعيد التسليم للطالب مع الملاحظة.'
          : 'تم رفض التسليم مع حفظ الملاحظة.');
      await Promise.all([loadSubmissions(taskId), refresh(false)]);
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'تعذرت مراجعة التسليم.'));
    } finally {
      setReviewingId(null);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <Text style={styles.eyebrow}>إدارة التعلم</Text>
        <Text style={styles.title}>المهام والتسليمات</Text>
        <Text style={styles.description}>
          أنشئ مهام قراءة أو مراجعة نصية للحلقة، ثم راجع محاولات الطلاب وأرسل ملاحظات واضحة.
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => setShowCreateForm((current) => !current)}
        style={styles.primaryButton}
      >
        <Text style={styles.primaryButtonText}>{showCreateForm ? 'إغلاق نموذج المهمة' : '+ إنشاء مهمة'}</Text>
      </Pressable>

      {showCreateForm ? (
        <View style={styles.formCard}>
          <Text style={styles.sectionTitle}>بيانات المهمة</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="عنوان المهمة"
            placeholderTextColor="#929C96"
            maxLength={160}
            style={styles.input}
            textAlign="right"
          />
          <TextInput
            value={instructions}
            onChangeText={setInstructions}
            placeholder="اكتب التعليمات التي سيقرأها الطالب"
            placeholderTextColor="#929C96"
            maxLength={4000}
            multiline
            style={[styles.input, styles.multiline]}
            textAlign="right"
          />
          <Text style={styles.label}>الحلقة المستهدفة</Text>
          {classrooms.length === 0 ? (
            <Text style={styles.helper}>لا توجد حلقات نشطة. أنشئ حلقة أولاً من قسم الغرف.</Text>
          ) : classrooms.map((classroom) => (
            <Pressable
              key={classroom.id}
              accessibilityRole="button"
              onPress={() => setClassroomId(classroom.id)}
              style={[styles.classroomChoice, classroomId === classroom.id && styles.classroomChoiceActive]}
            >
              <Text style={[styles.classroomChoiceText, classroomId === classroom.id && styles.classroomChoiceTextActive]}>
                {classroom.title}
              </Text>
            </Pressable>
          ))}
          <Text style={styles.label}>نوع المهمة</Text>
          <View style={styles.choiceRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setTaskType('reading')}
              style={[styles.choice, taskType === 'reading' && styles.choiceActive]}
            >
              <Text style={[styles.choiceText, taskType === 'reading' && styles.choiceTextActive]}>قراءة</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setTaskType('review')}
              style={[styles.choice, taskType === 'review' && styles.choiceActive]}
            >
              <Text style={[styles.choiceText, taskType === 'review' && styles.choiceTextActive]}>مراجعة</Text>
            </Pressable>
          </View>
          <Text style={styles.helper}>تُسند المهمة إلى جميع الطلاب ذوي العضوية النشطة والموافقة الموثقة في الحلقة المختارة.</Text>
          <Pressable
            accessibilityRole="button"
            disabled={creating || classrooms.length === 0}
            onPress={handleCreateTask}
            style={[styles.primaryButton, (creating || classrooms.length === 0) && styles.disabledButton]}
          >
            {creating ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>حفظ وإسناد المهمة</Text>}
          </Pressable>
        </View>
      ) : null}

      {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>المهام المنشأة</Text>
        <Pressable accessibilityRole="button" onPress={() => void refresh()} style={styles.textButton}>
          <Text style={styles.textButtonLabel}>تحديث</Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color="#168B68" size="large" style={styles.loader} />
      ) : tasks.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.cardTitle}>لا توجد مهام بعد</Text>
          <Text style={styles.body}>أنشئ أول مهمة من حلقة نشطة لتظهر للطلاب المسندة إليهم.</Text>
        </View>
      ) : tasks.map((task) => (
        <View key={task.id} style={styles.taskCard}>
          <View style={styles.cardTop}>
            <Text style={styles.type}>{taskTypeLabel(task.taskType)}</Text>
            <Text style={styles.meta}>{formatArabicDate(task.createdAt)}</Text>
          </View>
          <Text style={styles.cardTitle}>{task.title}</Text>
          <Text style={styles.body}>{task.classroomTitle}</Text>
          <Text style={styles.body}>{task.instructions}</Text>
          <View style={styles.metrics}>
            <Text style={styles.metric}>المسند إليهم: {task.assignmentCount ?? 0}</Text>
            <Text style={styles.metric}>التسليمات: {task.submittedCount ?? 0}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => void toggleSubmissions(task.id)}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>
              {selectedTaskId === task.id ? 'إخفاء التسليمات' : 'عرض التسليمات والمراجعة'}
            </Text>
          </Pressable>

          {selectedTaskId === task.id ? (
            <View style={styles.submissionsPanel}>
              <Text style={styles.sectionTitle}>تسليمات الطلاب</Text>
              {submissionsLoading ? (
                <ActivityIndicator color="#168B68" />
              ) : submissions.length === 0 ? (
                <Text style={styles.body}>لم يرسل الطلاب تسليمات لهذه المهمة بعد.</Text>
              ) : submissions.map((submission) => (
                <View key={submission.id} style={styles.submissionCard}>
                  <View style={styles.cardTop}>
                    <Text style={styles.type}>المحاولة {submission.attemptNumber}</Text>
                    <Text style={styles.meta}>{taskStatusLabel(submission.status)}</Text>
                  </View>
                  <Text style={styles.studentName}>{submission.studentDisplayName}</Text>
                  <Text style={styles.submissionText}>{submission.submissionText}</Text>
                  {submission.feedback ? (
                    <Text style={styles.feedback}>ملاحظة سابقة: {submission.feedback}</Text>
                  ) : null}
                  <Text style={styles.meta}>تاريخ التسليم: {formatArabicDate(submission.submittedAt)}</Text>
                  {submission.status === 'submitted' ? (
                    <>
                      <TextInput
                        value={feedbackDrafts[submission.id] ?? ''}
                        onChangeText={(value) => setFeedbackDrafts((current) => ({ ...current, [submission.id]: value }))}
                        placeholder="ملاحظة للطالب عند الحاجة إلى تعديل أو رفض"
                        placeholderTextColor="#929C96"
                        maxLength={2000}
                        multiline
                        style={[styles.input, styles.feedbackInput]}
                        textAlign="right"
                      />
                      <View style={styles.reviewButtons}>
                        <Pressable
                          accessibilityRole="button"
                          disabled={reviewingId === submission.id}
                          onPress={() => void handleReview(task.id, submission, 'passed')}
                          style={[styles.passButton, reviewingId === submission.id && styles.disabledButton]}
                        >
                          <Text style={styles.buttonText}>اجتاز</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          disabled={reviewingId === submission.id}
                          onPress={() => void handleReview(task.id, submission, 'needs_revision')}
                          style={[styles.reviseButton, reviewingId === submission.id && styles.disabledButton]}
                        >
                          <Text style={styles.buttonText}>يحتاج تعديل</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          disabled={reviewingId === submission.id}
                          onPress={() => void handleReview(task.id, submission, 'rejected')}
                          style={[styles.rejectButton, reviewingId === submission.id && styles.disabledButton]}
                        >
                          <Text style={styles.buttonText}>رفض</Text>
                        </Pressable>
                      </View>
                    </>
                  ) : null}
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
  container: { flexGrow: 1, padding: 20, paddingBottom: 36, gap: 16, backgroundColor: '#FFF8E9' },
  header: { gap: 7 },
  eyebrow: { textAlign: 'right', color: '#168B68', fontWeight: '800', fontSize: 13 },
  title: { textAlign: 'right', color: '#25352F', fontSize: 27, fontWeight: '900' },
  description: { textAlign: 'right', color: '#77847D', fontSize: 14, lineHeight: 23 },
  primaryButton: { minHeight: 50, borderRadius: 15, backgroundColor: '#168B68', paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  formCard: { backgroundColor: '#E5F3EC', borderRadius: 20, padding: 16, gap: 11 },
  sectionTitle: { color: '#25352F', textAlign: 'right', fontSize: 17, fontWeight: '800' },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: '#DCE9E0', backgroundColor: '#FFFFFF', color: '#25352F', paddingHorizontal: 12, fontSize: 14 },
  multiline: { minHeight: 100, paddingTop: 12, textAlignVertical: 'top' },
  label: { color: '#52635A', textAlign: 'right', fontWeight: '800', fontSize: 13 },
  helper: { color: '#66776D', textAlign: 'right', fontSize: 12, lineHeight: 20 },
  classroomChoice: { minHeight: 43, borderRadius: 12, borderWidth: 1, borderColor: '#DCE9E0', backgroundColor: '#FFFFFF', justifyContent: 'center', paddingHorizontal: 12 },
  classroomChoiceActive: { borderColor: '#168B68', backgroundColor: '#F0F8F3' },
  classroomChoiceText: { textAlign: 'right', color: '#52635A', fontWeight: '700' },
  classroomChoiceTextActive: { color: '#168B68' },
  choiceRow: { flexDirection: 'row-reverse', gap: 9 },
  choice: { flex: 1, minHeight: 43, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DCE9E0', borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  choiceActive: { backgroundColor: '#168B68', borderColor: '#168B68' },
  choiceText: { color: '#52635A', fontWeight: '700' },
  choiceTextActive: { color: '#FFFFFF' },
  notice: { color: '#168B68', textAlign: 'right', fontWeight: '700', lineHeight: 22 },
  error: { color: '#B5413B', textAlign: 'right', lineHeight: 22 },
  sectionHeader: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  textButton: { padding: 8 },
  textButtonLabel: { color: '#168B68', fontWeight: '800' },
  loader: { marginTop: 25 },
  emptyCard: { backgroundColor: '#FFFFFF', borderColor: '#E8EDE8', borderWidth: 1, borderRadius: 18, padding: 18, gap: 8 },
  taskCard: { backgroundColor: '#FFFFFF', borderColor: '#E8EDE8', borderWidth: 1, borderRadius: 20, padding: 16, gap: 10 },
  cardTop: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  type: { color: '#168B68', fontWeight: '800', fontSize: 12 },
  meta: { color: '#8A958F', textAlign: 'right', fontSize: 11 },
  cardTitle: { color: '#25352F', textAlign: 'right', fontWeight: '800', fontSize: 17 },
  body: { color: '#77847D', textAlign: 'right', lineHeight: 21, fontSize: 13 },
  metrics: { flexDirection: 'row-reverse', justifyContent: 'space-between' },
  metric: { color: '#52635A', fontSize: 12, fontWeight: '700' },
  secondaryButton: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: '#BFDCCB', backgroundColor: '#F7FBF8', alignItems: 'center', justifyContent: 'center' },
  secondaryButtonText: { color: '#168B68', fontSize: 12, fontWeight: '800' },
  submissionsPanel: { borderRadius: 15, padding: 12, backgroundColor: '#F5F9F6', gap: 12 },
  submissionCard: { borderRadius: 13, backgroundColor: '#FFFFFF', borderColor: '#E5ECE7', borderWidth: 1, padding: 12, gap: 9 },
  studentName: { color: '#25352F', textAlign: 'right', fontSize: 14, fontWeight: '800' },
  submissionText: { color: '#52635A', textAlign: 'right', fontSize: 13, lineHeight: 22 },
  feedback: { color: '#9B6A24', textAlign: 'right', fontSize: 12, lineHeight: 20 },
  feedbackInput: { minHeight: 70, paddingTop: 10, textAlignVertical: 'top' },
  reviewButtons: { flexDirection: 'row-reverse', gap: 6 },
  passButton: { flex: 1, minHeight: 40, backgroundColor: '#259B69', borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  reviseButton: { flex: 1, minHeight: 40, backgroundColor: '#D69A35', borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rejectButton: { flex: 1, minHeight: 40, backgroundColor: '#C84D4D', borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 11 },
  disabledButton: { opacity: 0.55 },
});

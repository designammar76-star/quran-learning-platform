import { AppText as Text } from '../../src/theme/app-theme';
import { mobileDesignTokens as tokens } from '../../src/theme/design-tokens';
import { BookOpen } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { apiErrorMessage, formatArabicDate, taskStatusLabel, taskTypeLabel } from '../../src/api/api-ui';
import {
  getTask,
  listMyTasks,
  submitTask,
  type StudentTaskDetails,
  type TaskListItem,
} from '../../src/api/tasks';

export default function StudentTasksScreen() {
  const [tasks, setTasks] = useState<TaskListItem[]>([]);
  const [selectedTask, setSelectedTask] = useState<StudentTaskDetails | null>(null);
  const [openingTaskId, setOpeningTaskId] = useState<string | null>(null);
  const openRequestId = useRef(0);
  const [submissionText, setSubmissionText] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refresh(showLoader = true) {
    if (showLoader) setLoading(true);
    setError('');
    try {
      const result = await listMyTasks();
      setTasks(result.items);
      if (selectedTask) {
        const latest = await getTask(selectedTask.id);
        setSelectedTask(latest);
      }
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'تعذر تحميل المهام المسندة إليك.'));
    } finally {
      if (showLoader) setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function openTask(task: TaskListItem) {
    if (selectedTask?.id === task.id) {
      openRequestId.current += 1;
      setSelectedTask(null);
      setOpeningTaskId(null);
      setSubmissionText('');
      return;
    }
    setError('');
    setNotice('');
    const requestId = ++openRequestId.current;
    setSelectedTask(null);
    setOpeningTaskId(task.id);
    setSubmissionText('');
    try {
      const details = await getTask(task.id);
      if (openRequestId.current === requestId) setSelectedTask(details);
    } catch (requestError) {
      if (openRequestId.current === requestId) {
        setError(apiErrorMessage(requestError, 'تعذر فتح تفاصيل المهمة.'));
      }
    } finally {
      if (openRequestId.current === requestId) setOpeningTaskId(null);
    }
  }

  async function handleSubmit() {
    if (!selectedTask) return;
    const value = submissionText.trim();
    if (!value) {
      setError('اكتب إجابتك قبل إرسال المهمة.');
      return;
    }

    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const result = await submitTask(selectedTask.id, value);
      setNotice('تم إرسال المحاولة رقم ' + result.attemptNumber + ' بنجاح.');
      setSubmissionText('');
      const [details, list] = await Promise.all([
        getTask(selectedTask.id),
        listMyTasks(),
      ]);
      setSelectedTask(details);
      setTasks(list.items);
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'تعذر إرسال المهمة.'));
    } finally {
      setSubmitting(false);
    }
  }

  const canSubmit = selectedTask !== null &&
    (selectedTask.assignment.status === 'assigned' ||
      selectedTask.assignment.status === 'needs_revision');

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <View style={styles.eyebrowRow}>
          <BookOpen size={16} color={tokens.color.brand} strokeWidth={2.4} />
          <Text style={styles.eyebrow}>خطوتك التعليمية</Text>
        </View>
        <Text style={styles.title}>مهامي</Text>
        <Text style={styles.description}>
          اقرأ تعليمات كل مهمة، ثم أرسل إجابتك النصية. ستظهر ملاحظات معلمك هنا بعد المراجعة.
        </Text>
      </View>

      {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>التكليفات المسندة</Text>
        <Pressable accessibilityRole="button" onPress={() => void refresh()} style={styles.textButton}>
          <Text style={styles.textButtonLabel}>تحديث</Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color={tokens.color.brand} size="large" style={styles.loader} />
      ) : tasks.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.cardTitle}>لا توجد مهام حالياً</Text>
          <Text style={styles.body}>ستظهر هنا المهام التي يسندها إليك معلمك في الحلقات النشطة.</Text>
        </View>
      ) : tasks.map((task) => (
        <View key={task.id} style={styles.taskCard}>
          <View style={styles.cardTop}>
            <Text style={styles.type}>{taskTypeLabel(task.taskType)}</Text>
            <Text style={styles.status}>{taskStatusLabel(task.assignmentStatus)}</Text>
          </View>
          <Text style={styles.cardTitle}>{task.title}</Text>
          <Text style={styles.body}>{task.classroomTitle}</Text>
          <Text style={styles.body}>{task.instructions}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void openTask(task)}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>
              {selectedTask?.id === task.id ? 'إغلاق التفاصيل' : 'فتح المهمة والتسليم'}
            </Text>
          </Pressable>
          {openingTaskId === task.id ? (
            <ActivityIndicator color={tokens.color.brand} />
          ) : null}

          {selectedTask?.id === task.id ? (
            <View style={styles.detailsPanel}>
              <Text style={styles.sectionTitle}>تفاصيل التكليف</Text>
              <Text style={styles.meta}>موعد التسليم: {formatArabicDate(selectedTask.dueAt)}</Text>
              <Text style={styles.meta}>الحالة: {taskStatusLabel(selectedTask.assignment.status)}</Text>

              {selectedTask.latestSubmission ? (
                <View style={styles.latestSubmissionCard}>
                  <Text style={styles.cardTitle}>آخر محاولة · {selectedTask.latestSubmission.attemptNumber}</Text>
                  <Text style={styles.body}>{selectedTask.latestSubmission.submissionText}</Text>
                  <Text style={styles.status}>{taskStatusLabel(selectedTask.latestSubmission.status)}</Text>
                  {selectedTask.latestSubmission.feedback ? (
                    <View style={styles.feedbackCard}>
                      <Text style={styles.feedbackLabel}>ملاحظة المعلم</Text>
                      <Text style={styles.feedbackText}>{selectedTask.latestSubmission.feedback}</Text>
                    </View>
                  ) : null}
                  <Text style={styles.meta}>أُرسلت في: {formatArabicDate(selectedTask.latestSubmission.submittedAt)}</Text>
                </View>
              ) : null}

              {canSubmit ? (
                <View style={styles.submitPanel}>
                  <Text style={styles.sectionTitle}>
                    {selectedTask.assignment.status === 'needs_revision' ? 'إعادة التسليم بعد المراجعة' : 'إرسال إجابتك'}
                  </Text>
                  <TextInput
                    value={submissionText}
                    onChangeText={setSubmissionText}
                    placeholder="اكتب إجابتك أو ملخص ما أنجزته..."
                    placeholderTextColor={tokens.color.inputPlaceholder}
                    maxLength={4000}
                    multiline
                    style={styles.submissionInput}
                    textAlign="right"
                    textAlignVertical="top"
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={submitting}
                    onPress={handleSubmit}
                    style={[styles.primaryButton, submitting && styles.disabledButton]}
                  >
                    {submitting
                      ? <ActivityIndicator color={tokens.color.surface} />
                      : <Text style={styles.primaryButtonText}>إرسال المهمة للمعلم</Text>}
                  </Pressable>
                </View>
              ) : (
                <Text style={styles.helper}>
                  {selectedTask.assignment.status === 'submitted'
                    ? 'وصلت محاولتك إلى المعلم، وستظهر نتيجة المراجعة هنا.'
                    : selectedTask.assignment.status === 'passed'
                      ? 'أتممت هذه المهمة بنجاح.'
                      : 'لا يمكن إعادة التسليم لهذه المهمة في حالتها الحالية.'}
                </Text>
              )}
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
  notice: { color: tokens.color.brand, textAlign: 'right', fontWeight: '700', lineHeight: 22 },
  error: { color: tokens.color.error, textAlign: 'right', lineHeight: 22 },
  sectionHeader: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { color: tokens.color.text, textAlign: 'right', fontSize: 17, fontWeight: '800' },
  textButton: { minHeight: tokens.touchTarget.universal, minWidth: tokens.touchTarget.universal, alignItems: 'center', justifyContent: 'center', padding: 8 },
  textButtonLabel: { color: tokens.color.brand, fontWeight: '800' },
  loader: { marginTop: 25 },
  emptyCard: { backgroundColor: tokens.color.surface, borderWidth: 1, borderColor: tokens.color.border, borderRadius: 18, padding: 18, gap: 8 },
  taskCard: { backgroundColor: tokens.color.surface, borderWidth: 1, borderColor: tokens.color.border, borderRadius: 20, padding: 16, gap: 10 },
  cardTop: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  type: { color: tokens.color.brand, fontSize: 12, fontWeight: '800' },
  status: { color: tokens.color.status, textAlign: 'right', fontSize: 12, fontWeight: '800' },
  cardTitle: { color: tokens.color.text, textAlign: 'right', fontWeight: '800', fontSize: 16 },
  body: { color: tokens.color.muted, textAlign: 'right', fontSize: 13, lineHeight: 22 },
  secondaryButton: { minHeight: tokens.touchTarget.universal, borderRadius: 12, borderWidth: 1, borderColor: tokens.color.brandBorder, backgroundColor: tokens.color.surfaceSoft, alignItems: 'center', justifyContent: 'center' },
  secondaryButtonText: { color: tokens.color.brand, fontWeight: '800', fontSize: 12 },
  detailsPanel: { backgroundColor: tokens.color.brandTint, borderRadius: 15, padding: 13, gap: 11 },
  meta: { color: tokens.color.meta, textAlign: 'right', fontSize: 11 },
  latestSubmissionCard: { backgroundColor: tokens.color.surface, borderWidth: 1, borderColor: tokens.color.borderSoft, borderRadius: 13, padding: 12, gap: 8 },
  feedbackCard: { backgroundColor: tokens.color.warningSoft, borderRadius: 11, padding: 12, gap: 6 },
  feedbackLabel: { color: tokens.color.warningDeep, textAlign: 'right', fontWeight: '800', fontSize: 12 },
  feedbackText: { color: tokens.color.warningText, textAlign: 'right', lineHeight: 22, fontSize: 13 },
  submitPanel: { gap: 10 },
  submissionInput: { minHeight: 125, borderRadius: 13, borderWidth: 1, borderColor: tokens.color.fieldBorder, backgroundColor: tokens.color.surface, color: tokens.color.text, padding: 12, fontSize: 14 },
  primaryButton: { minHeight: tokens.touchTarget.universal, borderRadius: 13, backgroundColor: tokens.color.brand, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: tokens.color.surface, fontWeight: '800', fontSize: 13 },
  helper: { color: tokens.color.muted, textAlign: 'right', fontSize: 12, lineHeight: 21 },
  disabledButton: { opacity: 0.55 },
});

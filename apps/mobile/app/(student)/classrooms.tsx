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
import { ApiError } from '../../src/api/api-client';
import { apiErrorMessage, classroomTypeLabel, formatArabicDate } from '../../src/api/api-ui';
import { listMyClassrooms, requestToJoinClassroom, type Classroom } from '../../src/api/classrooms';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function StudentClassroomsScreen() {
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [classroomId, setClassroomId] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refresh() {
    setLoading(true);
    setError('');
    try {
      const result = await listMyClassrooms();
      setClassrooms(result.items);
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'تعذر تحميل حلقاتك حالياً.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleJoinRequest() {
    const id = classroomId.trim();
    setNotice('');
    setError('');

    if (!UUID_PATTERN.test(id)) {
      setError('أدخل معرّف الحلقة الذي أرسله لك المعلم بصيغة صحيحة.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await requestToJoinClassroom(id);
      setClassroomId('');
      setNotice(result.created
        ? 'أُرسل طلب الانضمام. ستظهر الحلقة بعد موافقة المعلم.'
        : 'طلبك السابق ما زال بانتظار موافقة المعلم.');
    } catch (requestError) {
      const message = requestError instanceof ApiError && requestError.code === 'CLASSROOM_ALREADY_JOINED'
        ? 'أنت عضو بالفعل في هذه الحلقة.'
        : apiErrorMessage(requestError, 'تعذر إرسال طلب الانضمام.');
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Text style={styles.eyebrow}>مساحة التعلم</Text>
        <Text style={styles.title}>حلقاتي</Text>
        <Text style={styles.description}>
          تظهر هنا الحلقات التي وافق معلمك على عضويتك فيها. لطلب الانضمام، أدخل معرّف الحلقة الذي يشاركه معك المعلم.
        </Text>
      </View>

      <View style={styles.joinCard}>
        <Text style={styles.sectionTitle}>طلب الانضمام إلى حلقة</Text>
        <TextInput
          value={classroomId}
          onChangeText={setClassroomId}
          placeholder="معرّف الحلقة"
          placeholderTextColor="#929C96"
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="معرّف الحلقة"
          style={styles.input}
          textAlign="left"
        />
        <Pressable
          accessibilityRole="button"
          disabled={submitting}
          onPress={handleJoinRequest}
          style={[styles.primaryButton, submitting && styles.disabledButton]}
        >
          {submitting
            ? <ActivityIndicator color="#FFFFFF" />
            : <Text style={styles.primaryButtonText}>إرسال طلب الانضمام</Text>}
        </Pressable>
      </View>

      {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>الحلقات النشطة</Text>
        <Pressable accessibilityRole="button" onPress={() => void refresh()} style={styles.refreshButton}>
          <Text style={styles.refreshText}>تحديث</Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color="#168B68" size="large" style={styles.loader} />
      ) : classrooms.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>لم تنضم إلى حلقة بعد</Text>
          <Text style={styles.body}>أدخل معرّف الحلقة الذي يرسله لك معلمك، ثم انتظر موافقته.</Text>
        </View>
      ) : classrooms.map((classroom) => (
        <View key={classroom.id} style={styles.classroomCard}>
          <View style={styles.cardTop}>
            <Text style={styles.classroomType}>{classroomTypeLabel(classroom.type)}</Text>
            <View style={styles.activeDot} />
          </View>
          <Text style={styles.cardTitle}>{classroom.title}</Text>
          {classroom.description
            ? <Text style={styles.body}>{classroom.description}</Text>
            : null}
          <Text style={styles.meta}>تاريخ الانضمام: {formatArabicDate(classroom.joinedAt)}</Text>
          <Text style={styles.meta}>الحالة: عضوية نشطة</Text>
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
  joinCard: { backgroundColor: '#E5F3EC', borderRadius: 22, padding: 17, gap: 12 },
  sectionTitle: { textAlign: 'right', color: '#25352F', fontSize: 17, fontWeight: '800' },
  input: { minHeight: 50, borderRadius: 13, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DCE9E0', paddingHorizontal: 13, color: '#25352F', fontSize: 14 },
  primaryButton: { minHeight: 50, backgroundColor: '#168B68', borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primaryButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  disabledButton: { opacity: 0.55 },
  notice: { textAlign: 'right', color: '#168B68', fontWeight: '700', lineHeight: 22 },
  error: { textAlign: 'right', color: '#B5413B', lineHeight: 22 },
  sectionHeader: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  refreshButton: { paddingVertical: 7, paddingHorizontal: 12 },
  refreshText: { color: '#168B68', fontWeight: '800' },
  loader: { marginTop: 25 },
  emptyCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 18, borderColor: '#E8EDE8', borderWidth: 1, gap: 8 },
  emptyTitle: { textAlign: 'right', color: '#25352F', fontWeight: '800', fontSize: 16 },
  body: { textAlign: 'right', color: '#77847D', lineHeight: 22 },
  classroomCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8EDE8', borderRadius: 20, padding: 17, gap: 9 },
  cardTop: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  classroomType: { color: '#168B68', fontWeight: '800', fontSize: 12 },
  activeDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#259B69' },
  cardTitle: { color: '#25352F', textAlign: 'right', fontSize: 18, fontWeight: '800' },
  meta: { color: '#8A958F', textAlign: 'right', fontSize: 12 },
});

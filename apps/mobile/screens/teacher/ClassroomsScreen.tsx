import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { TeacherTabParamList } from '../../navigation/types';
import { AppIcon } from '../../components/app-icon';
import { PreviewCard, PreviewEmptyState, WorkspacePage, PreviewPill, PreviewRow, PreviewSection } from '../../components/preview-ui';
import { useAuth } from '../../src/auth/auth-provider';
import { approveClassroomMember, createGroupClassroom, createIndividualClassroom, fetchMessagingContacts, fetchMyClassrooms, fetchPendingClassroomMembers } from '../../src/api/classrooms-messaging';
import type { Classroom, MessagingContact, PendingClassroomMember } from '../../src/api/classrooms-messaging';

export default function TeacherClassroomsScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<TeacherTabParamList>>();
  const { session } = useAuth();
  const token = session?.access_token;
  const [rooms, setRooms] = useState<Classroom[]>([]);
  const [students, setStudents] = useState<MessagingContact[]>([]);
  const [creatingFor, setCreatingFor] = useState<string | null>(null);
  const [pending, setPending] = useState<Array<PendingClassroomMember & { classroomId: string; classroomTitle: string }>>([]);
  const [title, setTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    if (!token) { setRooms([]); setStudents([]); setPending([]); setLoading(false); return; }
    setError(null);
    try {
      const [list, relatedContacts] = await Promise.all([fetchMyClassrooms(token), fetchMessagingContacts(token)]);
      setStudents(relatedContacts.filter(contact => contact.role === 'student'));
      const requests = await Promise.all(list.map(async room => (await fetchPendingClassroomMembers(token, room.id)).map(member => ({ ...member, classroomId: room.id, classroomTitle: room.title }))));
      setRooms(list); setPending(requests.flat());
    } catch { setError('تعذر تحميل الحلقات أو طلبات الانضمام. تحقق من الاتصال والصلاحيات.'); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => { setRooms([]); setStudents([]); setPending([]); setLoading(true); void refresh(); }, [refresh]);
  const create = async () => {
    const clean = title.trim();
    if (!token || !clean || creating) return;
    setCreating(true);
    try { await createGroupClassroom(token, clean); setTitle(''); Alert.alert('تم إنشاء الحلقة', 'أصبحت الحلقة محفوظة في قاعدة البيانات.'); await refresh(); }
    catch { Alert.alert('تعذر إنشاء الحلقة', 'تحقق من اعتماد حساب المعلم والاتصال.'); }
    finally { setCreating(false); }
  };
  const createIndividual = async (student: MessagingContact) => {
    if (!token || creatingFor) return;
    setCreatingFor(student.id);
    try {
      const roomTitle = title.trim() || 'حلقة فردية · ' + student.displayName;
      await createIndividualClassroom(token, roomTitle, student.id);
      setTitle('');
      Alert.alert('تم إنشاء الحلقة الفردية', 'أصبحت الحلقة مرتبطة بالطالب المحدد.');
      await refresh();
    } catch {
      Alert.alert('تعذر إنشاء الحلقة الفردية', 'تحقق من العلاقة التعليمية النشطة وحالة الطالب.');
    } finally { setCreatingFor(null); }
  };
  const approve = async (item: typeof pending[number]) => {
    if (!token || busyId) return;
    setBusyId(item.studentId);
    try { await approveClassroomMember(token, item.classroomId, item.studentId); Alert.alert('تم قبول الطالب', 'أصبحت عضويته نشطة في الحلقة.'); await refresh(); }
    catch { Alert.alert('تعذر قبول الطلب', 'ربما تغيرت العضوية أو انتهت العلاقة التعليمية.'); }
    finally { setBusyId(null); }
  };
  return <WorkspacePage role="teacher" title="إدارة الحلقات" subtitle="أنشئ غرفك التعليمية وأدر طلبات الانضمام." onBack={() => navigation.navigate('Home')}>
    <PreviewCard>
      <Text style={styles.sectionTitle}>إنشاء حلقة جماعية</Text>
      <TextInput value={title} onChangeText={setTitle} placeholder="اسم الحلقة" textAlign="right" maxLength={120} style={styles.input} />
      <Pressable disabled={!title.trim() || creating} onPress={() => void create()} style={[styles.create, (!title.trim() || creating) && styles.disabled]}><Text style={styles.createText}>{creating ? 'جارٍ الإنشاء...' : 'إنشاء الحلقة'}</Text></Pressable>
    </PreviewCard>
    <PreviewSection title="حلقات فردية" subtitle="أنشئ غرفة خاصة لطالب تربطك به علاقة تعليم نشطة." trailing={String(students.length)}>
      {!loading && !error && students.length === 0 ? <PreviewEmptyState icon="info" title="لا يوجد طلاب مرتبطون" body="ستظهر هنا حسابات الطلاب المرتبطة بك بعد اعتماد العلاقة التعليمية." /> : students.map(student => <PreviewCard key={student.id}>
        <Text style={styles.roomTitle}>{student.displayName}</Text>
        <Pressable disabled={creatingFor !== null} onPress={() => void createIndividual(student)} style={[styles.create, creatingFor !== null && styles.disabled]}>
          <Text style={styles.createText}>{creatingFor === student.id ? 'جارٍ الإنشاء...' : 'إنشاء حلقة فردية'}</Text>
        </Pressable>
      </PreviewCard>)}
    </PreviewSection>
    {loading ? <ActivityIndicator color="#087C68" /> : null}
    {error ? <Text style={styles.error}>{error}</Text> : null}
    <PreviewSection title="حلقاتي" subtitle="الغرف التي يملكها حساب المعلم الحالي." trailing={String(rooms.length)}>
      {!loading && !error && rooms.length === 0 ? <PreviewEmptyState icon="book" title="ابدأ بإنشاء حلقتك الأولى" body="ستظهر هنا الحلقات الفعلية بعد إنشائها." /> : rooms.map(room => <PreviewCard key={room.id}>
        <View style={styles.heading}><PreviewPill label={room.status === 'active' ? 'نشطة' : room.status} tone="green" /><Text style={styles.roomTitle}>{room.title}</Text></View>
        <PreviewRow label="النوع" value={room.type === 'group' ? 'جماعية' : 'فردية'} icon="book" />
        <PreviewRow label="الأعضاء النشطون" value={String(room.memberCount)} icon="book" />
      </PreviewCard>)}
    </PreviewSection>
    <PreviewSection title="طلبات الانضمام" subtitle="لا تُقبل العضوية إلا بعد موافقة مالك الحلقة." trailing={String(pending.length)}>
      {!loading && !error && pending.length === 0 ? <PreviewEmptyState icon="book" title="لا توجد طلبات معلقة" body="ستظهر الطلبات الجديدة هنا." /> : pending.map(item => <PreviewCard key={item.membershipId}>
        <Text style={styles.roomTitle}>{item.displayName}</Text>
        <Text style={styles.helper}>{item.classroomTitle}</Text>
        <Pressable disabled={busyId === item.studentId} onPress={() => void approve(item)} style={styles.create}><Text style={styles.createText}>قبول الانضمام</Text></Pressable>
      </PreviewCard>)}
    </PreviewSection>
    <Pressable onPress={() => { setLoading(true); void refresh(); }} style={styles.refresh}><AppIcon name="clock" color="#087C68" size={16} /><Text style={styles.refreshText}>تحديث</Text></Pressable>
  </WorkspacePage>;
}
const styles = StyleSheet.create({
  sectionTitle: { color: '#173A32', fontSize: 13, fontWeight: '900', textAlign: 'right' },
  input: { minHeight: 46, borderWidth: 1, borderColor: '#DDE9E3', borderRadius: 12, paddingHorizontal: 12, color: '#173A32' },
  create: { minHeight: 42, borderRadius: 12, backgroundColor: '#087C68', alignItems: 'center', justifyContent: 'center' },
  createText: { color: '#FFFFFF', fontWeight: '800', fontSize: 11 },
  disabled: { opacity: 0.5 },
  heading: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  roomTitle: { color: '#173A32', fontSize: 12, fontWeight: '900', textAlign: 'right' },
  helper: { color: '#75847E', fontSize: 10, textAlign: 'right' },
  error: { color: '#A34D43', fontSize: 11, textAlign: 'right' },
  refresh: { minHeight: 40, flexDirection: 'row-reverse', justifyContent: 'center', alignItems: 'center', gap: 7, backgroundColor: '#EAF5F1', borderRadius: 12 },
  refreshText: { color: '#087C68', fontSize: 10, fontWeight: '800' },
});

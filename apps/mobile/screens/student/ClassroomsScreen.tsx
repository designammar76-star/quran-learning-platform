import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { StudentTabParamList } from '../../navigation/types';
import { AppIcon } from '../../components/app-icon';
import { PreviewCard, PreviewEmptyState, WorkspacePage, PreviewPill, PreviewRow, PreviewSection } from '../../components/preview-ui';
import { useAuth } from '../../src/auth/auth-provider';
import { fetchAvailableClassrooms, fetchMyClassrooms, requestClassroomJoin } from '../../src/api/classrooms-messaging';
import type { Classroom } from '../../src/api/classrooms-messaging';

export default function StudentClassroomsScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<StudentTabParamList>>();
  const { session } = useAuth();
  const token = session?.access_token;
  const sessionTokenRef = useRef<string | null>(token ?? null);
  const [mine, setMine] = useState<Classroom[]>([]);
  const [available, setAvailable] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    if (!token) { setMine([]); setAvailable([]); setLoading(false); return; }
    setError(null);
    try {
      const [joined, discoverable] = await Promise.all([fetchMyClassrooms(token), fetchAvailableClassrooms(token)]);
      if (sessionTokenRef.current !== token) return;
      setMine(joined); setAvailable(discoverable);
    } catch { if (sessionTokenRef.current === token) setError('تعذر تحميل الحلقات. تحقق من الاتصال والصلاحيات ثم أعد المحاولة.'); }
    finally { if (sessionTokenRef.current === token) setLoading(false); }
  }, [token]);
  useEffect(() => {
    sessionTokenRef.current = token ?? null;
    setMine([]); setAvailable([]); setBusyId(null); setError(null); setLoading(Boolean(token));
    if (token) void refresh(); else setLoading(false);
    return () => { if (sessionTokenRef.current === token) sessionTokenRef.current = null; };
  }, [token, refresh]);
  const join = async (room: Classroom) => {
    if (!token || busyId) return;
    const requestToken = token;
    setBusyId(room.id);
    try { await requestClassroomJoin(requestToken, room.id); if (sessionTokenRef.current !== requestToken) return; Alert.alert('تم إرسال الطلب', 'سيظهر طلب الانضمام لدى معلم الحلقة للمراجعة.'); await refresh(); }
    catch { if (sessionTokenRef.current === requestToken) Alert.alert('تعذر إرسال الطلب', 'قد لا تكون هناك علاقة تعليم نشطة مع المعلم أو أن حالة الحلقة تغيرت.'); }
    finally { if (sessionTokenRef.current === requestToken) setBusyId(null); }
  };
  const card = (room: Classroom, joined: boolean) => <PreviewCard key={room.id}>
    <View style={styles.heading}><PreviewPill label={joined ? (room.membershipStatus === 'active' ? 'عضوية نشطة' : 'بانتظار الموافقة') : room.membershipStatus === 'pending' ? 'بانتظار الموافقة' : 'متاحة لك'} tone={joined ? 'green' : 'gold'} /><Text style={styles.roomTitle}>{room.title}</Text></View>
    <PreviewRow label="المعلم" value={room.teacherName} icon="book" />
    <PreviewRow label="النوع" value={room.type === 'group' ? 'جماعية' : 'فردية'} icon="book" />
    <PreviewRow label="المشاركون" value={String(room.memberCount)} icon="book" />
    {joined && room.status === 'active' && room.membershipStatus === 'active' ? <Pressable onPress={() => navigation.navigate('Communication', { classroomId: room.id })} style={styles.openConversation}><AppIcon name="message" color="#087C68" size={15} /><Text style={styles.openConversationText}>فتح محادثة الحلقة</Text></Pressable> : null}
    {!joined && room.membershipStatus !== 'pending' ? <Pressable disabled={busyId === room.id} onPress={() => void join(room)} style={styles.join}><Text style={styles.joinText}>{busyId === room.id ? 'جارٍ الإرسال...' : 'طلب الانضمام'}</Text></Pressable> : null}
  </PreviewCard>;
  return <WorkspacePage role="student" title="حلقاتي التعليمية" subtitle="حلقاتك وطلبات الانضمام المرتبطة بمعلميك." onBack={() => navigation.navigate('Home')}>
    {loading ? <ActivityIndicator color="#087C68" /> : null}
    {error ? <Text style={styles.error}>{error}</Text> : null}
    <PreviewSection title="حلقاتي" subtitle="الغرف التي أصبحت عضواً فيها." trailing={String(mine.length)}>
      {!loading && !error && mine.length === 0 ? <PreviewEmptyState icon="book" title="لا توجد عضويات بعد" body="ستظهر حلقاتك هنا بعد قبول طلب الانضمام." /> : mine.map(room => card(room, true))}
    </PreviewSection>
    <PreviewSection title="حلقات متاحة" subtitle="لا تظهر إلا الحلقات التي توجد لك مع مالكها علاقة تعليم نشطة." trailing={String(available.length)}>
      {!loading && !error && available.length === 0 ? <PreviewEmptyState icon="search" title="لا توجد حلقات متاحة" body="عندما يربطك معلم بحسابك ستظهر حلقاته هنا." /> : available.map(room => card(room, false))}
    </PreviewSection>
    <Pressable onPress={() => { setLoading(true); void refresh(); }} style={styles.refresh}><AppIcon name="clock" color="#087C68" size={16} /><Text style={styles.refreshText}>تحديث الحلقات</Text></Pressable>
  </WorkspacePage>;
}
const styles = StyleSheet.create({
  heading: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' },
  roomTitle: { color: '#173A32', fontSize: 13, fontWeight: '900', textAlign: 'right' },
  join: { minHeight: 42, borderRadius: 12, backgroundColor: '#087C68', alignItems: 'center', justifyContent: 'center' },
  openConversation: { minHeight: 40, borderRadius: 11, borderWidth: 1, borderColor: '#BBDCD0', backgroundColor: '#F0F8F4', flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 7 },
  openConversationText: { color: '#087C68', fontSize: 11, fontWeight: '800' },
  joinText: { color: '#FFFFFF', fontWeight: '800', fontSize: 11 },
  error: { color: '#A34D43', textAlign: 'right', fontSize: 11 },
  refresh: { minHeight: 40, flexDirection: 'row-reverse', justifyContent: 'center', alignItems: 'center', gap: 7, backgroundColor: '#EAF5F1', borderRadius: 12 },
  refreshText: { color: '#087C68', fontSize: 10, fontWeight: '800' },
});

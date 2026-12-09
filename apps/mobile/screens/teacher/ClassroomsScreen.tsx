import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { TeacherTabParamList } from '../../navigation/types';
import { AppIcon } from '../../components/app-icon';
import {
  PreviewCard,
  PreviewMetric,
  PreviewPage,
  PreviewPill,
  PreviewRow,
  PreviewSection,
} from '../../components/preview-ui';
import { StyleSheet, Text, View } from 'react-native';

const rooms = [
  { id: 'class-1', name: 'حلقة الفاتحة', type: 'جماعية', students: '١٢ طالبًا', time: 'الأحد والثلاثاء · ٤:٣٠ م', state: 'نشطة' },
  { id: 'class-2', name: 'مراجعة جزء عمّ', type: 'جماعية', students: '٨ طلاب', time: 'الاثنين والأربعاء · ٦:٠٠ م', state: 'نشطة' },
  { id: 'class-3', name: 'جلسة فردية', type: 'فردية', students: 'طالب واحد', time: 'الخميس · ٥:٣٠ م', state: 'نموذج فردي' },
];

export default function TeacherClassroomsScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<TeacherTabParamList>>();

  return (
    <PreviewPage
      role="teacher"
      title="إدارة الحلقات"
      subtitle="نظّم المساحات التعليمية الجماعية والفردية."
      onBack={() => navigation.navigate('Home')}
    >
      <View style={styles.metrics}>
        <PreviewMetric label="الحلقات" value="٣" icon="book" />
        <PreviewMetric label="الطلاب" value="٢١" icon="users" />
        <PreviewMetric label="الأنواع" value="٢" icon="chart" tone="gold" />
      </View>

      <PreviewSection title="حلقات المعلم" subtitle="أمثلة افتراضية لتصميم قائمة الإدارة.">
        {rooms.map((room) => (
          <PreviewCard key={room.id}>
            <View style={styles.cardHeading}>
              <PreviewPill label={room.state} tone="green" />
              <View style={styles.titleCopy}>
                <Text style={styles.roomTitle}>{room.name}</Text>
                <Text style={styles.roomType}>{room.type}</Text>
              </View>
              <View style={styles.icon}><AppIcon name="users" color="#087C68" size={21} /></View>
            </View>
            <PreviewRow label="عدد الطلاب" value={room.students} icon="users" />
            <PreviewRow label="الجدول" value={room.time} icon="calendar" />
          </PreviewCard>
        ))}
      </PreviewSection>

      <PreviewCard tone="mint">
        <Text style={styles.noteTitle}>إنشاء الحلقة</Text>
        <Text style={styles.noteBody}>سيُفعّل إنشاء الحلقات بعد ربط الحساب المعتمد والتحقق من ملكية المعلم وصلاحياته على الخادم.</Text>
      </PreviewCard>
    </PreviewPage>
  );
}

const styles = StyleSheet.create({
  metrics: { flexDirection: 'row-reverse', gap: 8 },
  cardHeading: { flexDirection: 'row-reverse', alignItems: 'center', gap: 9 },
  titleCopy: { flex: 1, alignItems: 'flex-end', gap: 3 },
  roomTitle: { color: '#173A32', fontSize: 13, fontWeight: '900' },
  roomType: { color: '#75847E', fontSize: 9 },
  icon: { width: 40, height: 40, borderRadius: 14, backgroundColor: '#EAF5F1', alignItems: 'center', justifyContent: 'center' },
  noteTitle: { color: '#173A32', fontSize: 13, fontWeight: '900', textAlign: 'right' },
  noteBody: { color: '#536E63', fontSize: 10, lineHeight: 19, textAlign: 'right' },
});

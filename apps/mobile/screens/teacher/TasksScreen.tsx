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

const tasks = [
  { id: 'task-1', title: 'مراجعة سورة الفاتحة', room: 'حلقة الفاتحة', due: 'الأربعاء · ٨:٠٠ م', state: 'بانتظار التسليم', tone: 'gold' as const, icon: 'book' as const },
  { id: 'task-2', title: 'تثبيت الحفظ السابق', room: 'مراجعة جزء عمّ', due: 'الخميس · ٦:٠٠ م', state: 'قيد المتابعة', tone: 'blue' as const, icon: 'check' as const },
  { id: 'task-3', title: 'قراءة ومراجعة', room: 'جلسة فردية', due: 'الجمعة · ٥:٠٠ م', state: 'مكتملة في المثال', tone: 'green' as const, icon: 'calendar' as const },
];

export default function TeacherTasksScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<TeacherTabParamList>>();

  return (
    <PreviewPage
      role="teacher"
      title="المهام التعليمية"
      subtitle="خطط القراءة والمراجعة ومتابعة التسليمات."
      onBack={() => navigation.navigate('Home')}
    >
      <View style={styles.metrics}>
        <PreviewMetric label="مهام معروضة" value="٣" icon="clipboard" />
        <PreviewMetric label="تحتاج متابعة" value="١" icon="clock" tone="gold" />
        <PreviewMetric label="حالات" value="٣" icon="chart" />
      </View>

      <PreviewSection title="قائمة المهام" subtitle="حالات اصطناعية لعرض بنية المتابعة.">
        {tasks.map((task) => (
          <PreviewCard key={task.id}>
            <View style={styles.taskHeading}>
              <PreviewPill label={task.state} tone={task.tone} />
              <View style={styles.taskCopy}>
                <Text style={styles.taskTitle}>{task.title}</Text>
                <Text style={styles.taskRoom}>{task.room}</Text>
              </View>
              <View style={styles.icon}><AppIcon name={task.icon} color="#087C68" size={21} /></View>
            </View>
            <PreviewRow label="موعد التسليم" value={task.due} icon="calendar" />
            <PreviewRow label="الإجراء" value="غير متاح في المعاينة" />
          </PreviewCard>
        ))}
      </PreviewSection>

      <PreviewCard tone="mint">
        <Text style={styles.noteTitle}>إنشاء ومراجعة المهام</Text>
        <Text style={styles.noteBody}>في النظام الفعلي ستُقيّد المهام بالحلقات التي يملكها المعلم، وتُراجع التسليمات وفق علاقة الطالب والمعلم. لا توجد عمليات إنشاء أو تعديل أو حفظ هنا.</Text>
      </PreviewCard>
    </PreviewPage>
  );
}

const styles = StyleSheet.create({
  metrics: { flexDirection: 'row-reverse', gap: 8 },
  taskHeading: { flexDirection: 'row-reverse', alignItems: 'center', gap: 9 },
  taskCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  taskTitle: { color: '#173A32', fontSize: 12, fontWeight: '900' },
  taskRoom: { color: '#75847E', fontSize: 9 },
  icon: { width: 38, height: 38, borderRadius: 14, backgroundColor: '#EAF5F1', alignItems: 'center', justifyContent: 'center' },
  noteTitle: { color: '#173A32', fontSize: 13, fontWeight: '900', textAlign: 'right' },
  noteBody: { color: '#536E63', fontSize: 10, lineHeight: 19, textAlign: 'right' },
});

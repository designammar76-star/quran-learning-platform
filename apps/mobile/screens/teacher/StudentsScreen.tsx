import { useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { TeacherTabParamList } from '../../navigation/types';
import { AppIcon } from '../../components/app-icon';
import {
  PreviewCard,
  PreviewEmptyState,
  PreviewPage,
  PreviewPill,
  PreviewProgress,
  PreviewSection,
} from '../../components/preview-ui';
import { StyleSheet, Text, TextInput, View } from 'react-native';

const students = [
  { id: 'student-1', name: 'ليان محمود', room: 'حلقة الفاتحة', stage: 'المرحلة ١٢', progress: 72, status: 'متابعة منتظمة' },
  { id: 'student-2', name: 'آدم خالد', room: 'مراجعة جزء عمّ', stage: 'المرحلة ٨', progress: 48, status: 'يحتاج متابعة' },
  { id: 'student-3', name: 'نور أحمد', room: 'حلقة الفاتحة', stage: 'المرحلة ١٥', progress: 86, status: 'متابعة منتظمة' },
  { id: 'student-4', name: 'يوسف سامر', room: 'جلسة فردية', stage: 'المرحلة ٤', progress: 24, status: 'بداية المسار' },
];

export default function TeacherStudentsScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<TeacherTabParamList>>();
  const [query, setQuery] = useState('');
  const filteredStudents = useMemo(() => {
    const normalized = query.trim();
    return students.filter((student) =>
      student.name.includes(normalized) || student.room.includes(normalized),
    );
  }, [query]);

  return (
    <PreviewPage
      role="teacher"
      title="طلابك"
      subtitle="نظرة منظمة على الطلاب المرتبطين بحلقاتك."
      onBack={() => navigation.navigate('Home')}
    >
      <PreviewSection title="قائمة الطلاب" subtitle="بحث محلي في بيانات افتراضية فقط.">
        <View style={styles.searchBox}>
          <AppIcon name="search" color="#75847E" size={18} />
          <TextInput
            accessibilityLabel="البحث عن طالب أو حلقة"
            value={query}
            onChangeText={setQuery}
            placeholder="ابحث بالاسم أو الحلقة..."
            placeholderTextColor="#92A099"
            style={styles.searchInput}
            textAlign="right"
          />
        </View>

        {filteredStudents.length ? filteredStudents.map((student) => (
          <PreviewCard key={student.id}>
            <View style={styles.studentTop}>
              <View style={styles.avatar}><AppIcon name="user" color="#087C68" size={20} /></View>
              <View style={styles.studentCopy}>
                <Text style={styles.studentName}>{student.name}</Text>
                <Text style={styles.studentRoom}>{student.room} · {student.stage}</Text>
              </View>
              <PreviewPill label={student.status} tone={student.status === 'يحتاج متابعة' ? 'gold' : 'green'} />
            </View>
            <PreviewProgress value={student.progress} label="مؤشر توضيحي للمسار" />
          </PreviewCard>
        )) : (
          <PreviewEmptyState title="لا توجد نتيجة مطابقة" body="جرّب اسماً أو اسم حلقة آخر." icon="search" />
        )}
      </PreviewSection>

      <PreviewCard tone="cream">
        <Text style={styles.disclaimer}>هذه القائمة لا تمثل طلاباً حقيقيين أو تقارير محفوظة. الوصول الفعلي سيُقيّد بعلاقة المعلم والطالب وعضوية الحلقة.</Text>
      </PreviewCard>
    </PreviewPage>
  );
}

const styles = StyleSheet.create({
  searchBox: { minHeight: 47, borderRadius: 15, borderWidth: 1, borderColor: '#DDE7E1', backgroundColor: '#FFFFFF', flexDirection: 'row-reverse', alignItems: 'center', paddingHorizontal: 13, gap: 9 },
  searchInput: { flex: 1, color: '#173A32', fontSize: 12, paddingVertical: 9 },
  studentTop: { flexDirection: 'row-reverse', alignItems: 'center', gap: 9 },
  avatar: { width: 39, height: 39, borderRadius: 14, backgroundColor: '#EAF5F1', alignItems: 'center', justifyContent: 'center' },
  studentCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  studentName: { color: '#173A32', fontSize: 12, fontWeight: '900' },
  studentRoom: { color: '#75847E', fontSize: 9 },
  disclaimer: { color: '#6F623F', fontSize: 10, lineHeight: 19, textAlign: 'right' },
});

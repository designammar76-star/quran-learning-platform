import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { StudentTabParamList } from '../../navigation/types';
import { AppIcon } from '../../components/app-icon';
import {
  PreviewCard,
  PreviewPage,
  PreviewPill,
  PreviewRow,
  PreviewSection,
} from '../../components/preview-ui';
import { StyleSheet, Text, View } from 'react-native';

const preferences = [
  { id: 'privacy', label: 'الخصوصية والموافقة', detail: 'تُدار وفق سياسة حماية الطالب وولي الأمر.', icon: 'shield' as const },
  { id: 'notifications', label: 'الإشعارات', detail: 'تفضيلات التنبيه ومواعيد التذكير.', icon: 'bell' as const },
  { id: 'appearance', label: 'المظهر', detail: 'خيارات الواجهة المناسبة للفئة العمرية.', icon: 'settings' as const },
];

export default function StudentProfileScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<StudentTabParamList>>();

  return (
    <PreviewPage
      role="student"
      title="ملف الطالب"
      subtitle="مكان واحد للبيانات الشخصية والتفضيلات."
      onBack={() => navigation.navigate('Home')}
    >
      <PreviewCard>
        <View style={styles.profileTop}>
          <View style={styles.avatar}><AppIcon name="user" color="#087C68" size={30} /></View>
          <View style={styles.profileCopy}>
            <PreviewPill label="بيانات افتراضية" tone="muted" />
            <Text style={styles.name}>طالب تجريبي</Text>
            <Text style={styles.subname}>لا يوجد حساب متصل</Text>
          </View>
        </View>
        <PreviewRow label="الدور" value="طالب" />
        <PreviewRow label="الفئة العمرية" value="تُحدد من ملف موثوق" />
        <PreviewRow label="ولي الأمر" value="لا توجد موافقة مسجلة" />
        <PreviewRow label="حالة الحساب" value="معاينة فقط" />
      </PreviewCard>

      <PreviewSection title="تفضيلات الحساب" subtitle="هذه عناصر تصميمية وليست إعدادات قابلة للحفظ بعد.">
        {preferences.map((item) => (
          <PreviewCard key={item.id}>
            <View style={styles.preference}>
              <View style={styles.preferenceIcon}><AppIcon name={item.icon} color="#087C68" size={20} /></View>
              <View style={styles.preferenceCopy}>
                <Text style={styles.preferenceTitle}>{item.label}</Text>
                <Text style={styles.preferenceDetail}>{item.detail}</Text>
              </View>
            </View>
          </PreviewCard>
        ))}
      </PreviewSection>
    </PreviewPage>
  );
}

const styles = StyleSheet.create({
  profileTop: { flexDirection: 'row-reverse', alignItems: 'center', gap: 13 },
  avatar: { width: 64, height: 64, borderRadius: 23, backgroundColor: '#EAF5F1', alignItems: 'center', justifyContent: 'center' },
  profileCopy: { flex: 1, alignItems: 'flex-end', gap: 5 },
  name: { color: '#173A32', fontSize: 18, fontWeight: '900' },
  subname: { color: '#75847E', fontSize: 10 },
  preference: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  preferenceIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#EAF5F1', alignItems: 'center', justifyContent: 'center' },
  preferenceCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  preferenceTitle: { color: '#173A32', fontSize: 12, fontWeight: '900' },
  preferenceDetail: { color: '#75847E', fontSize: 10, lineHeight: 17, textAlign: 'right' },
});

import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { TeacherTabParamList } from '../../navigation/types';
import { AppIcon } from '../../components/app-icon';
import {
  PreviewCard,
  PreviewPage,
  PreviewPill,
  PreviewRow,
  PreviewSection,
} from '../../components/preview-ui';
import { StyleSheet, Text, View } from 'react-native';

const settings = [
  { id: 'verification', title: 'التحقق المهني', description: 'مراجعة المستندات واعتماد المعلم من إدارة المنصة.', icon: 'shield' as const },
  { id: 'notifications', title: 'الإشعارات', description: 'تنبيهات المهام والجلسات ورسائل الطلاب المرتبطين.', icon: 'bell' as const },
  { id: 'preferences', title: 'تفضيلات الحساب', description: 'اللغة والمظهر وخيارات الاستخدام.', icon: 'settings' as const },
];

export default function TeacherProfileScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<TeacherTabParamList>>();

  return (
    <PreviewPage
      role="teacher"
      title="الملف المهني"
      subtitle="بيانات المعلم وحالة التحقق وإعدادات الحساب."
      onBack={() => navigation.navigate('Home')}
    >
      <PreviewCard>
        <View style={styles.profileTop}>
          <View style={styles.avatar}><AppIcon name="graduationCap" color="#A77B24" size={29} /></View>
          <View style={styles.profileCopy}>
            <PreviewPill label="ملف افتراضي" tone="muted" />
            <Text style={styles.name}>معلم تجريبي</Text>
            <Text style={styles.subname}>لا يوجد حساب متصل</Text>
          </View>
        </View>
        <PreviewRow label="نوع الحساب" value="معلم" />
        <PreviewRow label="حالة الاعتماد" value="تحتاج إلى مراجعة رسمية" />
        <PreviewRow label="ملكية الحلقات" value="لا توجد ملكية فعلية" />
        <PreviewRow label="صلاحيات الطلاب" value="لا توجد علاقة تعليمية فعلية" />
      </PreviewCard>

      <PreviewSection title="إعدادات المعلم" subtitle="مخطط واجهة فقط؛ لا تُعدّل هذه العناصر حساباً حقيقياً.">
        {settings.map((item) => (
          <PreviewCard key={item.id}>
            <View style={styles.setting}>
              <View style={styles.settingIcon}><AppIcon name={item.icon} color="#087C68" size={20} /></View>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>{item.title}</Text>
                <Text style={styles.settingDescription}>{item.description}</Text>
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
  avatar: { width: 63, height: 63, borderRadius: 22, backgroundColor: '#FFF4D4', alignItems: 'center', justifyContent: 'center' },
  profileCopy: { flex: 1, alignItems: 'flex-end', gap: 5 },
  name: { color: '#173A32', fontSize: 18, fontWeight: '900' },
  subname: { color: '#75847E', fontSize: 10 },
  setting: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  settingIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#EAF5F1', alignItems: 'center', justifyContent: 'center' },
  settingCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  settingTitle: { color: '#173A32', fontSize: 12, fontWeight: '900' },
  settingDescription: { color: '#75847E', fontSize: 10, lineHeight: 17, textAlign: 'right' },
});

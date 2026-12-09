import { StyleSheet, Text, View } from 'react-native';
import { AppIcon } from '../../components/app-icon';

const COLORS = {
  deep: '#064C40',
  emerald: '#087C68',
  text: '#173A32',
  secondary: '#64756F',
  border: '#E2ECE7',
  surface: '#F8FCFA',
  white: '#FFFFFF',
};

export default function TeacherRecitationsScreen() {
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>HIFZROOM · TEACHER</Text>
        <Text style={styles.title}>مركز التسميع والتقييم</Text>
        <Text style={styles.subtitle}>
          راجع محاولات الطلاب وسجّل التقييمات التعليمية من مكان واحد.
        </Text>
      </View>
      <View style={styles.emptyCard}>
        <View style={styles.iconCircle}>
          <AppIcon name="mic" color={COLORS.emerald} size={40} />
        </View>
        <Text style={styles.emptyTitle}>لا توجد تلاوات بانتظار المراجعة</Text>
        <Text style={styles.emptyBody}>
          ستظهر هنا تسجيلات الطلاب المرتبطين بحلقاتك بعد تفعيل خدمة التسميع وربطها بالخادم.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.surface, padding: 18, gap: 18 },
  header: {
    backgroundColor: COLORS.deep,
    borderRadius: 24,
    padding: 20,
    gap: 8,
  },
  eyebrow: { color: '#B7DCCB', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  title: { color: COLORS.white, fontSize: 23, fontWeight: '900', textAlign: 'right' },
  subtitle: { color: '#E2F3EC', fontSize: 13, lineHeight: 22, textAlign: 'right' },
  emptyCard: {
    flex: 1,
    minHeight: 230,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 24,
    padding: 24,
    gap: 12,
  },
  iconCircle: {
    width: 76,
    height: 76,
    borderRadius: 40,
    backgroundColor: '#EAF5F1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { color: COLORS.text, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  emptyBody: { color: COLORS.secondary, fontSize: 12, lineHeight: 21, textAlign: 'center' },
});

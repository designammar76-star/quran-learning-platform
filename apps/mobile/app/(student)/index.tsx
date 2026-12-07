import { Link } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

export default function StudentHomeScreen() {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.greeting}>السلام عليك 👋</Text>
      <Text style={styles.heading}>خطوة صغيرة كل يوم تصنع إنجازاً كبيراً</Text>
      <View style={styles.progressCard}>
        <Text style={styles.cardTitle}>رحلة الحفظ</Text>
        <Text style={styles.progress}>المرحلة الأولى — سورة الفاتحة</Text>
        <Text style={styles.muted}>حالة تجريبية للواجهة، وليست تقدماً محفوظاً.</Text>
        <Link href="/journey" style={styles.link}>عرض رحلة الحفظ</Link>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>حلقتي</Text>
        <Text style={styles.muted}>ستظهر هنا الحلقات التي تمت الموافقة على عضويتك فيها.</Text>
        <Link href="/classrooms" style={styles.link}>عرض حلقاتي</Link>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>مهامي القادمة</Text>
        <Text style={styles.muted}>تابع تكليفات معلمك وأرسل إجاباتك واطلع على ملاحظاته.</Text>
        <Link href="/tasks" style={styles.link}>فتح المهام</Link>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16, backgroundColor: '#FFF8E9', flexGrow: 1 },
  greeting: { color: '#168B68', fontSize: 16, fontWeight: '700', textAlign: 'right' },
  heading: { color: '#25352F', fontSize: 24, lineHeight: 35, fontWeight: '800', textAlign: 'right' },
  progressCard: { backgroundColor: '#E5F3EC', borderRadius: 22, padding: 20, gap: 10 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 18, gap: 8, borderColor: '#E8EDE8', borderWidth: 1 },
  cardTitle: { color: '#25352F', fontSize: 18, fontWeight: '800', textAlign: 'right' },
  progress: { color: '#168B68', fontSize: 15, fontWeight: '700', textAlign: 'right' },
  muted: { color: '#77847D', fontSize: 14, lineHeight: 22, textAlign: 'right' },
  link: { color: '#168B68', fontWeight: '800', textAlign: 'right', paddingTop: 4 },
});

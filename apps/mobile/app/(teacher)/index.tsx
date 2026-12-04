import { StyleSheet, Text, View } from 'react-native';
export default function TeacherHomeScreen() {
  return <View style={styles.container}>
    <Text style={styles.eyebrow}>لوحة المعلم</Text>
    <Text style={styles.title}>إدارة تعليمية واضحة ومنظمة</Text>
    <View style={styles.card}><Text style={styles.cardTitle}>الحلقات</Text><Text style={styles.body}>ستظهر إحصاءات الحلقات بعد ربط الحساب والخادم.</Text></View>
    <View style={styles.card}><Text style={styles.cardTitle}>التلاوات المنتظرة</Text><Text style={styles.body}>ستظهر محاولات الطلاب التي تنتظر المراجعة.</Text></View>
    <View style={styles.card}><Text style={styles.cardTitle}>طلبات الانضمام</Text><Text style={styles.body}>لا توجد بيانات حقيقية في النسخة التأسيسية.</Text></View>
  </View>;
}
const styles = StyleSheet.create({ container: { flex: 1, padding: 20, gap: 16, backgroundColor: '#FFF8E9' }, eyebrow: { textAlign: 'right', color: '#168B68', fontWeight: '800' }, title: { textAlign: 'right', fontSize: 24, lineHeight: 36, fontWeight: '800', color: '#25352F' }, card: { padding: 18, backgroundColor: '#FFFFFF', borderColor: '#E8EDE8', borderWidth: 1, borderRadius: 20, gap: 8 }, cardTitle: { textAlign: 'right', color: '#25352F', fontSize: 18, fontWeight: '800' }, body: { textAlign: 'right', color: '#77847D', lineHeight: 23 } });

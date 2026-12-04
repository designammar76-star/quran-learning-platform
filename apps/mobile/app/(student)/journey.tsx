import { StyleSheet, Text, View } from 'react-native';
export default function JourneyScreen() {
  return <View style={styles.container}><Text style={styles.title}>رحلة الحفظ</Text><Text style={styles.stage}>١ — الفاتحة</Text><Text style={styles.note}>المراحل التالية لا تفتح إلا بعد الاختبار واعتماد المعلم. البيانات الحالية للمعاينة فقط.</Text></View>;
}
const styles = StyleSheet.create({ container: { flex: 1, padding: 24, backgroundColor: '#FFF8E9', gap: 16 }, title: { textAlign: 'right', fontSize: 24, fontWeight: '800', color: '#25352F' }, stage: { textAlign: 'right', backgroundColor: '#E5F3EC', color: '#168B68', padding: 18, borderRadius: 18, fontSize: 18, fontWeight: '800' }, note: { textAlign: 'right', color: '#77847D', lineHeight: 24 } });

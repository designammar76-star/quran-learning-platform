import { StyleSheet, Text, View } from 'react-native';
export default function RoomScreen() {
  return <View style={styles.container}><Text style={styles.title}>غرفة التلاوة</Text><Text style={styles.body}>الغرفة هنا نموذج واجهة فقط. لن يتم تفعيل المراسلة أو الصوت قبل تنفيذ المصادقة والعضوية والتحقق من الصلاحيات على الخادم.</Text></View>;
}
const styles = StyleSheet.create({ container: { flex: 1, padding: 24, backgroundColor: '#FFF8E9', gap: 12 }, title: { textAlign: 'right', fontSize: 24, fontWeight: '800', color: '#25352F' }, body: { textAlign: 'right', color: '#77847D', lineHeight: 24 } });

import { StyleSheet, Text, View } from 'react-native';
export default function StudentProfileScreen() {
  return <View style={styles.container}><Text style={styles.title}>حسابي</Text><Text style={styles.body}>ملف الطالب وإعدادات الخصوصية والثيم ستُضاف بعد بناء الهوية والموافقة.</Text></View>;
}
const styles = StyleSheet.create({ container: { flex: 1, backgroundColor: '#FFF8E9', padding: 24, gap: 12 }, title: { textAlign: 'right', fontSize: 24, fontWeight: '800', color: '#25352F' }, body: { textAlign: 'right', color: '#77847D', lineHeight: 24 } });

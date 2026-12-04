import { StyleSheet, Text, View } from 'react-native';
export default function Screen() {
  return <View style={styles.container}><Text style={styles.title}>إدارة الغرف</Text><Text style={styles.body}>هذه مساحة تأسيسية ستُربط بواجهات API والصلاحيات بعد إكمال طبقة الهوية.</Text></View>;
}
const styles = StyleSheet.create({ container: { flex: 1, padding: 24, backgroundColor: '#FFF8E9', gap: 12 }, title: { textAlign: 'right', fontSize: 24, fontWeight: '800', color: '#25352F' }, body: { textAlign: 'right', color: '#77847D', lineHeight: 24 } });

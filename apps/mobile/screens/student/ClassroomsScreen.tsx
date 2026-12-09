import { StyleSheet, Text, View } from 'react-native';
export default function ClassroomsScreen() {
  return <View style={styles.container}><Text style={styles.title}>حلقاتي</Text><Text style={styles.body}>ستظهر هنا الحلقات التي تمت الموافقة على عضويتك فيها.</Text></View>;
}
const styles = StyleSheet.create({ container: { flex: 1, backgroundColor: '#FFF8E9', padding: 24, gap: 12 }, title: { textAlign: 'right', fontSize: 24, fontWeight: '800', color: '#25352F' }, body: { textAlign: 'right', color: '#77847D', lineHeight: 24 } });

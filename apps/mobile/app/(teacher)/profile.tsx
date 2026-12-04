import { StyleSheet, Text, View } from 'react-native';

export default function TeacherProfileScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>حسابي</Text>
      <Text style={styles.body}>
        الملف المهني وحالة التحقق وإعدادات الحساب ستظهر هنا بعد تنفيذ الهوية وربط الخادم.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF8E9', padding: 24, gap: 12 },
  title: { textAlign: 'right', fontSize: 24, fontWeight: '800', color: '#25352F' },
  body: { textAlign: 'right', color: '#77847D', lineHeight: 24 },
});

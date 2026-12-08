import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const C = {
  deep: '#064C40',
  emerald: '#087C68',
  text: '#173A32',
  secondary: '#64756F',
  border: '#E2ECE7',
  surface: '#F8FCFA',
  white: '#FFFFFF',
  mint: '#EAF5F1',
};

export default function StudentCommunicationScreen() {
  const router = useRouter();

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>HIFZROOM · STUDENT</Text>
        <Text style={styles.title}>التواصل مع معلمك</Text>
        <Text style={styles.subtitle}>تابع رسائل معلمك وتواصل معه من مساحة واحدة.</Text>
      </View>
      <View style={styles.emptyCard}>
        <View style={styles.iconCircle}><Text style={styles.icon}>•••</Text></View>
        <Text style={styles.emptyTitle}>لا توجد رسائل جديدة</Text>
        <Text style={styles.emptyBody}>
          ستظهر رسائل معلمك هنا عند تفعيل خدمة المحادثات وربط حسابك بحلقة.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(student)/classrooms')}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          <Text style={styles.buttonText}>عرض حلقاتي</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.surface, padding: 18, gap: 18 },
  header: { backgroundColor: C.deep, borderRadius: 24, padding: 20, gap: 8 },
  eyebrow: { color: '#B7DCCB', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  title: { color: C.white, fontSize: 23, fontWeight: '900', textAlign: 'right' },
  subtitle: { color: '#E2F3EC', fontSize: 13, lineHeight: 22, textAlign: 'right' },
  emptyCard: { flex: 1, minHeight: 250, alignItems: 'center', justifyContent: 'center', backgroundColor: C.white, borderColor: C.border, borderWidth: 1, borderRadius: 24, padding: 24, gap: 12 },
  iconCircle: { width: 72, height: 72, borderRadius: 38, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center' },
  icon: { color: C.emerald, fontSize: 25, fontWeight: '900' },
  emptyTitle: { color: C.text, fontSize: 17, fontWeight: '900', textAlign: 'center' },
  emptyBody: { color: C.secondary, fontSize: 12, lineHeight: 21, textAlign: 'center' },
  button: { backgroundColor: C.deep, paddingHorizontal: 20, paddingVertical: 11, borderRadius: 18, marginTop: 4 },
  buttonText: { color: C.white, fontSize: 12, fontWeight: '800' },
  pressed: { opacity: 0.75 },
});

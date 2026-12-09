import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { StudentTabParamList } from '../../navigation/types';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppIcon } from '../../components/app-icon';
import { BrandLogo } from '../../components/brand-logo';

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
  const navigation = useNavigation<BottomTabNavigationProp<StudentTabParamList>>();

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <BrandLogo surface="dark" orientation="horizontal" width={142} height={44} />
        <Text style={styles.title}>التواصل مع معلمك</Text>
        <Text style={styles.subtitle}>تابع رسائل معلمك وتواصل معه من مساحة واحدة.</Text>
      </View>
      <View style={styles.emptyCard}>
        <View style={styles.iconCircle}><AppIcon name="message" color={C.emerald} size={32} /></View>
        <Text style={styles.emptyTitle}>لا توجد رسائل جديدة</Text>
        <Text style={styles.emptyBody}>
          ستظهر رسائل معلمك هنا عند تفعيل خدمة المحادثات وربط حسابك بحلقة.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('Classrooms')}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          <AppIcon name="book" color={C.white} size={16} />
          <Text style={styles.buttonText}>عرض حلقاتي</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.surface, padding: 18, gap: 18 },
  header: { backgroundColor: C.deep, borderRadius: 24, padding: 20, gap: 8 },
  title: { color: C.white, fontSize: 23, fontWeight: '900', textAlign: 'right' },
  subtitle: { color: '#E2F3EC', fontSize: 13, lineHeight: 22, textAlign: 'right' },
  emptyCard: { flex: 1, minHeight: 250, alignItems: 'center', justifyContent: 'center', backgroundColor: C.white, borderColor: C.border, borderWidth: 1, borderRadius: 24, padding: 24, gap: 12 },
  iconCircle: { width: 72, height: 72, borderRadius: 38, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: C.text, fontSize: 17, fontWeight: '900', textAlign: 'center' },
  emptyBody: { color: C.secondary, fontSize: 12, lineHeight: 21, textAlign: 'center' },
  button: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.deep, paddingHorizontal: 20, paddingVertical: 11, borderRadius: 18, marginTop: 4 },
  buttonText: { color: C.white, fontSize: 12, fontWeight: '800' },
  pressed: { opacity: 0.75 },
});

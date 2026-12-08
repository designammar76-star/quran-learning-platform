import { Link } from 'expo-router';
import { BrandLogo } from '../components/brand-logo';
import { StyleSheet, Text, View } from 'react-native';

export default function EntryScreen() {
  return (
    <View style={styles.container}>
      <BrandLogo surface="light" orientation="vertical" width={174} height={174} />
      <Text style={styles.eyebrow}>منصة تعليم القرآن الكريم</Text>
      <Text style={styles.title}>رحلتك مع القرآن تبدأ هنا</Text>
      <Text style={styles.description}>
        هذه شاشة تأسيسية لاختيار المسار أثناء التطوير. ستُستبدل لاحقاً بتسجيل الدخول والتحقق من الدور.
      </Text>
      <Link href="/(student)" style={styles.primary}>معاينة واجهة الطالب</Link>
      <Link href="/(teacher)" style={styles.secondary}>معاينة واجهة المعلم</Link>
      <Text style={styles.note}>نسخة تطوير أولية — لا توجد حسابات حقيقية بعد.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: '#FFFFFF' },
  eyebrow: { color: '#168B68', fontSize: 15, textAlign: 'center', fontWeight: '700' },
  title: { color: '#25352F', fontSize: 28, lineHeight: 40, textAlign: 'center', fontWeight: '800' },
  description: { color: '#77847D', fontSize: 15, lineHeight: 25, textAlign: 'center' },
  primary: { overflow: 'hidden', backgroundColor: '#168B68', color: '#FFFFFF', padding: 16, borderRadius: 16, textAlign: 'center', fontWeight: '700' },
  secondary: { overflow: 'hidden', backgroundColor: '#FFFFFF', color: '#168B68', padding: 16, borderRadius: 16, textAlign: 'center', fontWeight: '700', borderWidth: 1, borderColor: '#DCE8E0' },
  note: { color: '#77847D', fontSize: 12, textAlign: 'center', marginTop: 12 }
});

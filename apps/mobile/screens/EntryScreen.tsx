import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { AppIcon } from '../components/app-icon';
import { BrandLogo } from '../components/brand-logo';
import { PreviewBuildStamp } from '../components/preview-build-stamp';

const C = {
  deep: '#064C40',
  emerald: '#087C68',
  bright: '#20A88A',
  mint: '#EAF5F1',
  pale: '#F7FBF9',
  text: '#173A32',
  muted: '#64756F',
  gold: '#D5A943',
  white: '#FFFFFF',
  border: '#E2ECE7',
};

function RoleCard({
  kind,
  title,
  description,
  action,
  icon,
  onPress,
}: {
  kind: 'student' | 'teacher';
  title: string;
  description: string;
  action: string;
  icon: 'book' | 'graduationCap';
  onPress: () => void;
}) {
  const isStudent = kind === 'student';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={action}
      onPress={onPress}
      style={({ pressed }) => [
        styles.roleCard,
        isStudent ? styles.studentCard : styles.teacherCard,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.roleIcon, isStudent ? styles.studentIcon : styles.teacherIcon]}>
        <AppIcon name={icon} color={isStudent ? C.emerald : '#A77B24'} size={30} strokeWidth={1.9} />
      </View>
      <View style={styles.roleCopy}>
        <Text style={styles.roleEyebrow}>{isStudent ? 'STUDENT SPACE' : 'TEACHER SPACE'}</Text>
        <Text style={styles.roleTitle}>{title}</Text>
        <Text style={styles.roleDescription}>{description}</Text>
        <View style={[styles.roleAction, isStudent ? styles.studentAction : styles.teacherAction]}>
          <Text style={styles.roleActionText}>{action}</Text>
          <AppIcon name="arrowLeft" color={C.white} size={16} />
        </View>
      </View>
      <View pointerEvents="none" style={[styles.cardAccent, isStudent ? styles.studentAccent : styles.teacherAccent]} />
    </Pressable>
  );
}

export default function EntryScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={C.deep} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View pointerEvents="none" style={styles.heroGlow} />
          <View pointerEvents="none" style={styles.heroArc} />
          <View style={styles.heroTop}>
            <BrandLogo surface="dark" orientation="horizontal" width={166} height={52} />
            <View style={styles.previewTag}>
              <AppIcon name="sparkles" color="#F6D778" size={13} />
              <PreviewBuildStamp />
            </View>
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.heroOverline}>HIFZROOM · QURAN LEARNING</Text>
            <Text style={styles.heroTitle}>مساحتك لتعلّم القرآن</Text>
            <Text style={styles.heroSubtitle}>
              رحلة تجمع الحفظ والإتقان والتواصل في تجربة واحدة.
            </Text>
            <View style={styles.heroOrnament}>
              <View style={styles.ornamentLine} />
              <AppIcon name="sparkles" color="#E4CB83" size={16} />
              <View style={styles.ornamentLine} />
            </View>
          </View>
          <View pointerEvents="none" style={styles.heroBottomShape} />
        </View>

        <View style={styles.selection}>
          <View style={styles.selectionHeading}>
            <Text style={styles.selectionTitle}>إلى أين تريد الدخول؟</Text>
            <Text style={styles.selectionSubtitle}>اختر الواجهة التي تريد معاينتها</Text>
          </View>

          <RoleCard
            kind="student"
            icon="book"
            title="مساحة الطالب"
            description="تابع رحلة الحفظ، أنجز مهامك، واكتشف تقدمك يومًا بعد يوم."
            action="دخول واجهة الطالب"
            onPress={() => navigation.replace('Student')}
          />
          <RoleCard
            kind="teacher"
            icon="graduationCap"
            title="مساحة المعلم"
            description="أدر حلقاتك، تابع طلابك، ونظّم التسميع والتقييم."
            action="دخول واجهة المعلم"
            onPress={() => navigation.replace('Teacher')}
          />

          <View style={styles.previewNotice}>
            <AppIcon name="info" color={C.emerald} size={18} />
            <Text style={styles.previewNoticeText}>
              هذه معاينة للتصميم. الأرقام المعروضة داخل الواجهات تجريبية في وضع التطوير فقط، وسيُربط الحساب ببياناته الفعلية عند اكتمال تسجيل الدخول والخدمات الخلفية.
            </Text>
          </View>
          <Text style={styles.footer}>Hifzroom · مساحتك لتعلّم القرآن</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.pale },
  content: { flexGrow: 1, paddingBottom: 24 },
  hero: {
    minHeight: 330,
    paddingTop: 26,
    paddingHorizontal: 22,
    paddingBottom: 54,
    backgroundColor: C.deep,
    borderBottomLeftRadius: 38,
    borderBottomRightRadius: 38,
    overflow: 'hidden',
  },
  heroGlow: {
    position: 'absolute',
    top: -155,
    left: -88,
    width: 360,
    height: 330,
    borderRadius: 190,
    backgroundColor: C.bright,
    opacity: 0.76,
  },
  heroArc: {
    position: 'absolute',
    top: -205,
    right: -120,
    width: 410,
    height: 350,
    borderRadius: 220,
    borderWidth: 1,
    borderColor: '#B9E4D4',
    opacity: 0.35,
    transform: [{ rotate: '-22deg' }],
  },
  heroTop: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' },
  previewTag: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 5,
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#FFFFFF40',
    backgroundColor: '#FFFFFF18',
  },
  previewTagText: { color: '#F7EED9', fontSize: 10, fontWeight: '800' },
  heroCopy: { alignItems: 'center', marginTop: 42, zIndex: 2 },
  heroOverline: { color: '#BCE4D4', fontSize: 9, fontWeight: '800', letterSpacing: 1.8 },
  heroTitle: { color: C.white, fontSize: 28, fontWeight: '900', marginTop: 12, textAlign: 'center' },
  heroSubtitle: { color: '#E0F2EA', fontSize: 13, lineHeight: 22, marginTop: 8, textAlign: 'center', maxWidth: 300 },
  heroOrnament: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18 },
  ornamentLine: { width: 48, height: 1, backgroundColor: '#D5A94390' },
  heroBottomShape: {
    position: 'absolute',
    left: -35,
    right: -35,
    bottom: -72,
    height: 110,
    borderTopLeftRadius: 100,
    borderTopRightRadius: 100,
    backgroundColor: C.pale,
    transform: [{ rotate: '-2deg' }],
  },
  selection: { marginTop: -24, paddingHorizontal: 18, zIndex: 2 },
  selectionHeading: { alignItems: 'flex-end', marginBottom: 15, paddingHorizontal: 4 },
  selectionTitle: { color: C.text, fontSize: 21, fontWeight: '900' },
  selectionSubtitle: { color: C.muted, fontSize: 12, marginTop: 5 },
  roleCard: {
    minHeight: 170,
    borderRadius: 25,
    borderWidth: 1,
    padding: 17,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 14,
    marginBottom: 12,
    overflow: 'hidden',
    elevation: 3,
    shadowColor: '#173F34',
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  studentCard: { backgroundColor: C.white, borderColor: '#D6EBE1' },
  teacherCard: { backgroundColor: '#FFFCF5', borderColor: '#EEE2C5' },
  roleIcon: { width: 62, height: 62, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  studentIcon: { backgroundColor: '#E5F5ED' },
  teacherIcon: { backgroundColor: '#F8EFCF' },
  roleCopy: { flex: 1, alignItems: 'flex-end', gap: 5 },
  roleEyebrow: { fontSize: 8, letterSpacing: 1.2, fontWeight: '900', color: '#8A9B92' },
  roleTitle: { color: C.text, fontSize: 18, fontWeight: '900' },
  roleDescription: { color: C.muted, fontSize: 11, lineHeight: 18, textAlign: 'right' },
  roleAction: { flexDirection: 'row-reverse', alignItems: 'center', gap: 7, borderRadius: 18, paddingHorizontal: 13, paddingVertical: 8, marginTop: 4 },
  studentAction: { backgroundColor: C.emerald },
  teacherAction: { backgroundColor: '#A77B24' },
  roleActionText: { color: C.white, fontSize: 11, fontWeight: '800' },
  cardAccent: { position: 'absolute', top: -26, left: -33, width: 95, height: 95, borderRadius: 50, opacity: 0.45 },
  studentAccent: { backgroundColor: '#D8F1E5' },
  teacherAccent: { backgroundColor: '#F1E3B8' },
  previewNotice: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 9, backgroundColor: '#EAF5F1', borderRadius: 16, padding: 12, marginTop: 6 },
  previewNoticeText: { flex: 1, color: '#536E63', fontSize: 10, lineHeight: 18, textAlign: 'right' },
  footer: { color: '#9AA9A1', fontSize: 10, textAlign: 'center', marginTop: 20 },
  pressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
});

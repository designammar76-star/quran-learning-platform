import React from 'react';
import { Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { BrandLogo } from '../components/brand-logo';
import { AppIcon } from '../components/app-icon';

const C = {
  deep: '#064C40',
  emerald: '#087C68',
  text: '#173A32',
  muted: '#64756F',
  pale: '#F7FBF9',
  white: '#FFFFFF',
  border: '#E2ECE7',
  mint: '#EAF5F1',
  cream: '#FFF8E9',
};

export default function DesignPreviewHubScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <View style={styles.hero}>
        <BrandLogo surface="dark" orientation="horizontal" width={170} height={56} />
        <Text style={styles.eyebrow}>INTERNAL DESIGN PREVIEW</Text>
        <Text style={styles.title}>معاينة واجهات Hifzroom</Text>
        <Text style={styles.subtitle}>
          اختر المساحة التي تريد استعراضها. هذه الصفحات تعرض بيانات توضيحية محلية ولا تنشئ حسابات أو تحفظ تغييرات.
        </Text>
      </View>

      <View style={styles.content}>
        <View style={styles.notice}>
          <AppIcon name="info" color={C.emerald} size={19} />
          <Text style={styles.noticeText}>
            وضع المعاينة الداخلي منفصل عن التسجيل الحقيقي. يمكنك العودة إلى شاشة الحساب لإنشاء حساب أو تسجيل الدخول عند إعداد الخدمات.
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('Student')}
          style={({ pressed }) => [styles.choice, pressed && styles.pressed]}>
          <View style={styles.choiceIcon}>
            <AppIcon name="book" color={C.emerald} size={25} />
          </View>
          <View style={styles.choiceCopy}>
            <Text style={styles.choiceTitle}>واجهة الطالب</Text>
            <Text style={styles.choiceBody}>الرئيسية، القرآن، رحلة الحفظ، الحلقات، التواصل والملف الشخصي.</Text>
          </View>
          <AppIcon name="arrowLeft" color={C.emerald} size={18} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('Teacher')}
          style={({ pressed }) => [styles.choice, pressed && styles.pressed]}>
          <View style={styles.teacherIcon}>
            <AppIcon name="graduationCap" color="#A77B24" size={25} />
          </View>
          <View style={styles.choiceCopy}>
            <Text style={styles.choiceTitle}>واجهة المعلم</Text>
            <Text style={styles.choiceBody}>الرئيسية، الطلاب، الحلقات، التسميع، المهام والملف المهني.</Text>
          </View>
          <AppIcon name="arrowLeft" color={C.emerald} size={18} />
        </Pressable>

        <Pressable onPress={() => navigation.goBack()} style={styles.back}>
          <Text style={styles.backText}>العودة إلى الحسابات</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.pale },
  hero: { backgroundColor: C.deep, paddingTop: 26, paddingHorizontal: 22, paddingBottom: 34, gap: 10, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  eyebrow: { color: '#BCE4D4', fontSize: 9, fontWeight: '900', letterSpacing: 1.4 },
  title: { color: C.white, fontSize: 24, fontWeight: '900', textAlign: 'right' },
  subtitle: { color: '#E0F2EA', fontSize: 12, lineHeight: 21, textAlign: 'right' },
  content: { padding: 18, gap: 14 },
  notice: { flexDirection: 'row-reverse', gap: 9, alignItems: 'flex-start', borderRadius: 15, backgroundColor: C.mint, padding: 13 },
  noticeText: { flex: 1, color: '#536E63', fontSize: 10, lineHeight: 18, textAlign: 'right' },
  choice: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12, backgroundColor: C.white, borderRadius: 19, borderWidth: 1, borderColor: C.border, padding: 15 },
  choiceIcon: { width: 48, height: 48, borderRadius: 15, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center' },
  teacherIcon: { width: 48, height: 48, borderRadius: 15, backgroundColor: C.cream, alignItems: 'center', justifyContent: 'center' },
  choiceCopy: { flex: 1, alignItems: 'flex-end', gap: 5 },
  choiceTitle: { color: C.text, fontSize: 14, fontWeight: '900' },
  choiceBody: { color: C.muted, fontSize: 10, lineHeight: 17, textAlign: 'right' },
  back: { alignItems: 'center', padding: 12 },
  backText: { color: C.emerald, fontSize: 12, fontWeight: '900' },
  pressed: { opacity: 0.75 },
});

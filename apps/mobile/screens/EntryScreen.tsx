import React from 'react';
import { Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { AppIcon } from '../components/app-icon';
import { BrandLogo } from '../components/brand-logo';
import { useAuth } from '../src/auth/auth-provider';
import { MOBILE_RUNTIME_CONFIG } from '../src/config/runtime-config';

const C = {
  deep: '#064C40',
  emerald: '#087C68',
  bright: '#20A88A',
  mint: '#EAF5F1',
  pale: '#F7FBF9',
  text: '#173A32',
  muted: '#64756F',
  white: '#FFFFFF',
  border: '#E2ECE7',
};

export default function EntryScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { canRegister, canSignIn } = useAuth();

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <View style={styles.hero}>
        <View pointerEvents="none" style={styles.heroGlow} />
        <View pointerEvents="none" style={styles.heroArc} />
        <View style={styles.brandRow}>
          <BrandLogo surface="dark" orientation="horizontal" width={174} height={56} />
          <View style={styles.brandPill}>
            <AppIcon name="sparkles" color="#F6D778" size={14} />
            <Text style={styles.brandPillText}>HIFZROOM</Text>
          </View>
        </View>
        <View style={styles.heroCopy}>
          <Text style={styles.heroOverline}>QURAN LEARNING PLATFORM</Text>
          <Text style={styles.heroTitle}>مساحتك لتعلّم القرآن</Text>
          <Text style={styles.heroSubtitle}>
            رحلة تجمع الحفظ والإتقان والتواصل في تجربة واحدة، مع متابعة تناسب الطالب والمعلم.
          </Text>
          <View style={styles.heroOrnament}>
            <View style={styles.ornamentLine} />
            <AppIcon name="sparkles" color="#E4CB83" size={16} />
            <View style={styles.ornamentLine} />
          </View>
        </View>
        <View pointerEvents="none" style={styles.heroBottomShape} />
      </View>

      <View style={styles.body}>
        <View style={styles.heading}>
          <Text style={styles.title}>ابدأ رحلتك معنا</Text>
          <Text style={styles.subtitle}>أنشئ حساباً أو سجّل الدخول للمتابعة.</Text>
        </View>
        <Pressable accessibilityRole="button" disabled={!canRegister}
          onPress={() => navigation.navigate('SignUp')}
          style={({pressed}) => [styles.primaryButton, !canRegister && styles.disabled, pressed && styles.pressed]}>
          <Text style={styles.primaryButtonText}>إنشاء حساب جديد</Text>
          <AppIcon name="arrowLeft" color={C.white} size={18} />
        </Pressable>
        <Pressable accessibilityRole="button" disabled={!canSignIn}
          onPress={() => navigation.navigate('SignIn')}
          style={({pressed}) => [styles.secondaryButton, !canSignIn && styles.disabled, pressed && styles.pressed]}>
          <Text style={styles.secondaryButtonText}>تسجيل الدخول</Text>
        </Pressable>
        {MOBILE_RUNTIME_CONFIG.designPreviewEnabled ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('DesignPreview')}
            style={({pressed}) => [styles.previewButton, pressed && styles.pressed]}>
            <AppIcon name="eye" color={C.emerald} size={16} />
            <Text style={styles.previewButtonText}>معاينة الواجهات · بيانات تجريبية فقط</Text>
          </Pressable>
        ) : null}
        {!canRegister ? (
          <View style={styles.configNotice}>
            <AppIcon name="info" color={C.emerald} size={18} />
            <Text style={styles.configNoticeText}>
              التسجيل والدخول الحقيقيان يحتاجان إعداد خدمة الهوية وواجهة المنصة الخلفية. لن يتم فتح حساب تجريبي أو تجاوز المصادقة.
            </Text>
          </View>
        ) : (
          <Text style={styles.trustNote}>تُحفظ الجلسة في التخزين الآمن على الجهاز، وتُراجع صلاحية الحساب من الخادم قبل فتح الواجهة.</Text>
        )}
        <Text style={styles.footer}>Hifzroom · مساحتك لتعلّم القرآن</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.pale },
  hero: { minHeight: 340, paddingTop: 28, paddingHorizontal: 22, paddingBottom: 58,
    backgroundColor: C.deep, borderBottomLeftRadius: 38, borderBottomRightRadius: 38, overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -155, left: -88, width: 360, height: 330, borderRadius: 190, backgroundColor: C.bright, opacity: 0.76 },
  heroArc: { position: 'absolute', top: -205, right: -120, width: 410, height: 350, borderRadius: 220, borderWidth: 1, borderColor: '#B9E4D4', opacity: 0.35, transform: [{rotate: '-22deg'}] },
  brandRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' },
  brandPill: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: '#FFFFFF40', backgroundColor: '#FFFFFF18' },
  brandPillText: { color: '#F7EED9', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  heroCopy: { alignItems: 'center', marginTop: 48, zIndex: 2 },
  heroOverline: { color: '#BCE4D4', fontSize: 9, fontWeight: '800', letterSpacing: 1.8 },
  heroTitle: { color: C.white, fontSize: 28, fontWeight: '900', marginTop: 12, textAlign: 'center' },
  heroSubtitle: { color: '#E0F2EA', fontSize: 13, lineHeight: 22, marginTop: 8, textAlign: 'center', maxWidth: 300 },
  heroOrnament: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 20 },
  ornamentLine: { width: 48, height: 1, backgroundColor: '#D5A94390' },
  heroBottomShape: { position: 'absolute', left: -35, right: -35, bottom: -72, height: 110, borderTopLeftRadius: 100, borderTopRightRadius: 100, backgroundColor: C.pale, transform: [{rotate: '-2deg'}] },
  body: { marginTop: -25, paddingHorizontal: 20, zIndex: 2 },
  heading: { alignItems: 'flex-end', marginBottom: 18 },
  title: { color: C.text, fontSize: 22, fontWeight: '900' },
  subtitle: { color: C.muted, fontSize: 12, marginTop: 6 },
  primaryButton: { minHeight: 56, borderRadius: 17, backgroundColor: C.emerald, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 12, elevation: 3 },
  primaryButtonText: { color: C.white, fontSize: 14, fontWeight: '900' },
  secondaryButton: { minHeight: 54, borderRadius: 17, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center', marginTop: 11 },
  secondaryButtonText: { color: C.emerald, fontSize: 14, fontWeight: '900' },
  previewButton: { minHeight: 46, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10, borderRadius: 15, borderWidth: 1, borderStyle: 'dashed', borderColor: '#A8C9BB', backgroundColor: '#EEF6F2' },
  previewButtonText: { color: C.emerald, fontSize: 11, fontWeight: '800' },
  disabled: { opacity: 0.48 },
  pressed: { opacity: 0.8, transform: [{scale: 0.99}] },
  configNotice: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 9, backgroundColor: C.mint, borderRadius: 15, padding: 12, marginTop: 16 },
  configNoticeText: { flex: 1, color: '#536E63', fontSize: 10, lineHeight: 18, textAlign: 'right' },
  trustNote: { color: C.muted, fontSize: 10, lineHeight: 18, textAlign: 'center', marginTop: 16 },
  footer: { color: '#9AA9A1', fontSize: 10, textAlign: 'center', marginTop: 24 },
});

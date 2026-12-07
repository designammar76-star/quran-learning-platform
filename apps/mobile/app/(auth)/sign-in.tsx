import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link } from 'expo-router';
import { useAuth } from '../../src/auth/auth-provider';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignInScreen() {
  const { status, signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit() {
    setError('');

    const normalizedEmail = email.trim();
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setError('أدخل بريداً إلكترونياً صحيحاً.');
      return;
    }
    if (!password) {
      setError('أدخل كلمة المرور.');
      return;
    }
    if (status === 'unconfigured') {
      setError('خدمة الدخول لم تُجهّز بعد في إعدادات التطبيق.');
      return;
    }

    setBusy(true);
    const result = await signIn(normalizedEmail, password);
    setBusy(false);

    if (!result.ok) {
      setError('تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور ثم حاول مجدداً.');
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandMark}>
          <Text style={styles.brandLetter}>ق</Text>
        </View>

        <Text style={styles.eyebrow}>منصة تعليم القرآن الكريم</Text>
        <Text style={styles.title}>مرحباً بعودتك</Text>
        <Text style={styles.description}>
          سجّل الدخول لمتابعة رحلتك التعليمية بأمان.
        </Text>

        {status === 'unconfigured' ? (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              إعدادات Supabase غير متوفرة في هذه النسخة. أضف عنوان المشروع ومفتاح
              Publishable في بيئة التطبيق لتفعيل تسجيل الدخول.
            </Text>
          </View>
        ) : null}

        <View style={styles.form}>
          <Text style={styles.label}>البريد الإلكتروني</Text>
          <TextInput
            accessibilityLabel="البريد الإلكتروني"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder="name@example.com"
            placeholderTextColor="#9AA69F"
            style={styles.input}
            textAlign="left"
            textContentType="emailAddress"
            value={email}
          />

          <Text style={styles.label}>كلمة المرور</Text>
          <View style={styles.passwordRow}>
            <TextInput
              accessibilityLabel="كلمة المرور"
              autoCapitalize="none"
              autoComplete="current-password"
              onChangeText={setPassword}
              placeholder="أدخل كلمة المرور"
              placeholderTextColor="#9AA69F"
              secureTextEntry={!passwordVisible}
              style={[styles.input, styles.passwordInput]}
              textAlign="right"
              textContentType="password"
              value={password}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={passwordVisible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              onPress={() => setPasswordVisible((visible) => !visible)}
              style={styles.visibilityButton}
            >
              <Text style={styles.visibilityText}>
                {passwordVisible ? 'إخفاء' : 'إظهار'}
              </Text>
            </Pressable>
          </View>

          {error ? (
            <View accessibilityRole="alert" style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            disabled={busy || status === 'unconfigured'}
            onPress={handleSubmit}
            style={({ pressed }) => [
              styles.primaryButton,
              (busy || status === 'unconfigured') && styles.disabledButton,
              pressed && !busy && styles.pressedButton,
            ]}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryButtonText}>تسجيل الدخول</Text>
            )}
          </Pressable>

          <Link href="/(auth)/forgot-password" style={styles.link}>
            نسيت كلمة المرور؟
          </Link>
          {__DEV__ ? (
            <Link href="/preview/student" style={styles.previewLink}>
              معاينة تجربة الطالب · بيانات وهمية
            </Link>
          ) : null}
        </View>

        <Text style={styles.footer}>
          إنشاء حساب الطالب يتطلب مسار موافقة ولي الأمر، وحساب المعلم يمر بمراجعة
          واعتماد. لن نفتح التسجيل الذاتي قبل تجهيز هذه الضوابط.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#FFF8E9' },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
    gap: 12,
  },
  brandMark: {
    alignSelf: 'center',
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E5F3EC',
    marginBottom: 6,
  },
  brandLetter: { color: '#168B68', fontSize: 42, fontWeight: '800' },
  eyebrow: {
    color: '#168B68',
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
  },
  title: {
    color: '#25352F',
    fontSize: 28,
    lineHeight: 38,
    fontWeight: '800',
    textAlign: 'center',
  },
  description: {
    color: '#77847D',
    fontSize: 15,
    lineHeight: 24,
    textAlign: 'center',
    marginBottom: 12,
  },
  notice: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#FFF2D3',
    borderWidth: 1,
    borderColor: '#F0DDA8',
  },
  noticeText: {
    color: '#755B20',
    fontSize: 13,
    lineHeight: 21,
    textAlign: 'right',
  },
  form: {
    padding: 18,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderColor: '#E8EDE8',
    borderWidth: 1,
    gap: 10,
  },
  label: {
    color: '#25352F',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'right',
    marginTop: 4,
  },
  input: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#DCE6DF',
    backgroundColor: '#FCFDFB',
    paddingHorizontal: 14,
    color: '#25352F',
    fontSize: 15,
  },
  passwordRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  passwordInput: { flex: 1 },
  visibilityButton: { paddingHorizontal: 4, paddingVertical: 12 },
  visibilityText: { color: '#168B68', fontWeight: '700', fontSize: 12 },
  errorBox: {
    backgroundColor: '#FFF0EE',
    borderColor: '#F3C8C2',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  errorText: { color: '#A33F35', textAlign: 'right', lineHeight: 21, fontSize: 13 },
  primaryButton: {
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: '#168B68',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  disabledButton: { opacity: 0.5 },
  pressedButton: { opacity: 0.85 },
  link: {
    color: '#168B68',
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    paddingVertical: 8,
  },
  previewLink: {
    color: '#755B20',
    backgroundColor: '#FFF2D3',
    borderRadius: 12,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '800',
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  footer: {
    color: '#77847D',
    fontSize: 12,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
  },
});

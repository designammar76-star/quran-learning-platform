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

export default function ForgotPasswordScreen() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit() {
    setError('');
    const normalizedEmail = email.trim();

    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setError('أدخل بريداً إلكترونياً صحيحاً.');
      return;
    }

    setBusy(true);
    const result = await requestPasswordReset(normalizedEmail);
    setBusy(false);

    if (result.ok) {
      setSent(true);
    } else {
      setError('تعذر إرسال طلب الاستعادة الآن. تحقق من الإعدادات والاتصال ثم حاول مجدداً.');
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
        <Text style={styles.eyebrow}>استعادة الوصول</Text>
        <Text style={styles.title}>نسيت كلمة المرور؟</Text>
        <Text style={styles.description}>
          أدخل البريد المرتبط بحسابك، وسنرسل رابطاً آمناً لإعادة تعيين كلمة المرور.
        </Text>

        {sent ? (
          <View style={styles.successBox}>
            <Text style={styles.successTitle}>تم استلام الطلب</Text>
            <Text style={styles.successText}>
              إذا كان البريد مرتبطاً بحساب، فستصلك رسالة تتضمن رابط الاستعادة.
              تحقق أيضاً من مجلد الرسائل غير المرغوبة.
            </Text>
          </View>
        ) : (
          <View style={styles.card}>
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

            {error ? (
              <View accessibilityRole="alert" style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={handleSubmit}
              style={({ pressed }) => [
                styles.primaryButton,
                busy && styles.disabledButton,
                pressed && !busy && styles.pressedButton,
              ]}
            >
              {busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>إرسال رابط الاستعادة</Text>
              )}
            </Pressable>
          </View>
        )}

        <Link href="/(auth)/sign-in" style={styles.link}>
          العودة إلى تسجيل الدخول
        </Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#FFF8E9' },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    gap: 16,
  },
  eyebrow: { textAlign: 'center', color: '#168B68', fontWeight: '800' },
  title: {
    textAlign: 'center',
    color: '#25352F',
    fontSize: 26,
    lineHeight: 36,
    fontWeight: '800',
  },
  description: {
    textAlign: 'center',
    color: '#77847D',
    fontSize: 14,
    lineHeight: 23,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E8EDE8',
    padding: 18,
    gap: 12,
  },
  label: { textAlign: 'right', color: '#25352F', fontWeight: '700' },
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
  primaryButton: {
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: '#168B68',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  disabledButton: { opacity: 0.5 },
  pressedButton: { opacity: 0.85 },
  errorBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FFF0EE',
    borderWidth: 1,
    borderColor: '#F3C8C2',
  },
  errorText: { color: '#A33F35', textAlign: 'right', fontSize: 13, lineHeight: 21 },
  successBox: {
    padding: 18,
    borderRadius: 18,
    backgroundColor: '#E5F3EC',
    borderWidth: 1,
    borderColor: '#C8E4D5',
    gap: 8,
  },
  successTitle: { color: '#126B4F', textAlign: 'right', fontWeight: '800', fontSize: 17 },
  successText: { color: '#355C4A', textAlign: 'right', lineHeight: 24, fontSize: 14 },
  link: { color: '#168B68', textAlign: 'center', fontWeight: '700', padding: 12 },
});

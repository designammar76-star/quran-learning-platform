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
import { Link, useRouter } from 'expo-router';
import { useAuth } from '../../src/auth/auth-provider';

export default function UpdatePasswordScreen() {
  const { status, session, updatePassword } = useAuth();
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit() {
    setError('');

    if (status !== 'authenticated' || !session) {
      setError('رابط الاستعادة غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً.');
      return;
    }
    if (password.length < 8) {
      setError('استخدم كلمة مرور لا تقل عن 8 أحرف.');
      return;
    }
    if (password !== confirmation) {
      setError('كلمتا المرور غير متطابقتين.');
      return;
    }

    setBusy(true);
    const result = await updatePassword(password);
    setBusy(false);

    if (result.ok) {
      router.replace('/account/pending');
    } else {
      setError('تعذر تحديث كلمة المرور. قد يكون رابط الاستعادة منتهي الصلاحية.');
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
        <Text style={styles.eyebrow}>حماية الحساب</Text>
        <Text style={styles.title}>أنشئ كلمة مرور جديدة</Text>
        <Text style={styles.description}>
          اختر كلمة مرور قوية لا تستخدمها في حساب آخر.
        </Text>

        <View style={styles.card}>
          <Text style={styles.label}>كلمة المرور الجديدة</Text>
          <TextInput
            accessibilityLabel="كلمة المرور الجديدة"
            autoCapitalize="none"
            autoComplete="new-password"
            onChangeText={setPassword}
            placeholder="8 أحرف على الأقل"
            placeholderTextColor="#9AA69F"
            secureTextEntry
            style={styles.input}
            textContentType="newPassword"
            value={password}
          />

          <Text style={styles.label}>تأكيد كلمة المرور</Text>
          <TextInput
            accessibilityLabel="تأكيد كلمة المرور"
            autoCapitalize="none"
            autoComplete="new-password"
            onChangeText={setConfirmation}
            placeholder="أعد كتابة كلمة المرور"
            placeholderTextColor="#9AA69F"
            secureTextEntry
            style={styles.input}
            textContentType="newPassword"
            value={confirmation}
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
              <Text style={styles.primaryButtonText}>حفظ كلمة المرور</Text>
            )}
          </Pressable>
        </View>

        {status === 'unauthenticated' ? (
          <Link href="/(auth)/forgot-password" style={styles.link}>
            طلب رابط استعادة جديد
          </Link>
        ) : null}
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
    fontSize: 25,
    lineHeight: 36,
    fontWeight: '800',
  },
  description: { color: '#77847D', textAlign: 'center', lineHeight: 23 },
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
  errorBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FFF0EE',
    borderWidth: 1,
    borderColor: '#F3C8C2',
  },
  errorText: { color: '#A33F35', textAlign: 'right', fontSize: 13, lineHeight: 21 },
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
  link: { color: '#168B68', textAlign: 'center', fontWeight: '700', padding: 12 },
});

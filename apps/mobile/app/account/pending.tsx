import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAuth } from '../../src/auth/auth-provider';

export default function PendingAccountScreen() {
  const { session, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSignOut() {
    setError('');
    setBusy(true);
    const result = await signOut();
    setBusy(false);

    if (!result.ok) {
      setError('تعذر إنهاء الجلسة. تحقق من الاتصال ثم حاول مجدداً.');
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.mark}>
        <Text style={styles.markText}>✓</Text>
      </View>
      <Text style={styles.eyebrow}>تم التحقق من تسجيل الدخول</Text>
      <Text style={styles.title}>خطوة أخيرة قبل بدء رحلتك</Text>
      <Text style={styles.description}>
        تم تسجيل هويتك لدى خدمة المصادقة، لكن لم يُربط حسابك بعد بملف تعليمي
        معتمد داخل منصة القرآن. لن نفتح مسارات الطالب أو المعلم قبل التحقق من
        الدور وحالة الحساب من خادم المنصة.
      </Text>

      {session?.user.email ? (
        <View style={styles.identityCard}>
          <Text style={styles.identityLabel}>الحساب الحالي</Text>
          <Text style={styles.identityValue}>{session.user.email}</Text>
        </View>
      ) : null}

      <View style={styles.notice}>
        <Text style={styles.noticeText}>
          حماية الطلاب تتطلب موافقة ولي الأمر، وحساب المعلم يتطلب مراجعة واعتماداً.
          هذه الإجراءات ستُربط بخادم المنصة قبل تفعيل الحسابات.
        </Text>
      </View>

      {error ? (
        <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={handleSignOut}
        style={({ pressed }) => [
          styles.button,
          busy && styles.disabledButton,
          pressed && !busy && styles.pressedButton,
        ]}
      >
        {busy ? (
          <ActivityIndicator color="#168B68" />
        ) : (
          <Text style={styles.buttonText}>تسجيل الخروج</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF8E9',
    justifyContent: 'center',
    padding: 24,
    gap: 16,
  },
  mark: {
    alignSelf: 'center',
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: '#E5F3EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markText: { color: '#168B68', fontSize: 34, fontWeight: '800' },
  eyebrow: { color: '#168B68', textAlign: 'center', fontWeight: '800' },
  title: {
    color: '#25352F',
    textAlign: 'center',
    fontSize: 25,
    fontWeight: '800',
    lineHeight: 36,
  },
  description: {
    color: '#77847D',
    textAlign: 'right',
    lineHeight: 25,
    fontSize: 14,
  },
  identityCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8EDE8',
    borderRadius: 16,
    padding: 16,
    gap: 6,
  },
  identityLabel: { color: '#77847D', fontSize: 12, textAlign: 'right' },
  identityValue: { color: '#25352F', fontSize: 14, textAlign: 'left' },
  notice: {
    backgroundColor: '#FFF2D3',
    borderColor: '#F0DDA8',
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  noticeText: { color: '#755B20', textAlign: 'right', fontSize: 13, lineHeight: 22 },
  errorText: { color: '#A33F35', textAlign: 'center', lineHeight: 21 },
  button: {
    minHeight: 54,
    borderWidth: 1,
    borderColor: '#BFDCCB',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: '#168B68', fontWeight: '800', fontSize: 15 },
  disabledButton: { opacity: 0.5 },
  pressedButton: { opacity: 0.85 },
});

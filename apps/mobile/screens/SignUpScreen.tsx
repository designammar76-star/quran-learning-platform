import React, { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { AuthButton, AuthField, AuthNotice } from '../components/auth-form-controls';
import { AuthScreenFrame, authColors } from '../components/auth-screen-frame';
import { authErrorMessage, useAuth } from '../src/auth/auth-provider';

export default function SignUpScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { signUp, canRegister } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [confirmationSent, setConfirmationSent] = useState(false);

  const submit = async () => {
    setError('');
    setConfirmationSent(false);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('أدخل بريداً إلكترونياً صحيحاً.');
      return;
    }
    if (password.length < 8) {
      setError('يجب ألا تقل كلمة المرور عن 8 أحرف.');
      return;
    }
    if (password !== confirmPassword) {
      setError('كلمتا المرور غير متطابقتين.');
      return;
    }

    setLoading(true);
    try {
      const hasSession = await signUp(email, password);
      if (!hasSession) setConfirmationSent(true);
    } catch (reason) {
      setError(authErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreenFrame navigation={navigation} title="أنشئ حسابك" subtitle="ابدأ بإنشاء هوية آمنة، ثم أكمل بيانات حساب الطالب أو المعلم.">
      {!canRegister ? (
        <AuthNotice error>التسجيل غير متاح في هذه النسخة قبل إعداد خدمة الهوية وواجهة المنصة الخلفية.</AuthNotice>
      ) : null}
      <AuthField label="البريد الإلكتروني" value={email} onChangeText={setEmail}
        placeholder="name@example.com" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
      <AuthField label="كلمة المرور" value={password} onChangeText={setPassword}
        placeholder="8 أحرف على الأقل" secureTextEntry autoComplete="new-password" textContentType="newPassword" />
      <AuthField label="تأكيد كلمة المرور" value={confirmPassword} onChangeText={setConfirmPassword}
        placeholder="أعد كتابة كلمة المرور" secureTextEntry autoComplete="new-password" textContentType="newPassword" />
      <AuthNotice>سنرسل رابط تأكيد إلى بريدك الإلكتروني قبل إنشاء ملفك داخل المنصة. لا تشارك كلمة المرور مع أي شخص.</AuthNotice>
      {error ? <AuthNotice error>{error}</AuthNotice> : null}
      {confirmationSent ? (
        <AuthNotice>تم إنشاء هوية الدخول. افتح رسالة التأكيد في بريدك الإلكتروني، ثم عد إلى التطبيق لإكمال بيانات الحساب.</AuthNotice>
      ) : null}
      <AuthButton title="إنشاء الحساب" onPress={() => void submit()} loading={loading} disabled={!canRegister} />
      <Pressable onPress={() => navigation.navigate('SignIn')} style={styles.link}>
        <Text style={styles.linkText}>لديك حساب؟ <Text style={styles.linkStrong}>تسجيل الدخول</Text></Text>
      </Pressable>
    </AuthScreenFrame>
  );
}

const styles = StyleSheet.create({
  link: { alignItems: 'center', paddingVertical: 5 },
  linkText: { color: authColors.muted, fontSize: 12 },
  linkStrong: { color: authColors.emerald, fontWeight: '900' },
});

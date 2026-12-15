import React, { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { AuthButton, AuthField, AuthNotice } from '../components/auth-form-controls';
import { AuthScreenFrame, authColors } from '../components/auth-screen-frame';
import { authErrorMessage, useAuth } from '../src/auth/auth-provider';

export default function SignInScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { signIn, canSignIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    if (!email.trim() || !password) {
      setError('أدخل البريد الإلكتروني وكلمة المرور.');
      return;
    }
    setLoading(true);
    try {
      await signIn(email, password);
    } catch (reason) {
      setError(authErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreenFrame navigation={navigation} title="مرحباً بعودتك" subtitle="سجّل الدخول للمتابعة إلى حسابك في Hifzroom.">
      {!canSignIn ? <AuthNotice error>خدمة تسجيل الدخول غير مهيأة بعد في هذا الإصدار.</AuthNotice> : null}
      <AuthField label="البريد الإلكتروني" value={email} onChangeText={setEmail}
        placeholder="name@example.com" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
      <AuthField label="كلمة المرور" value={password} onChangeText={setPassword}
        placeholder="أدخل كلمة المرور" secureTextEntry autoComplete="password" textContentType="password" />
      {error ? <AuthNotice error>{error}</AuthNotice> : null}
      <AuthButton title="تسجيل الدخول" onPress={() => void submit()} loading={loading} disabled={!canSignIn} />
      <Pressable onPress={() => navigation.navigate('SignUp')} style={styles.link}>
        <Text style={styles.linkText}>ليس لديك حساب؟ <Text style={styles.linkStrong}>إنشاء حساب جديد</Text></Text>
      </Pressable>
    </AuthScreenFrame>
  );
}

const styles = StyleSheet.create({
  link: { alignItems: 'center', paddingVertical: 5 },
  linkText: { color: authColors.muted, fontSize: 12 },
  linkStrong: { color: authColors.emerald, fontWeight: '900' },
});

import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { getSupabaseClient, isSupabaseConfigured } from '../../src/auth/supabase';
import { createCodeExchangeOnce } from '../../src/auth/one-time-code-exchange';

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

// React Strict Mode may replay an effect during development. Share the exchange
// promise by PKCE code so the same one-time code is never submitted twice.
const exchangeAuthCodeOnce = createCodeExchangeOnce(async (code: string) => {
  const { error } = await getSupabaseClient().auth.exchangeCodeForSession(code);
  return { error };
});

export default function AuthCallbackScreen() {
  const params = useLocalSearchParams<{
    code?: string | string[];
    flow?: string | string[];
    error?: string | string[];
    error_description?: string | string[];
  }>();
  const router = useRouter();
  const [message, setMessage] = useState('جارٍ تأكيد رابط الدخول...');
  const [failed, setFailed] = useState(false);

  const code = firstValue(params.code);
  const flow = firstValue(params.flow);
  const providerError =
    firstValue(params.error) || firstValue(params.error_description);

  useEffect(() => {
    let active = true;

    async function completeAuthCallback() {
      if (!isSupabaseConfigured()) {
        if (active) {
          setFailed(true);
          setMessage('تعذر إكمال الرابط لأن خدمة المصادقة غير مهيأة في التطبيق.');
        }
        return;
      }

      if (providerError || !code) {
        if (active) {
          setFailed(true);
          setMessage('الرابط غير صالح أو انتهت صلاحيته. اطلب رسالة جديدة.');
        }
        return;
      }

      try {
        const { error } = await exchangeAuthCodeOnce(code);
        if (!active) return;

        if (error) {
          setFailed(true);
          setMessage('تعذر تأكيد الرابط. قد يكون مستخدماً سابقاً أو منتهي الصلاحية.');
          return;
        }

        router.replace(
          flow === 'recovery'
            ? '/(auth)/update-password'
            : '/account/pending',
        );
      } catch {
        if (active) {
          setFailed(true);
          setMessage('تعذر الاتصال بخدمة المصادقة. حاول فتح الرابط مرة أخرى.');
        }
      }
    }

    void completeAuthCallback();

    return () => {
      active = false;
    };
  }, [code, flow, providerError, router]);

  return (
    <View style={styles.container}>
      {!failed ? <ActivityIndicator color="#168B68" size="large" /> : null}
      <Text style={styles.title}>{failed ? 'تعذر تأكيد الرابط' : 'تأكيد آمن'}</Text>
      <Text style={styles.message}>{message}</Text>
      {failed ? (
        <Link href="/(auth)/sign-in" style={styles.link}>
          العودة إلى تسجيل الدخول
        </Link>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF8E9',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 16,
  },
  title: { color: '#25352F', fontWeight: '800', fontSize: 21, textAlign: 'center' },
  message: { color: '#77847D', fontSize: 14, lineHeight: 24, textAlign: 'center' },
  link: { color: '#168B68', fontWeight: '800', padding: 12 },
});

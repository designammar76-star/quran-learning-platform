import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { useAuth } from '../../src/auth/auth-provider';

function accountStateMessage(state: ReturnType<typeof useAuth>['platformAccount']): string {
  if (state.state === 'loading') return 'جارٍ التحقق من ربط حسابك بقاعدة بيانات المنصة...';
  if (state.state === 'not_configured') return 'عنوان API غير مضبوط بعد. يمكن معاينة الواجهة، لكن ربط الحساب غير متاح.';
  if (state.state === 'not_linked') return 'تم التحقق من هويتك، لكن لا يوجد ملف تعليمي مرتبط بها حتى الآن.';
  if (state.state === 'unauthenticated') return 'انتهت صلاحية جلسة الدخول. سجّل الخروج ثم ادخل مجدداً.';
  if (state.state === 'unavailable') return 'تعذر الوصول إلى API أو قاعدة البيانات. تحقق من إعداد الخادم ثم أعد المحاولة.';
  switch (state.account.accountReadiness) {
    case 'pending_account': return 'حسابك مسجل وينتظر اعتماد إدارة المنصة.';
    case 'suspended': return 'الحساب موقوف مؤقتاً. يرجى التواصل مع إدارة المنصة.';
    case 'closed': return 'هذا الحساب مغلق.';
    case 'profile_incomplete': return 'ملفك التعليمي غير مكتمل بعد.';
    case 'guardian_consent_required': return 'يلزم استكمال موافقة ولي الأمر قبل تفعيل حساب الطالب.';
    case 'teacher_verification_pending': return 'حساب المعلم ينتظر التحقق والاعتماد.';
    case 'ready_for_role_authorization': return 'اكتمل ربط الهوية ومتطلبات الحساب الأولية. ما زالت صلاحيات الوحدات التعليمية قيد التنفيذ.';
    default: return 'نوع الحساب غير مدعوم في تطبيق الهاتف حالياً.';
  }
}

export default function PendingAccountScreen() {
  const { session, signOut, platformAccount, refreshPlatformAccount } = useAuth();
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  async function handleSignOut() {
    setError(''); setBusy(true);
    const result = await signOut();
    setBusy(false);
    if (!result.ok) setError('تعذر إنهاء الجلسة. تحقق من الاتصال ثم حاول مجدداً.');
  }

  async function handleRefresh() {
    setRefreshing(true);
    await refreshPlatformAccount();
    setRefreshing(false);
  }

  return (
    <View style={styles.container}>
      <View style={styles.mark}><Text style={styles.markText}>✓</Text></View>
      <Text style={styles.eyebrow}>تم التحقق من تسجيل الدخول</Text>
      <Text style={styles.title}>حالة حسابك في المنصة</Text>
      <Text style={styles.description}>{accountStateMessage(platformAccount)}</Text>
      {platformAccount.state === 'linked' ? (
        <View style={styles.identityCard}>
          <Text style={styles.identityLabel}>الاسم المعتمد</Text>
          <Text style={styles.identityValue}>{platformAccount.account.displayName}</Text>
          <Text style={styles.identityLabel}>الدور</Text>
          <Text style={styles.identityValue}>{platformAccount.account.role}</Text>
        </View>
      ) : null}
      {session?.user.email ? (
        <View style={styles.identityCard}>
          <Text style={styles.identityLabel}>بريد المصادقة</Text>
          <Text style={styles.identityValue}>{session.user.email}</Text>
        </View>
      ) : null}
      <View style={styles.notice}>
        <Text style={styles.noticeText}>لا تُفتح واجهات الطالب أو المعلم حتى يقرر الخادم حالة الحساب وصلاحياته. حساب الطالب يحتاج موافقة ولي الأمر، وحساب المعلم يحتاج الاعتماد.</Text>
      </View>
      {__DEV__ ? (
        <Link href="/preview/student" style={styles.previewLink}>
          معاينة تجربة الطالب · بيانات وهمية
        </Link>
      ) : null}
      {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
      <Pressable accessibilityRole="button" disabled={refreshing || platformAccount.state === 'loading'} onPress={handleRefresh} style={[styles.button, styles.refreshButton]}>
        {refreshing || platformAccount.state === 'loading' ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.refreshText}>إعادة التحقق من الحساب</Text>}
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={handleSignOut} style={styles.button}>
        {busy ? <ActivityIndicator color="#168B68" /> : <Text style={styles.buttonText}>تسجيل الخروج</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF8E9', justifyContent: 'center', padding: 24, gap: 16 },
  mark: { alignSelf: 'center', width: 64, height: 64, borderRadius: 22, backgroundColor: '#E5F3EC', alignItems: 'center', justifyContent: 'center' },
  markText: { color: '#168B68', fontSize: 34, fontWeight: '800' },
  eyebrow: { color: '#168B68', textAlign: 'center', fontWeight: '800' },
  title: { color: '#25352F', textAlign: 'center', fontSize: 25, fontWeight: '800', lineHeight: 36 },
  description: { color: '#77847D', textAlign: 'right', lineHeight: 25, fontSize: 14 },
  identityCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8EDE8', borderRadius: 16, padding: 16, gap: 6 },
  identityLabel: { color: '#77847D', fontSize: 12, textAlign: 'right' },
  identityValue: { color: '#25352F', fontSize: 14, textAlign: 'left' },
  notice: { backgroundColor: '#FFF2D3', borderColor: '#F0DDA8', borderWidth: 1, borderRadius: 16, padding: 14 },
  noticeText: { color: '#755B20', textAlign: 'right', fontSize: 13, lineHeight: 22 },
  errorText: { color: '#A33F35', textAlign: 'center', lineHeight: 21 },
  button: { minHeight: 54, borderWidth: 1, borderColor: '#BFDCCB', backgroundColor: '#FFFFFF', borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  refreshButton: { backgroundColor: '#168B68', borderColor: '#168B68' },
  refreshText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  buttonText: { color: '#168B68', fontWeight: '800', fontSize: 15 },
  previewLink: {
    color: '#755B20',
    backgroundColor: '#FFF2D3',
    borderRadius: 12,
    textAlign: 'center',
    overflow: 'hidden',
    paddingVertical: 12,
    paddingHorizontal: 10,
    fontSize: 12,
    fontWeight: '800',
  },
});

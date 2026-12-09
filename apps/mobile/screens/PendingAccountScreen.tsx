import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AuthButton, AuthNotice } from '../components/auth-form-controls';
import { AuthScreenFrame, authColors } from '../components/auth-screen-frame';
import { useAuth } from '../src/auth/auth-provider';

function readinessMessage(readiness: string, status: string): { title: string; detail: string } {
  if (status === 'suspended') return {
    title: 'الحساب موقوف مؤقتاً',
    detail: 'لا يمكن استخدام ميزات المنصة حالياً. تواصل مع إدارة Hifzroom لمعرفة الإجراء المطلوب.',
  };
  if (status === 'closed') return {
    title: 'الحساب مغلق',
    detail: 'هذا الحساب غير متاح للاستخدام. تواصل مع الدعم عند الحاجة إلى مراجعة الحالة.',
  };
  if (readiness === 'guardian_consent_required') return {
    title: 'نحتاج موافقة ولي الأمر',
    detail: 'تم إنشاء ملف الطالب، لكن تظل ميزات الطالب مغلقة حتى التحقق من موافقة ولي الأمر وتسجيلها في المنصة.',
  };
  if (readiness === 'teacher_verification_pending') return {
    title: 'حساب المعلم قيد المراجعة',
    detail: 'وصل طلب إنشاء حساب المعلم. ستُفتح أدوات المعلم بعد مراجعة الإدارة واعتماد الملف.',
  };
  if (readiness === 'profile_incomplete') return {
    title: 'بيانات الحساب غير مكتملة',
    detail: 'يحتاج الحساب إلى استكمال الملف المطلوب قبل إتاحة ميزات المنصة.',
  };
  return {
    title: 'حسابك قيد التفعيل',
    detail: 'سُجل الحساب بنجاح، لكنه لا يزال في حالة انتظار. لن نسمح بالدخول إلى مساحات الطالب أو المعلم قبل اكتمال الاعتماد.',
  };
}

export default function PendingAccountScreen() {
  const { account, refreshAccount, signOut } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const info = readinessMessage(account?.accountReadiness ?? 'pending_account', account?.accountStatus ?? 'pending');

  const refresh = async () => {
    setRefreshing(true);
    try {
      await refreshAccount();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <AuthScreenFrame showBack={false} title={info.title} subtitle={info.detail}>
      <View style={styles.statusMark}>
        <Text style={styles.statusMarkText}>✓</Text>
      </View>
      <Text style={styles.roleLabel}>
        {account?.role === 'student' ? 'حساب طالب' : account?.role === 'teacher' ? 'حساب معلم' : 'حالة الحساب'}
      </Text>
      {account?.displayName ? <Text style={styles.displayName}>{account.displayName}</Text> : null}
      <AuthNotice>
        {account?.accountStatus === 'active'
          ? 'الحساب نشط، لكن شروط الصلاحيات لم تكتمل بعد.'
          : 'تم تسجيل ملف الحساب بنجاح، وهو بانتظار استكمال متطلبات التفعيل.'}
      </AuthNotice>
      <AuthButton title="تحديث حالة الحساب" onPress={() => void refresh()} loading={refreshing} />
      <AuthButton title="تسجيل الخروج" onPress={() => void signOut()} secondary />
    </AuthScreenFrame>
  );
}

const styles = StyleSheet.create({
  statusMark: { width: 68, height: 68, borderRadius: 34, alignSelf: 'center', backgroundColor: '#E8F4EE', alignItems: 'center', justifyContent: 'center' },
  statusMarkText: { fontSize: 32, color: authColors.emerald, fontWeight: '900' },
  roleLabel: { color: authColors.muted, textAlign: 'center', fontSize: 12, marginTop: 4 },
  displayName: { color: authColors.text, textAlign: 'center', fontSize: 20, fontWeight: '900' },
});

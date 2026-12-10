import React, { useState } from 'react';
import { AuthButton, AuthNotice } from '../components/auth-form-controls';
import { AuthScreenFrame } from '../components/auth-screen-frame';
import { useAuth } from '../src/auth/auth-provider';

export default function AccountUnavailableScreen() {
  const { refreshAccount, signOut } = useAuth();
  const [checking, setChecking] = useState(false);

  const retry = async () => {
    setChecking(true);
    try {
      await refreshAccount();
    } finally {
      setChecking(false);
    }
  };

  return (
    <AuthScreenFrame showBack={false} title="تعذّر الوصول إلى الحساب" subtitle="لم نتمكن من تأكيد حالة حسابك من خدمة المنصة.">
      <AuthNotice error>
        لن نفتح واجهات الطالب أو المعلم عند تعذّر التحقق من الحساب. تحقق من اتصال الإنترنت وإعدادات خدمة المنصة، ثم أعد المحاولة.
      </AuthNotice>
      <AuthButton title="إعادة المحاولة" onPress={() => void retry()} loading={checking} />
      <AuthButton title="تسجيل الخروج" onPress={() => void signOut()} secondary />
    </AuthScreenFrame>
  );
}

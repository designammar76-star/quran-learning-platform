import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthButton, AuthField, AuthNotice } from '../components/auth-form-controls';
import { AuthScreenFrame, authColors } from '../components/auth-screen-frame';
import { authErrorMessage, useAuth } from '../src/auth/auth-provider';

type RoleChoice = 'student' | 'teacher';
type AgeBand = '6-9' | '10-13' | '14-18';

export default function AccountSetupScreen() {
  const { createAccount, signOut } = useAuth();
  const [role, setRole] = useState<RoleChoice>('student');
  const [displayName, setDisplayName] = useState('');
  const [ageBand, setAgeBand] = useState<AgeBand>('10-13');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    if (displayName.trim().length < 2) {
      setError('اكتب الاسم الذي سيظهر داخل المنصة.');
      return;
    }
    setLoading(true);
    try {
      await createAccount({
        role,
        displayName: displayName.trim(),
        ...(role === 'student' ? { ageBand } : {}),
      });
    } catch (reason) {
      setError(authErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreenFrame showBack={false} title="أكمل إعداد حسابك" subtitle="اختر نوع الحساب وأدخل الاسم الظاهر. لن نفتح ميزات المنصة قبل استكمال متطلبات الحماية.">
      <AuthField label="الاسم الظاهر" value={displayName} onChangeText={setDisplayName}
        placeholder="الاسم الذي سيظهر للمعلم أو الطلاب" autoCapitalize="words" autoComplete="name" textContentType="name" />

      <Text style={styles.sectionLabel}>نوع الحساب</Text>
      <View style={styles.choiceRow}>
        <Pressable accessibilityRole="radio" accessibilityState={{ selected: role === 'student' }}
          onPress={() => setRole('student')} style={[styles.choice, role === 'student' && styles.choiceSelected]}>
          <Text style={[styles.choiceTitle, role === 'student' && styles.choiceTitleSelected]}>طالب</Text>
          <Text style={[styles.choiceDescription, role === 'student' && styles.choiceDescriptionSelected]}>حساب للتعلّم والحفظ</Text>
        </Pressable>
        <Pressable accessibilityRole="radio" accessibilityState={{ selected: role === 'teacher' }}
          onPress={() => setRole('teacher')} style={[styles.choice, role === 'teacher' && styles.choiceSelected]}>
          <Text style={[styles.choiceTitle, role === 'teacher' && styles.choiceTitleSelected]}>معلّم</Text>
          <Text style={[styles.choiceDescription, role === 'teacher' && styles.choiceDescriptionSelected]}>حساب لإدارة الحلقات</Text>
        </Pressable>
      </View>

      {role === 'student' ? (
        <>
          <Text style={styles.sectionLabel}>الفئة العمرية</Text>
          <View style={styles.ageRow}>
            {(['6-9', '10-13', '14-18'] as const).map((value) => (
              <Pressable key={value} accessibilityRole="radio"
                accessibilityState={{ selected: ageBand === value }} onPress={() => setAgeBand(value)}
                style={[styles.ageOption, ageBand === value && styles.ageSelected]}>
                <Text style={[styles.ageText, ageBand === value && styles.ageTextSelected]}>{value}</Text>
              </Pressable>
            ))}
          </View>
          <AuthNotice>حسابات الطلاب القاصرين لا تُفعّل قبل التحقق من موافقة ولي الأمر. لا تطلب المنصة من الطالب بيانات هوية ولي الأمر داخل هذه الخطوة.</AuthNotice>
        </>
      ) : (
        <AuthNotice>سيُنشأ حساب المعلم بحالة انتظار المراجعة. لن يتمكن من الوصول إلى أدوات المعلم قبل اعتماد الإدارة.</AuthNotice>
      )}

      {error ? <AuthNotice error>{error}</AuthNotice> : null}
      <AuthButton title="حفظ بيانات الحساب" onPress={() => void submit()} loading={loading} />
      <AuthButton title="تسجيل الخروج" onPress={() => void signOut()} secondary />
    </AuthScreenFrame>
  );
}

const styles = StyleSheet.create({
  sectionLabel: { color: authColors.text, fontSize: 12, fontWeight: '900', textAlign: 'right', marginTop: 2 },
  choiceRow: { flexDirection: 'row', gap: 10 },
  choice: { flex: 1, minHeight: 76, borderRadius: 16, borderWidth: 1, borderColor: authColors.border, backgroundColor: '#FBFDFC', padding: 12, justifyContent: 'center', alignItems: 'flex-end' },
  choiceSelected: { borderColor: authColors.emerald, backgroundColor: '#EAF5F1' },
  choiceTitle: { color: authColors.text, fontSize: 15, fontWeight: '900' },
  choiceTitleSelected: { color: authColors.emerald },
  choiceDescription: { color: authColors.muted, fontSize: 10, marginTop: 5, textAlign: 'right' },
  choiceDescriptionSelected: { color: '#426F60' },
  ageRow: { flexDirection: 'row', gap: 8 },
  ageOption: { flex: 1, borderRadius: 13, paddingVertical: 13, alignItems: 'center', backgroundColor: '#F6FAF8', borderWidth: 1, borderColor: authColors.border },
  ageSelected: { borderColor: authColors.emerald, backgroundColor: '#EAF5F1' },
  ageText: { color: authColors.text, fontSize: 13, fontWeight: '800' },
  ageTextSelected: { color: authColors.emerald },
});

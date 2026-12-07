import { useEffect, type PropsWithChildren } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { useAuth } from './auth-provider';

function AuthLoadingScreen() {
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color="#168B68" />
      <Text style={styles.loadingText}>يتم التحقق من الجلسة وصلاحيات الحساب...</Text>
    </View>
  );
}

export function AuthGate({ children }: PropsWithChildren) {
  const { status, platformAccount } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  const routePath = segments.join('/');
  const inAuthGroup = routePath === '(auth)' || routePath.startsWith('(auth)/');
  const isCallback = routePath === 'auth/callback';
  const isPasswordUpdate = routePath === '(auth)/update-password';
  const inAccountArea = routePath === 'account' || routePath.startsWith('account/');
  const inStudentGroup = routePath === '(student)' || routePath.startsWith('(student)/');
  const inTeacherGroup = routePath === '(teacher)' || routePath.startsWith('(teacher)/');

  const accountReady = platformAccount.state === 'linked' &&
    platformAccount.account.accountReadiness === 'ready_for_role_authorization';
  const expectedRole = accountReady ? platformAccount.account.role : null;
  const isCorrectRoleRoute =
    (expectedRole === 'student' && inStudentGroup) ||
    (expectedRole === 'teacher' && inTeacherGroup);

  useEffect(() => {
    if (status === 'loading' || isCallback || isPasswordUpdate) return;

    if (status === 'unconfigured' || status === 'unauthenticated') {
      if (!inAuthGroup) router.replace('/(auth)/sign-in');
      return;
    }

    if (status !== 'authenticated' || platformAccount.state === 'loading') return;

    if (expectedRole === 'student') {
      if (!inStudentGroup) router.replace('/(student)');
      return;
    }
    if (expectedRole === 'teacher') {
      if (!inTeacherGroup) router.replace('/(teacher)');
      return;
    }

    if (!inAccountArea) router.replace('/account/pending');
  }, [
    status,
    platformAccount.state,
    expectedRole,
    routePath,
    inAuthGroup,
    isCallback,
    isPasswordUpdate,
    inAccountArea,
    inStudentGroup,
    inTeacherGroup,
    router,
  ]);

  const canRender =
    isCallback ||
    isPasswordUpdate ||
    ((status === 'unconfigured' || status === 'unauthenticated') && inAuthGroup) ||
    (status === 'authenticated' && accountReady && isCorrectRoleRoute) ||
    (status === 'authenticated' && !accountReady && inAccountArea);

  if (status === 'loading' || (status === 'authenticated' && platformAccount.state === 'loading') || !canRender) {
    return <AuthLoadingScreen />;
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 24,
    backgroundColor: '#FFF8E9',
  },
  loadingText: {
    color: '#77847D',
    fontSize: 14,
    textAlign: 'center',
  },
});

import { useEffect, type PropsWithChildren } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { useAuth } from './auth-provider';
import { isDevelopmentPreviewRoute } from './development-preview';

function AuthLoadingScreen() {
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color="#168B68" />
      <Text style={styles.loadingText}>يتم تجهيز جلسة الدخول الآمنة...</Text>
    </View>
  );
}

export function AuthGate({ children }: PropsWithChildren) {
  const { status } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  // Treat the route as a path rather than indexing the generated tuple:
  // Expo Router narrows useSegments() to a one-element tuple in some builds.
  const routePath = segments.join('/');
  const isPreviewRoute = isDevelopmentPreviewRoute(__DEV__, routePath);
  const inAuthGroup =
    routePath === '(auth)' || routePath.startsWith('(auth)/');
  const isCallback = routePath === 'auth/callback';
  const isPasswordUpdate = routePath === '(auth)/update-password';
  const inAccountArea =
    routePath === 'account' || routePath.startsWith('account/');

  useEffect(() => {
    if (isPreviewRoute || status === 'loading' || isCallback || isPasswordUpdate) return;

    if (status === 'unconfigured' || status === 'unauthenticated') {
      if (!inAuthGroup) router.replace('/(auth)/sign-in');
      return;
    }

    if (status === 'authenticated' && !inAccountArea) {
      router.replace('/account/pending');
    }
  }, [
    status,
    routePath,
    inAuthGroup,
    isCallback,
    isPasswordUpdate,
    inAccountArea,
    isPreviewRoute,
    router,
  ]);

  const canRender =
    isPreviewRoute ||
    isCallback ||
    isPasswordUpdate ||
    (status === 'unconfigured' && inAuthGroup) ||
    (status === 'unauthenticated' && inAuthGroup) ||
    (status === 'authenticated' && inAccountArea);

  if ((status === 'loading' && !isPreviewRoute) || !canRender) {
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

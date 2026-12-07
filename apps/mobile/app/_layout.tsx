import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nManager } from 'react-native';
import { AuthGate } from '../src/auth/auth-gate';
import { AuthProvider } from '../src/auth/auth-provider';
import { AppThemeProvider } from '../src/theme/app-theme';
import { mobileDesignTokens as tokens } from '../src/theme/design-tokens';

// RTL is configured at app startup. Native direction changes may require a reload.
I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <AuthProvider>
      <AuthGate>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: tokens.color.canvas },
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="auth/callback" />
          <Stack.Screen name="account" />
          <Stack.Screen name="(student)" />
          <Stack.Screen name="(teacher)" />
          <Stack.Screen name="room" />
        </Stack>
      </AuthGate>
      </AuthProvider>
    </AppThemeProvider>
  );
}

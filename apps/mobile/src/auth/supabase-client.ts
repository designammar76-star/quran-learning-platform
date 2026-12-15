import 'react-native-url-polyfill/auto';

import { AppState } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import { MOBILE_RUNTIME_CONFIG, hasSupabaseRuntimeConfig } from '../config/runtime-config';
import { nativeAuthStorage } from './native-auth-storage';

export const supabase = hasSupabaseRuntimeConfig()
  ? createClient(
      MOBILE_RUNTIME_CONFIG.supabaseUrl,
      MOBILE_RUNTIME_CONFIG.supabasePublishableKey,
      {
        auth: {
          storage: nativeAuthStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
          flowType: 'pkce',
        },
      },
    )
  : null;

export function bindSupabaseAppLifecycle(): () => void {
  if (!supabase) return () => undefined;

  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') void supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });

  if (AppState.currentState === 'active') void supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();

  return () => {
    subscription.remove();
    supabase.auth.stopAutoRefresh();
  };
}

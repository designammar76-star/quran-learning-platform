import 'react-native-url-polyfill/auto';

import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createSecureSessionStorage } from './secure-session-storage';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const supabasePublishableKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

export const AUTH_REDIRECT_URL = 'quranlearning://auth/callback';

let client: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  if (!supabaseUrl || !supabasePublishableKey) return false;
  if (
    supabaseUrl.includes('YOUR_PROJECT') ||
    supabasePublishableKey.includes('YOUR_PUBLISHABLE_KEY')
  ) {
    return false;
  }

  try {
    const url = new URL(supabaseUrl);
    return url.protocol === 'https:' && url.hostname.length > 0;
  } catch {
    return false;
  }
}

/**
 * A single client is shared by the application. The API remains the authority
 * for platform roles; this client authenticates identity and manages sessions.
 */
export function getSupabaseClient(): SupabaseClient {
  if (!isSupabaseConfigured() || !supabaseUrl || !supabasePublishableKey) {
    throw new Error('Supabase Auth is not configured for this application.');
  }

  if (!client) {
    client = createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        ...(Platform.OS !== 'web'
          ? { storage: createSecureSessionStorage(SecureStore) }
          : {}),
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
    });
  }

  return client;
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';
import { useSegments } from 'expo-router';
import type { Session } from '@supabase/supabase-js';
import { AUTH_REDIRECT_URL, getSupabaseClient } from './supabase';
import { fetchCurrentPlatformAccount, type PlatformAccountResult } from '../api/platform-account';
import { isDevelopmentPreviewRoute } from './development-preview';

export type AuthStatus = 'loading' | 'unconfigured' | 'unauthenticated' | 'authenticated';
export interface AuthActionResult { ok: boolean }

interface AuthContextValue {
  status: AuthStatus;
  session: Session | null;
  platformAccount: PlatformAccountResult;
  refreshPlatformAccount(): Promise<void>;
  signIn(email: string, password: string): Promise<AuthActionResult>;
  requestPasswordReset(email: string): Promise<AuthActionResult>;
  updatePassword(password: string): Promise<AuthActionResult>;
  signOut(): Promise<AuthActionResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const segments = useSegments();
  const isPreviewRoute = isDevelopmentPreviewRoute(__DEV__, segments.join('/'));
  const client = useMemo(() => {
    if (isPreviewRoute) return null;
    try { return getSupabaseClient(); } catch { return null; }
  }, [isPreviewRoute]);
  const [status, setStatus] = useState<AuthStatus>(client ? 'loading' : 'unconfigured');
  const [session, setSession] = useState<Session | null>(null);
  const [platformAccount, setPlatformAccount] = useState<PlatformAccountResult>({ state: 'not_configured' });
  const accountRequestId = useRef(0);

  useEffect(() => {
    if (!client) {
      setStatus('unconfigured');
      setSession(null);
      return;
    }
    setStatus('loading');
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setStatus(nextSession ? 'authenticated' : 'unauthenticated');
    });
    const refreshForAppState = (nextState: string) => {
      if (nextState === 'active') client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    };
    refreshForAppState(AppState.currentState ?? 'inactive');
    const appStateSubscription = AppState.addEventListener('change', refreshForAppState);
    return () => {
      subscription.unsubscribe();
      appStateSubscription.remove();
      client.auth.stopAutoRefresh();
    };
  }, [client]);

  const refreshPlatformAccount = useCallback(async (): Promise<void> => {
    const token = session?.access_token;
    const requestId = ++accountRequestId.current;
    if (!token) {
      setPlatformAccount({ state: 'not_configured' });
      return;
    }
    setPlatformAccount({ state: 'loading' });
    const result = await fetchCurrentPlatformAccount(token);
    if (accountRequestId.current === requestId) setPlatformAccount(result);
  }, [session?.access_token]);

  useEffect(() => {
    void refreshPlatformAccount();
    return () => { accountRequestId.current += 1; };
  }, [refreshPlatformAccount]);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthActionResult> => {
    if (!client) return { ok: false };
    try {
      const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
      return { ok: !error };
    } catch { return { ok: false }; }
  }, [client]);

  const requestPasswordReset = useCallback(async (email: string): Promise<AuthActionResult> => {
    if (!client) return { ok: false };
    try {
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: AUTH_REDIRECT_URL + '?flow=recovery',
      });
      return { ok: !error };
    } catch { return { ok: false }; }
  }, [client]);

  const updatePassword = useCallback(async (password: string): Promise<AuthActionResult> => {
    if (!client) return { ok: false };
    try {
      const { error } = await client.auth.updateUser({ password });
      return { ok: !error };
    } catch { return { ok: false }; }
  }, [client]);

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    if (!client) return { ok: false };
    try {
      const { error } = await client.auth.signOut({ scope: 'local' });
      return { ok: !error };
    } catch { return { ok: false }; }
  }, [client]);

  const value = useMemo<AuthContextValue>(() => ({
    status, session, platformAccount, refreshPlatformAccount,
    signIn, requestPasswordReset, updatePassword, signOut,
  }), [status, session, platformAccount, refreshPlatformAccount, signIn, requestPasswordReset, updatePassword, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}

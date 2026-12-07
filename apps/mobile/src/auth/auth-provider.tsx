import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { AUTH_REDIRECT_URL, getSupabaseClient } from './supabase';

export type AuthStatus =
  | 'loading'
  | 'unconfigured'
  | 'unauthenticated'
  | 'authenticated';

export interface AuthActionResult {
  ok: boolean;
}

interface AuthContextValue {
  status: AuthStatus;
  session: Session | null;
  signIn(email: string, password: string): Promise<AuthActionResult>;
  requestPasswordReset(email: string): Promise<AuthActionResult>;
  updatePassword(password: string): Promise<AuthActionResult>;
  signOut(): Promise<AuthActionResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const client = useMemo(() => {
    try {
      return getSupabaseClient();
    } catch {
      return null;
    }
  }, []);

  const [status, setStatus] = useState<AuthStatus>(
    client ? 'loading' : 'unconfigured',
  );
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (!client) {
      setStatus('unconfigured');
      setSession(null);
      return;
    }

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setStatus(nextSession ? 'authenticated' : 'unauthenticated');
    });

    const refreshForAppState = (nextState: string) => {
      if (nextState === 'active') {
        client.auth.startAutoRefresh();
      } else {
        client.auth.stopAutoRefresh();
      }
    };

    // React Native can report a nullable currentState during startup.
    refreshForAppState(AppState.currentState ?? 'inactive');
    const appStateSubscription = AppState.addEventListener(
      'change',
      refreshForAppState,
    );

    return () => {
      subscription.unsubscribe();
      appStateSubscription.remove();
      client.auth.stopAutoRefresh();
    };
  }, [client]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!client) return { ok: false };

      try {
        const { error } = await client.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        return { ok: !error };
      } catch {
        return { ok: false };
      }
    },
    [client],
  );

  const requestPasswordReset = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      if (!client) return { ok: false };

      try {
        const redirectTo = AUTH_REDIRECT_URL + '?flow=recovery';
        const { error } = await client.auth.resetPasswordForEmail(
          email.trim(),
          { redirectTo },
        );
        return { ok: !error };
      } catch {
        return { ok: false };
      }
    },
    [client],
  );

  const updatePassword = useCallback(
    async (password: string): Promise<AuthActionResult> => {
      if (!client) return { ok: false };

      try {
        const { error } = await client.auth.updateUser({ password });
        return { ok: !error };
      } catch {
        return { ok: false };
      }
    },
    [client],
  );

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    if (!client) return { ok: false };

    try {
      const { error } = await client.auth.signOut({ scope: 'local' });
      return { ok: !error };
    } catch {
      return { ok: false };
    }
  }, [client]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      signIn,
      requestPasswordReset,
      updatePassword,
      signOut,
    }),
    [status, session, signIn, requestPasswordReset, updatePassword, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return context;
}

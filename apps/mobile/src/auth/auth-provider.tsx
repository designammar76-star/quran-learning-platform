import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Linking } from 'react-native';
import type { EmailOtpType, Session } from '@supabase/supabase-js';
import {
  createPlatformAccount,
  fetchCurrentPlatformAccount,
  PlatformApiError,
} from '../api/platform-account';
import type {
  CreatePlatformAccountInput,
  CurrentPlatformAccount,
} from '../api/platform-account';
import { hasPlatformApiRuntimeConfig, hasSupabaseRuntimeConfig, MOBILE_RUNTIME_CONFIG } from '../config/runtime-config';
import { bindSupabaseAppLifecycle, supabase } from './supabase-client';
import { createAuthCallbackDeduplicator } from './auth-callback-deduplicator';
import { createAuthProviderLifecycleGuard } from './auth-provider-lifecycle';

export type AccountFlowState =
  | 'checking'
  | 'signed_out'
  | 'not_linked'
  | 'linked'
  | 'unconfigured'
  | 'unavailable';

type AuthContextValue = {
  session: Session | null;
  account: CurrentPlatformAccount | null;
  accountFlowState: AccountFlowState;
  isLoading: boolean;
  canRegister: boolean;
  canSignIn: boolean;
  signUp: (email: string, password: string) => Promise<boolean>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  createAccount: (input: CreatePlatformAccountInput) => Promise<void>;
  refreshAccount: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const authCallbackDeduplicator = createAuthCallbackDeduplicator(64);

function allowedOtpType(value: string | null): value is EmailOtpType {
  return value === 'signup' ||
    value === 'invite' ||
    value === 'magiclink' ||
    value === 'recovery' ||
    value === 'email_change' ||
    value === 'email';
}

export function AuthProvider({ children }: React.PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [account, setAccount] = useState<CurrentPlatformAccount | null>(null);
  const [accountFlowState, setAccountFlowState] = useState<AccountFlowState>(
    supabase ? 'checking' : 'unconfigured',
  );
  const [isLoading, setIsLoading] = useState(Boolean(supabase));
  const syncSequence = useRef(0);
  const accountSubjectRef = useRef<string | null>(null);

  const syncAccount = useCallback(async (nextSession: Session | null) => {
    const sequence = ++syncSequence.current;
    const nextSubject = nextSession?.user.id ?? null;
    if (accountSubjectRef.current !== nextSubject) {
      accountSubjectRef.current = nextSubject;
      setAccount(null);
    }

    if (!nextSession) {
      setAccount(null);
      setAccountFlowState(supabase ? 'signed_out' : 'unconfigured');
      return;
    }

    if (!hasPlatformApiRuntimeConfig()) {
      setAccount(null);
      setAccountFlowState('unconfigured');
      return;
    }

    setAccountFlowState('checking');
    try {
      const result = await fetchCurrentPlatformAccount(nextSession.access_token);
      if (sequence !== syncSequence.current) return;

      if (result.kind === 'not_linked') {
        setAccount(null);
        setAccountFlowState('not_linked');
      } else {
        setAccount(result.account);
        setAccountFlowState('linked');
      }
    } catch {
      if (sequence !== syncSequence.current) return;
      setAccount(null);
      setAccountFlowState('unavailable');
    }
  }, []);

  useEffect(() => {
    const supabaseClient = supabase;
    if (!supabaseClient) {
      setIsLoading(false);
      return;
    }

    const lifecycle = createAuthProviderLifecycleGuard();
    const initialAuthEventRevision = lifecycle.captureAuthEventRevision();
    const stopLifecycle = bindSupabaseAppLifecycle();
    const { data: { subscription } } = supabaseClient.auth.onAuthStateChange((_event, nextSession) => {
      if (!lifecycle.isActive()) return;
      lifecycle.markAuthEvent();
      setSession(nextSession);
      setIsLoading(false);
      void syncAccount(nextSession);
    });

    void supabaseClient.auth.getSession().then(({ data, error }) => {
      if (!lifecycle.isInitialSessionCurrent(initialAuthEventRevision)) return;
      if (error) {
        setSession(null);
        setAccountFlowState('unavailable');
      } else {
        setSession(data.session);
        void syncAccount(data.session);
      }
      setIsLoading(false);
    }).catch(() => {
      if (!lifecycle.isInitialSessionCurrent(initialAuthEventRevision)) return;
      setSession(null);
      setAccountFlowState('unavailable');
      setIsLoading(false);
    });

    const handleAuthUrl = async (url: string) => {
      if (!lifecycle.isActive()) return;
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'hifzroom:' || parsed.hostname !== 'auth' || parsed.pathname !== '/callback') {
          return;
        }

        const code = parsed.searchParams.get('code');
        if (code) {
          await authCallbackDeduplicator.run('pkce:' + code, async () => {
            const { error } = await supabaseClient.auth.exchangeCodeForSession(code);
            if (error) throw error;
          });
          return;
        }

        const tokenHash = parsed.searchParams.get('token_hash');
        const type = parsed.searchParams.get('type');
        if (tokenHash && allowedOtpType(type)) {
          await authCallbackDeduplicator.run('otp:' + type + ':' + tokenHash, async () => {
            const { error } = await supabaseClient.auth.verifyOtp({
              token_hash: tokenHash,
              type,
            });
            if (error) throw error;
          });
        }
      } catch {
        if (lifecycle.isActive()) setAccountFlowState('unavailable');
      }
    };

    void Linking.getInitialURL().then((url) => {
      if (lifecycle.isActive() && url) return handleAuthUrl(url);
    }).catch(() => {
      if (lifecycle.isActive()) setAccountFlowState('unavailable');
    });

    const linkSubscription = Linking.addEventListener('url', ({ url }) => {
      if (lifecycle.isActive()) void handleAuthUrl(url);
    });

    return () => {
      lifecycle.dispose();
      syncSequence.current += 1;
      subscription.unsubscribe();
      linkSubscription.remove();
      stopLifecycle();
    };
  }, [syncAccount]);

  const signUp = useCallback(async (email: string, password: string): Promise<boolean> => {
    if (!supabase || !hasSupabaseRuntimeConfig()) throw new Error('AUTH_NOT_CONFIGURED');
    if (!hasPlatformApiRuntimeConfig()) throw new Error('PLATFORM_API_NOT_CONFIGURED');
    if (!MOBILE_RUNTIME_CONFIG.accountOnboardingEnabled) throw new Error('ONBOARDING_DISABLED');
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: 'hifzroom://auth/callback',
      },
    });
    if (error) throw error;
    if (data.session) {
      setSession(data.session);
      await syncAccount(data.session);
      return true;
    }
    return false;
  }, [syncAccount]);

  const signIn = useCallback(async (email: string, password: string): Promise<void> => {
    if (!supabase || !hasSupabaseRuntimeConfig()) throw new Error('AUTH_NOT_CONFIGURED');
    if (!hasPlatformApiRuntimeConfig()) throw new Error('PLATFORM_API_NOT_CONFIGURED');
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) throw error;
    setSession(data.session);
    await syncAccount(data.session);
  }, [syncAccount]);

  const signOut = useCallback(async (): Promise<void> => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setSession(null);
    setAccount(null);
    setAccountFlowState('signed_out');
  }, []);

  const refreshAccount = useCallback(async (): Promise<void> => {
    if (!session) throw new Error('AUTHENTICATION_REQUIRED');
    await syncAccount(session);
  }, [session, syncAccount]);

  const provisionAccount = useCallback(async (input: CreatePlatformAccountInput): Promise<void> => {
    if (!session) throw new Error('AUTHENTICATION_REQUIRED');
    await createPlatformAccount(session.access_token, input);
    await syncAccount(session);
  }, [session, syncAccount]);

  const value = useMemo<AuthContextValue>(() => ({
    session,
    account,
    accountFlowState,
    isLoading,
    canRegister: hasSupabaseRuntimeConfig() && hasPlatformApiRuntimeConfig() && MOBILE_RUNTIME_CONFIG.accountOnboardingEnabled,
    canSignIn: hasSupabaseRuntimeConfig() && hasPlatformApiRuntimeConfig(),
    signUp,
    signIn,
    signOut,
    createAccount: provisionAccount,
    refreshAccount,
  }), [
    session,
    account,
    accountFlowState,
    isLoading,
    signUp,
    signIn,
    signOut,
    provisionAccount,
    refreshAccount,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}

export function authErrorMessage(error: unknown): string {
  const code = error instanceof PlatformApiError ? error.code?.toLowerCase() ?? '' : '';
  if (code === 'onboarding_disabled') return 'إنشاء الحسابات متوقف حتى تجهيز إجراءات الموافقة والاعتماد.';
  if (code === 'guardian_consent_required') return 'يتطلب تفعيل حساب الطالب موافقة ولي الأمر الموثقة.';
  if (code === 'teacher_verification_pending') return 'حساب المعلم ينتظر مراجعة الإدارة واعتماده.';
  if (code === 'account_role_conflict') return 'هذا البريد مرتبط مسبقاً بنوع حساب مختلف.';
  const message = error instanceof Error ? error.message.toLowerCase() : '';
  if (message.includes('invalid login credentials')) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  if (message.includes('email not confirmed')) return 'يجب تأكيد البريد الإلكتروني قبل تسجيل الدخول.';
  if (message.includes('user already registered')) return 'هذا البريد مسجّل مسبقاً. جرّب تسجيل الدخول.';
  if (message.includes('password should be at least') || message.includes('password')) {
    return 'كلمة المرور لا تحقق شروط الأمان المطلوبة.';
  }
  if (message.includes('rate limit')) return 'تجاوزت عدد المحاولات المسموح. أعد المحاولة لاحقاً.';
  if (message.includes('auth_not_configured')) return 'خدمة الحسابات غير مهيأة بعد لهذا الإصدار.';
  if (message.includes('onboarding_disabled')) return 'إنشاء الحسابات متوقف مؤقتاً حتى اكتمال إعدادات الحماية.';
  if (message.includes('platform_api_not_configured')) return 'خدمة المنصة الخلفية غير مهيأة بعد.';
  if (message.includes('guardian_consent_required')) return 'يتطلب تفعيل حساب الطالب موافقة ولي الأمر الموثقة.';
  if (message.includes('teacher_verification_pending')) return 'حساب المعلم ينتظر مراجعة الإدارة واعتماده.';
  return 'تعذّر إكمال العملية. تحقق من الاتصال والإعدادات ثم أعد المحاولة.';
}

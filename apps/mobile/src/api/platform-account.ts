export type AccountReadiness =
  | 'pending_account'
  | 'suspended'
  | 'closed'
  | 'profile_incomplete'
  | 'guardian_consent_required'
  | 'teacher_verification_pending'
  | 'ready_for_role_authorization'
  | 'unsupported_role';

export interface CurrentPlatformAccount {
  id: string;
  role: 'student' | 'teacher' | 'admin';
  accountStatus: 'pending' | 'active' | 'suspended' | 'closed';
  displayName: string;
  accountReadiness: AccountReadiness;
  profile: { ageBand?: '6-9' | '10-13' | '14-18'; themeKey?: string };
}

export type PlatformAccountResult =
  | { state: 'not_configured' }
  | { state: 'loading' }
  | { state: 'not_linked' }
  | { state: 'unauthenticated' }
  | { state: 'unavailable' }
  | { state: 'linked'; account: CurrentPlatformAccount };

const READINESS_VALUES = new Set<AccountReadiness>([
  'pending_account', 'suspended', 'closed', 'profile_incomplete',
  'guardian_consent_required', 'teacher_verification_pending',
  'ready_for_role_authorization', 'unsupported_role',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseAccount(value: unknown): CurrentPlatformAccount | null {
  if (!isRecord(value) || !isRecord(value.profile)) return null;
  if (
    typeof value.id !== 'string' ||
    !/^[0-9a-f-]{36}$/i.test(value.id) ||
    !['student', 'teacher', 'admin'].includes(String(value.role)) ||
    !['pending', 'active', 'suspended', 'closed'].includes(String(value.accountStatus)) ||
    typeof value.displayName !== 'string' ||
    typeof value.accountReadiness !== 'string' ||
    !READINESS_VALUES.has(value.accountReadiness as AccountReadiness)
  ) return null;

  return {
    id: value.id,
    role: value.role as CurrentPlatformAccount['role'],
    accountStatus: value.accountStatus as CurrentPlatformAccount['accountStatus'],
    displayName: value.displayName,
    accountReadiness: value.accountReadiness as AccountReadiness,
    profile: {
      ...(typeof value.profile.ageBand === 'string' ? { ageBand: value.profile.ageBand as CurrentPlatformAccount['profile']['ageBand'] } : {}),
      ...(typeof value.profile.themeKey === 'string' ? { themeKey: value.profile.themeKey } : {}),
    },
  };
}

export async function fetchCurrentPlatformAccount(
  accessToken: string,
  apiBaseUrl = process.env.EXPO_PUBLIC_API_URL?.trim(),
  fetcher: typeof fetch = fetch,
): Promise<PlatformAccountResult> {
  if (!apiBaseUrl) return { state: 'not_configured' };
  if (!accessToken || accessToken.length > 8192) return { state: 'unauthenticated' };

  let endpoint: URL;
  try {
    const base = new URL(apiBaseUrl);
    const localDevelopment = typeof __DEV__ !== 'undefined' && __DEV__ && base.protocol === 'http:';
    if (base.protocol !== 'https:' && !localDevelopment) return { state: 'unavailable' };
    endpoint = new URL('/api/v1/me', base);
  } catch {
    return { state: 'unavailable' };
  }

  try {
    const response = await fetcher(endpoint.toString(), {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + accessToken, Accept: 'application/json' },
    });

    if (response.status === 401) return { state: 'unauthenticated' };
    if (response.status === 404) {
      const body: unknown = await response.json().catch(() => null);
      if (isRecord(body) && body.code === 'ACCOUNT_NOT_LINKED') return { state: 'not_linked' };
      return { state: 'unavailable' };
    }
    if (!response.ok) return { state: 'unavailable' };

    const account = parseAccount(await response.json());
    return account ? { state: 'linked', account } : { state: 'unavailable' };
  } catch {
    return { state: 'unavailable' };
  }
}

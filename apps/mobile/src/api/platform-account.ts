import { apiGet, ApiError, type ApiGetter } from './api-client';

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
  'pending_account',
  'suspended',
  'closed',
  'profile_incomplete',
  'guardian_consent_required',
  'teacher_verification_pending',
  'ready_for_role_authorization',
  'unsupported_role',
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
  ) {
    return null;
  }

  return {
    id: value.id,
    role: value.role as CurrentPlatformAccount['role'],
    accountStatus: value.accountStatus as CurrentPlatformAccount['accountStatus'],
    displayName: value.displayName,
    accountReadiness: value.accountReadiness as AccountReadiness,
    profile: {
      ...(typeof value.profile.ageBand === 'string'
        ? { ageBand: value.profile.ageBand as CurrentPlatformAccount['profile']['ageBand'] }
        : {}),
      ...(typeof value.profile.themeKey === 'string'
        ? { themeKey: value.profile.themeKey }
        : {}),
    },
  };
}

export async function fetchCurrentPlatformAccount(
  get: ApiGetter = apiGet,
): Promise<PlatformAccountResult> {
  try {
    const account = parseAccount(await get<unknown>('/me'));
    return account ? { state: 'linked', account } : { state: 'unavailable' };
  } catch (error) {
    if (!(error instanceof ApiError)) return { state: 'unavailable' };
    if (error.code === 'API_NOT_CONFIGURED' || error.code === 'API_URL_INVALID') {
      return { state: 'not_configured' };
    }
    if (error.status === 401) return { state: 'unauthenticated' };
    if (error.status === 404 && error.code === 'ACCOUNT_NOT_LINKED') {
      return { state: 'not_linked' };
    }
    return { state: 'unavailable' };
  }
}

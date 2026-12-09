import { MOBILE_RUNTIME_CONFIG } from '../config/runtime-config';

export type PlatformRole = 'student' | 'teacher' | 'admin';
export type AccountStatus = 'pending' | 'active' | 'suspended' | 'closed';
export type AccountReadiness =
  | 'pending_account'
  | 'suspended'
  | 'closed'
  | 'profile_incomplete'
  | 'guardian_consent_required'
  | 'teacher_verification_pending'
  | 'ready_for_role_authorization'
  | 'unsupported_role';

export type CurrentPlatformAccount = {
  id: string;
  role: PlatformRole;
  accountStatus: AccountStatus;
  displayName: string;
  accountReadiness: AccountReadiness;
  profile: {
    ageBand?: '6-9' | '10-13' | '14-18';
    themeKey?: string;
  };
};

export type CreatePlatformAccountInput = {
  role: 'student' | 'teacher';
  displayName: string;
  ageBand?: '6-9' | '10-13' | '14-18';
};

export type CurrentAccountResult =
  | { kind: 'not_linked' }
  | { kind: 'linked'; account: CurrentPlatformAccount };

export class PlatformApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'PlatformApiError';
  }
}

function endpoint(path: string): string {
  const raw = MOBILE_RUNTIME_CONFIG.apiUrl.trim();
  if (!raw) throw new PlatformApiError('PLATFORM_API_NOT_CONFIGURED', 0);

  let base: URL;
  try {
    base = new URL(raw);
  } catch {
    throw new PlatformApiError('PLATFORM_API_URL_INVALID', 0);
  }

  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
  if (
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    (base.protocol !== 'https:' && !(base.protocol === 'http:' && localHost))
  ) {
    throw new PlatformApiError('PLATFORM_API_URL_INVALID', 0);
  }

  return new URL('/api/v1' + path, base.origin).toString();
}

async function request(
  path: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<{ response: Response; payload: Record<string, unknown> | null }> {
  let response: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    response = await fetch(endpoint(path), {
      ...init,
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer ' + accessToken,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
      signal: controller.signal,
      redirect: 'error',
    });
  } catch {
    throw new PlatformApiError('PLATFORM_API_UNAVAILABLE', 0);
  } finally {
    clearTimeout(timeout);
  }

  let payload: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = await response.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      payload = parsed as Record<string, unknown>;
    }
  } catch {
    payload = null;
  }

  return { response, payload };
}

export async function fetchCurrentPlatformAccount(
  accessToken: string,
): Promise<CurrentAccountResult> {
  const { response, payload } = await request('/me', accessToken);
  if (response.status === 404 && payload?.code === 'ACCOUNT_NOT_LINKED') {
    return { kind: 'not_linked' };
  }

  if (!response.ok || !payload) {
    throw new PlatformApiError(
      typeof payload?.message === 'string' ? payload.message : 'PLATFORM_API_REQUEST_FAILED',
      response.status,
      typeof payload?.code === 'string' ? payload.code : undefined,
    );
  }

  const requiredStrings = ['id', 'role', 'accountStatus', 'displayName', 'accountReadiness'];
  if (
    requiredStrings.some((key) => typeof payload[key] !== 'string') ||
    !['student', 'teacher', 'admin'].includes(String(payload.role)) ||
    !['pending', 'active', 'suspended', 'closed'].includes(String(payload.accountStatus))
  ) {
    throw new PlatformApiError('PLATFORM_API_RESPONSE_INVALID', 502);
  }

  return {
    kind: 'linked',
    account: payload as unknown as CurrentPlatformAccount,
  };
}

export async function createPlatformAccount(
  accessToken: string,
  input: CreatePlatformAccountInput,
): Promise<void> {
  const { response, payload } = await request('/onboarding', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });

  if (!response.ok || !payload || typeof payload.id !== 'string') {
    throw new PlatformApiError(
      typeof payload?.message === 'string' ? payload.message : 'ACCOUNT_CREATION_FAILED',
      response.status,
      typeof payload?.code === 'string' ? payload.code : undefined,
    );
  }
}

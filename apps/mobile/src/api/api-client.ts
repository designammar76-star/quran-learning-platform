import { getSupabaseClient } from '../auth/supabase';

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly requestId?: string;
  readonly details?: Record<string, unknown>;

  constructor(input: {
    code: string;
    status: number;
    message: string;
    requestId?: string;
    details?: Record<string, unknown>;
  }) {
    super(input.message);
    this.name = 'ApiError';
    this.code = input.code;
    this.status = input.status;
    this.requestId = input.requestId;
    this.details = input.details;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body' | 'headers'> {
  body?: unknown;
  headers?: HeadersInit;
  query?: Record<string, string | number | boolean | null | undefined>;
  timeoutMs?: number;
  retryOnUnauthorized?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPrivateDevelopmentHost(hostname: string): boolean {
  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '[::1]' ||
    hostname === '10.0.2.2' ||
    hostname === 'host.docker.internal'
  ) {
    return true;
  }

  const parts = hostname.split('.');
  if (
    parts.length !== 4 ||
    parts.some((part) => !/^\d{1,3}$/.test(part))
  ) {
    return false;
  }

  const octets = parts.map(Number);
  if (octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return false;
  }

  return octets[0] === 10 ||
    (octets[0] === 192 && octets[1] === 168) ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 169 && octets[1] === 254);
}

function resolveApiBaseUrl(): URL {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!configured || /YOUR_[A-Z0-9_]+/i.test(configured)) {
    throw new ApiError({
      code: 'API_NOT_CONFIGURED',
      status: 0,
      message: 'The API base URL is not configured.',
    });
  }

  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    throw new ApiError({
      code: 'API_URL_INVALID',
      status: 0,
      message: 'The API base URL is invalid.',
    });
  }

  const isSecure = url.protocol === 'https:';
  const isLocalDevelopment = typeof __DEV__ !== 'undefined' &&
    __DEV__ &&
    url.protocol === 'http:' &&
    isPrivateDevelopmentHost(url.hostname);

  if (
    (!isSecure && !isLocalDevelopment) ||
    !url.hostname ||
    url.pathname !== '/' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new ApiError({
      code: 'API_URL_UNSAFE',
      status: 0,
      message: 'The API base URL must use HTTPS, except for a private development host.',
    });
  }

  return url;
}

async function getAccessToken(forceRefresh = false): Promise<string | null> {
  const client = getSupabaseClient();

  if (forceRefresh) {
    const { data, error } = await client.auth.refreshSession();
    if (error) return null;
    return data.session?.access_token ?? null;
  }

  const { data, error } = await client.auth.getSession();
  if (error) {
    throw new ApiError({
      code: 'AUTH_SESSION_UNAVAILABLE',
      status: 401,
      message: 'The authentication session could not be read.',
    });
  }
  return data.session?.access_token ?? null;
}

async function send(
  url: URL,
  options: ApiRequestOptions,
  accessToken: string,
): Promise<Response> {
  const {
    body,
    headers: inputHeaders,
    query: _query,
    timeoutMs = 15000,
    retryOnUnauthorized: _retryOnUnauthorized,
    signal: externalSignal,
    ...requestOptions
  } = options;

  const headers = new Headers(inputHeaders);
  headers.set('Accept', 'application/json');
  headers.set('Authorization', 'Bearer ' + accessToken);
  if (body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  let didTimeout = false;
  const timeout = setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, timeoutMs);

  const abortFromCaller = () => controller.abort();
  if (externalSignal?.aborted) {
    controller.abort();
  } else {
    externalSignal?.addEventListener('abort', abortFromCaller, { once: true });
  }

  try {
    return await fetch(url.toString(), {
      ...requestOptions,
      method: requestOptions.method ?? (body === undefined ? 'GET' : 'POST'),
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      credentials: 'omit',
    });
  } catch (error) {
    if (didTimeout) {
      throw new ApiError({
        code: 'API_TIMEOUT',
        status: 0,
        message: 'The API request timed out.',
      });
    }
    if (externalSignal?.aborted) {
      throw new ApiError({
        code: 'API_REQUEST_ABORTED',
        status: 0,
        message: 'The API request was cancelled.',
      });
    }
    throw new ApiError({
      code: 'API_NETWORK_ERROR',
      status: 0,
      message: error instanceof Error ? error.message : 'The API could not be reached.',
    });
  } finally {
    clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', abortFromCaller);
  }
}

async function readResponse<T>(response: Response): Promise<T> {
  const raw = response.status === 204 ? '' : await response.text();
  let payload: unknown = null;

  if (raw.length > 0) {
    try {
      payload = JSON.parse(raw) as unknown;
    } catch {
      if (response.ok) {
        throw new ApiError({
          code: 'API_INVALID_RESPONSE',
          status: response.status,
          message: 'The API returned an unreadable response.',
        });
      }
    }
  }

  if (!response.ok) {
    const record = isRecord(payload) ? payload : {};
    const details = isRecord(record.details) ? record.details : undefined;
    throw new ApiError({
      code: typeof record.code === 'string' ? record.code : 'API_REQUEST_FAILED',
      status: response.status,
      message: typeof record.message === 'string' ? record.message : 'The API request failed.',
      requestId: typeof record.requestId === 'string'
        ? record.requestId
        : response.headers.get('x-request-id') ?? undefined,
      details,
    });
  }

  return payload as T;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  if (
    !path.startsWith('/') ||
    path.startsWith('//') ||
    path.includes('://') ||
    path.includes('..') ||
    path.includes('\\')
  ) {
    throw new ApiError({
      code: 'API_PATH_INVALID',
      status: 0,
      message: 'The API path is invalid.',
    });
  }

  const baseUrl = resolveApiBaseUrl();
  const url = new URL('/api/v1' + path, baseUrl);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  }

  let accessToken: string | null;
  try {
    accessToken = await getAccessToken();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError({
      code: 'AUTH_SESSION_UNAVAILABLE',
      status: 401,
      message: 'The authentication session could not be read.',
    });
  }

  if (!accessToken) {
    throw new ApiError({
      code: 'SESSION_EXPIRED',
      status: 401,
      message: 'An authenticated Supabase session is required.',
    });
  }

  let response = await send(url, options, accessToken);
  if (response.status === 401 && options.retryOnUnauthorized !== false) {
    const refreshedToken = await getAccessToken(true).catch(() => null);
    if (refreshedToken) {
      response = await send(url, options, refreshedToken);
    }
  }

  return readResponse<T>(response);
}

export function apiGet<T>(
  path: string,
  query?: ApiRequestOptions['query'],
): Promise<T> {
  return apiRequest<T>(path, { method: 'GET', query });
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, { method: 'POST', body });
}

export function apiDelete<T>(path: string): Promise<T> {
  return apiRequest<T>(path, { method: 'DELETE' });
}

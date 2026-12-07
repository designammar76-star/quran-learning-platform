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

export interface ApiClientDependencies {
  getAccessToken(forceRefresh?: boolean): Promise<string | null>;
  apiBaseUrl(): string | undefined;
  isDevelopment: boolean;
  fetcher: typeof fetch;
}

export type ApiClientOverrides = Partial<ApiClientDependencies>;

export interface ApiClient {
  request<T>(path: string, options?: ApiRequestOptions): Promise<T>;
  get<T>(path: string, query?: ApiRequestOptions['query']): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  delete<T>(path: string): Promise<T>;
}

export type ApiGetter = <T>(
  path: string,
  query?: ApiRequestOptions['query'],
) => Promise<T>;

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

function resolveApiBaseUrl(configured: string | undefined, isDevelopment: boolean): URL {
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
  const isLocalDevelopment =
    isDevelopment &&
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

/**
 * Load the native Supabase module only when a real API request needs a session.
 * This keeps the API contract importable in Node-based tests and server tooling.
 */
async function getSupabaseAccessToken(forceRefresh = false): Promise<string | null> {
  const { getSupabaseClient } = await import('../auth/supabase');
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
  fetcher: typeof fetch,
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
    return await fetcher(url.toString(), {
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

function isDevelopmentBuild(): boolean {
  return typeof __DEV__ !== 'undefined' && __DEV__;
}

function defaultFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetch(input, init);
}

export function createApiClient(overrides: ApiClientOverrides = {}): ApiClient {
  const getAccessToken = overrides.getAccessToken ?? getSupabaseAccessToken;
  const getApiBaseUrl = overrides.apiBaseUrl ??
    (() => process.env.EXPO_PUBLIC_API_URL?.trim());
  const isDevelopment = overrides.isDevelopment ?? isDevelopmentBuild();
  const fetcher = overrides.fetcher ?? defaultFetch;

  async function request<T>(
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

    const baseUrl = resolveApiBaseUrl(getApiBaseUrl(), isDevelopment);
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

    let response = await send(url, options, accessToken, fetcher);
    if (response.status === 401 && options.retryOnUnauthorized !== false) {
      const refreshedToken = await getAccessToken(true).catch(() => null);
      if (refreshedToken) {
        response = await send(url, options, refreshedToken, fetcher);
      }
    }

    return readResponse<T>(response);
  }

  function get<T>(
    path: string,
    query?: ApiRequestOptions['query'],
  ): Promise<T> {
    return request<T>(path, { method: 'GET', query });
  }

  function post<T>(path: string, body?: unknown): Promise<T> {
    return request<T>(path, { method: 'POST', body });
  }

  function remove<T>(path: string): Promise<T> {
    return request<T>(path, { method: 'DELETE' });
  }

  return { request, get, post, delete: remove };
}

const defaultApiClient = createApiClient();

export const apiRequest = defaultApiClient.request;
export const apiGet = defaultApiClient.get;
export const apiPost = defaultApiClient.post;
export const apiDelete = defaultApiClient.delete;

import { ensureServiceAwake } from './serviceWake';
import { tokenStorage } from '@/storage/tokenStorage';
import { API_BASE_URL } from '@/config/environment';

export type ApiErrorCode =
  | 'NETWORK_ERROR'
  | 'SERVER_UNAVAILABLE'
  | 'TIMEOUT'
  | 'ABORTED'
  | `HTTP_${number}`
  | 'INVALID_RESPONSE';

interface ApiErrorOptions {
  status?: number;
  serverCode?: string;
  details?: unknown;
  cause?: unknown;
}

export class ApiError extends Error {
  readonly status?: number;
  readonly serverCode?: string;
  readonly details?: unknown;

  constructor(
    public readonly code: ApiErrorCode,
    message: string,
    options: ApiErrorOptions = {},
  ) {
    super(message, { cause: options.cause });
    this.name = 'ApiError';
    this.status = options.status;
    this.serverCode = options.serverCode;
    this.details = options.details;
  }
}

type ApiResponseBody = { code?: string; message?: string; [key: string]: unknown };

const REQUEST_TIMEOUT_MS = 15_000;

function userMessageForStatus(status: number, serverMessage?: string) {
  if (serverMessage) return serverMessage;
  if (status === 401) return 'Your email or password is incorrect.';
  if (status === 403) return 'You do not have permission to do that.';
  if (status === 404) return 'The requested CurrencyAI service was not found.';
  if (status === 409) return 'An account with these details already exists.';
  if (status === 422 || status === 400) return 'Please check the information you entered.';
  if (status >= 500) return 'The CurrencyAI server is temporarily unavailable. Please try again.';
  return 'CurrencyAI could not complete the request.';
}

function logDiagnostic(method: string, url: string, detail: Record<string, unknown>) {
  if (__DEV__) console.info('[CurrencyAI API]', { method, url, ...detail });
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<T> {
  if (path !== '/health' && API_BASE_URL.startsWith('https://')) {
    try { await ensureServiceAwake(API_BASE_URL, init.signal ?? undefined); }
    catch (cause) {
      if (init.signal?.aborted) throw new ApiError('ABORTED', 'Scan cancelled.', { cause });
      throw new ApiError('SERVER_UNAVAILABLE', 'The CurrencyAI cloud service may still be starting. Please wait a moment and try again.', { cause });
    }
  }
  const token = await tokenStorage.get();
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
  const method = init.method ?? 'GET';
  const controller = new AbortController();
  const abortFromOwner = () => controller.abort();
  init.signal?.addEventListener('abort', abortFromOwner, { once: true });
  if (init.signal?.aborted) controller.abort();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const scanId = headers.get('X-Scan-Id');
  const log = (detail: Record<string, unknown>) =>
    logDiagnostic(method, url, { scanId, ...detail });

  try {
    if (init.signal?.aborted) throw new ApiError('ABORTED', 'Scan cancelled.');
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers,
    });
    const rawBody = await response.text();
    let body: ApiResponseBody = {};

    if (rawBody) {
      try {
        body = JSON.parse(rawBody) as ApiResponseBody;
      } catch (cause) {
        log({ status: response.status, category: 'INVALID_RESPONSE' });
        throw new ApiError(
          'INVALID_RESPONSE',
          'The CurrencyAI server returned an unreadable response.',
          {
            status: response.status,
            cause,
          },
        );
      }
    }

    if (!response.ok) {
      const code = `HTTP_${response.status}` as const;
      log({
        status: response.status,
        category: code,
        serverCode: body.code,
      });
      throw new ApiError(code, userMessageForStatus(response.status, body.message), {
        status: response.status,
        serverCode: body.code,
        details: body,
      });
    }

    if (init.signal?.aborted) throw new ApiError('ABORTED', 'Scan cancelled.');
    log({ status: response.status, category: 'OK' });
    return body as T;
  } catch (error) {
    if (init.signal?.aborted) throw new ApiError('ABORTED', 'Scan cancelled.', { cause: error });
    if (error instanceof ApiError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      log({ category: 'TIMEOUT' });
      throw new ApiError(
        'TIMEOUT',
        'The CurrencyAI server took too long to respond. Please try again.',
        { cause: error },
      );
    }
    log({ category: 'NETWORK_ERROR' });
    throw new ApiError(
      'NETWORK_ERROR',
      'I could not reach the CurrencyAI server. Please check the connection and try again.',
      { cause: error },
    );
  } finally {
    clearTimeout(timeout);
    init.signal?.removeEventListener('abort', abortFromOwner);
  }
}

export interface ApiHealthStatus {
  ok: boolean;
  baseUrl: string;
  service?: string;
  category: 'OK' | ApiErrorCode;
  status?: number;
}

export async function checkApiHealth(): Promise<ApiHealthStatus> {
  try {
    const result = await apiRequest<{ status: string; service?: string }>('/health', {}, API_BASE_URL.startsWith('https://') ? 60000 : REQUEST_TIMEOUT_MS);
    const ok = result.status === 'ok';
    const health: ApiHealthStatus = {
      ok,
      baseUrl: API_BASE_URL,
      service: result.service,
      category: ok ? 'OK' : 'INVALID_RESPONSE',
    };
    if (__DEV__)
      console.info(
        `[CurrencyAI API]\nBase URL: ${API_BASE_URL}\nHealth: ${ok ? 'OK' : 'INVALID_RESPONSE'}`,
      );
    return health;
  } catch (error) {
    const apiError =
      error instanceof ApiError ? error : new ApiError('NETWORK_ERROR', 'Health check failed.');
    const category = apiError.code === 'NETWORK_ERROR' ? 'SERVER_UNAVAILABLE' : apiError.code;
    if (__DEV__) console.info(`[CurrencyAI API]\nBase URL: ${API_BASE_URL}\nHealth: ${category}`);
    return { ok: false, baseUrl: API_BASE_URL, category, status: apiError.status };
  }
}

export const baseUrl = API_BASE_URL;

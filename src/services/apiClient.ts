export interface ApiErrorDetails {
  reason?: string;
  retryAfterSeconds?: number;
  [key: string]: unknown;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetails;

  constructor(status: number, code: string, message: string, details?: ApiErrorDetails) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

interface ApiErrorEnvelope {
  success: false;
  error: {
    code?: string;
    message?: string;
    details?: ApiErrorDetails;
  };
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  token?: string | null;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.method && options.method !== 'GET') {
    // Required for cookie-authenticated mutations (CSRF defense in depth).
    headers['X-Placely-CSAF'] = '1';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  let parsed: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errEnvelope = parsed as Partial<ApiErrorEnvelope> | null;
    const message =
      errEnvelope?.error?.message ||
      (response.status === 502 || response.status === 503
        ? 'Backend server is unavailable. Please ensure the backend service is running.'
        : `Request failed with status ${response.status}`);
    const code = errEnvelope?.error?.code || 'REQUEST_FAILED';
    throw new ApiClientError(response.status, code, message, errEnvelope?.error?.details);
  }

  const successEnvelope = parsed as Partial<ApiSuccessEnvelope<T>> | null;
  if (!successEnvelope || successEnvelope.success !== true || !('data' in successEnvelope)) {
    throw new ApiClientError(
      response.status,
      'INVALID_RESPONSE',
      'Unexpected response format from backend API.'
    );
  }

  return successEnvelope.data as T;
}

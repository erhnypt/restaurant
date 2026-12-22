import { ERRORS, type ErrorCode } from '@sofra/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'NETWORK',
    message: string,
    readonly details?: unknown,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export type ApiEvent = 'session-expired' | 'platform-expired' | 'password-change-required' | 'subscription-blocked';
const listeners = new Map<ApiEvent, Set<() => void>>();
export function onApiEvent(event: ApiEvent, fn: () => void): () => void {
  let set = listeners.get(event);
  if (!set) listeners.set(event, (set = new Set()));
  set.add(fn);
  return () => void set.delete(fn);
}
const emit = (event: ApiEvent) => listeners.get(event)?.forEach((fn) => fn());

export type QueryParams = Record<string, string | number | boolean | null | undefined>;
export interface RequestOptions {
  query?: QueryParams;
  body?: unknown;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export function apiUrl(path: string, query?: QueryParams): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  const qs = params.toString();
  return `/api/v1${path}${qs ? `?${qs}` : ''}`;
}

async function send(method: string, path: string, opts: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { 'x-client': 'web' };
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (opts.idempotencyKey) headers['idempotency-key'] = opts.idempotencyKey;
  try {
    return await fetch(apiUrl(path, opts.query), {
      method,
      headers,
      credentials: 'same-origin',
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: opts.signal,
    });
  } catch (err) {
    if (opts.signal?.aborted) throw err;
    throw new ApiError(0, 'NETWORK', 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.');
  }
}

async function toError(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => null)) as {
    error?: { code: ErrorCode; message: string; details?: unknown; requestId?: string };
  } | null;
  const e = body?.error;
  if (e) return new ApiError(res.status, e.code, e.message, e.details, e.requestId);
  return new ApiError(res.status, 'INTERNAL', ERRORS.INTERNAL[1]);
}

let refreshing: Promise<void> | null = null;
/** Tek uçuş: aynı anda gelen 401'ler tek refresh isteğini bekler. */
export function refreshSession(): Promise<void> {
  refreshing ??= (async () => {
    const res = await send('POST', '/auth/refresh', {});
    if (!res.ok) throw await toError(res);
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
  const platform = path.startsWith('/platform/');
  let res = await send(method, path, opts);

  if (res.status === 401 && !platform && path !== '/auth/refresh') {
    const error = await toError(res.clone());
    if (error.code === 'UNAUTHENTICATED') {
      try {
        await refreshSession();
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) emit('session-expired');
        throw err;
      }
      res = await send(method, path, opts);
    }
  }

  if (!res.ok) {
    const error = await toError(res);
    if (error.code === 'UNAUTHENTICATED') emit(platform ? 'platform-expired' : 'session-expired');
    if (error.code === 'PASSWORD_CHANGE_REQUIRED') emit('password-change-required');
    if (error.status === 402) emit('subscription-blocked');
    throw error;
  }
  if (res.status === 204) return undefined as T;
  if (res.headers.get('content-type')?.startsWith('text/csv')) return (await res.blob()) as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string, query?: QueryParams, signal?: AbortSignal) => request<T>('GET', path, { query, signal }),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('POST', path, { ...opts, body }),
  patch: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('PATCH', path, { ...opts, body }),
  put: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('PUT', path, { ...opts, body }),
  delete: <T = void>(path: string, opts?: RequestOptions) => request<T>('DELETE', path, opts),
};

/** CSV vb. dosyayı (oturum yenileme dahil) indirir. */
export async function download(path: string, filename: string, query?: QueryParams): Promise<void> {
  const blob = await request<Blob>('GET', path, { query });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

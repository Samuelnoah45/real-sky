const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

// The access token lives in memory only. The refresh token is an httpOnly cookie
// the browser sends to /api/auth/refresh, so a page reload signs back in quietly.
let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;
let onSignedOut: (() => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function whenSignedOut(handler: () => void) {
  onSignedOut = handler;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

async function send(path: string, init: RequestInit): Promise<Response> {
  return fetch(`${BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      // The browser sets the type of a form itself, with the boundary between its parts.
      ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...init.headers,
    },
  });
}

// Gets a new access token with the refresh cookie. Parallel callers share one request.
export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const res = await send('/auth/refresh', { method: 'POST' });
      if (!res.ok) return false;
      const body = await res.json();
      accessToken = body.accessToken;
      return true;
    } catch {
      return false;
    } finally {
      setTimeout(() => (refreshing = null));
    }
  })();
  return refreshing;
}

async function toError(res: Response, method: string, path: string): Promise<ApiError> {
  try {
    const body = await res.json();
    const message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
    return new ApiError(res.status, body.code ?? body.error ?? 'ERROR', message ?? `${method} ${path} failed`, body.details);
  } catch {
    return new ApiError(res.status, 'ERROR', `${method} ${path} failed with ${res.status}`);
  }
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const method = init.method ?? 'GET';
  let res = await send(path, init);
  // An expired access token gets one silent refresh and retry.
  if (res.status === 401 && accessToken && !path.startsWith('/auth/')) {
    if (await refreshSession()) res = await send(path, init);
    else {
      accessToken = null;
      onSignedOut?.();
    }
  }
  if (!res.ok) throw await toError(res, method, path);
  return res;
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await request(path, init);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export function query(params: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const api = {
  get: <T>(path: string) => json<T>(path),
  post: <T>(path: string, body: unknown = {}) => json<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) => json<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T = void>(path: string) => json<T>(path, { method: 'DELETE' }),
  // Sends fields together with a file.
  form: <T>(path: string, body: FormData) => json<T>(path, { method: 'POST', body }),
  // Private files can't be plain links, because the browser wouldn't send the access token.
  file: async (path: string) => (await request(path)).blob(),
};

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

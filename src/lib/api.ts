/**
 * Client API FOX MOVIE.
 * - Jeton de session Bearer stocké dans localStorage (aucun cookie, donc aucune faille CSRF).
 * - Toutes les erreurs serveur sont normalisées en ApiError { status, message }.
 */
const TOKEN_KEY = 'fox_token';

let token = '';
try { token = localStorage.getItem(TOKEN_KEY) || ''; } catch { token = ''; }

export function setToken(next: string | null) {
  token = next || '';
  try {
    if (next) localStorage.setItem(TOKEN_KEY, next);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* mode privé */ }
}

export function getToken() { return token; }

export class ApiError extends Error {
  status: number;
  code: string | null;
  constructor(status: number, message: string, code: string | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

type Query = Record<string, string | number | boolean | undefined | null>;

export function qs(params: Query = {}) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  lang?: string;
  signal?: AbortSignal;
  keepalive?: boolean;
}

export async function api<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, lang, signal, keepalive } = opts;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (lang) headers['X-Fox-Lang'] = lang;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
      keepalive,
    });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    throw new ApiError(0, '__network__', 'network');
  }
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }
  if (!res.ok) {
    const payload = (data || {}) as { message?: string; error?: string };
    const message = payload.message || `HTTP ${res.status}`;
    if (res.status === 401 && token) {
      // Session expirée ou révoquée : on nettoie pour éviter une boucle d'erreurs.
      setToken(null);
    }
    throw new ApiError(res.status, message, payload.error || null);
  }
  return data as T;
}

export const get = <T = unknown>(path: string, q?: Query, opts: RequestOptions = {}) => {
  const query = qs(q || {});
  return api<T>(`${path}${query}`, opts);
};
export const post = <T = unknown>(path: string, body?: unknown, opts: RequestOptions = {}) => api<T>(path, { ...opts, method: 'POST', body });
export const patch = <T = unknown>(path: string, body?: unknown, opts: RequestOptions = {}) => api<T>(path, { ...opts, method: 'PATCH', body });
export const del = <T = unknown>(path: string, q?: Query, opts: RequestOptions = {}) => api<T>(`${path}${qs(q || {})}`, { ...opts, method: 'DELETE' });

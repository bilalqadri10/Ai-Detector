const STORAGE_KEY = 'aidetect.auth';

export const tokenStore = {
  get() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null;
    } catch {
      return null;
    }
  },
  set(value) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    } catch {
      /* storage unavailable */
    }
  },
  clear() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* storage unavailable */
    }
  },
};

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let refreshing = null;

async function refreshTokens() {
  const current = tokenStore.get();
  if (!current?.refreshToken) throw new ApiError(401, 'unauthorized', 'Session expired');
  const res = await fetch('/v1/auth/refresh', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken: current.refreshToken }),
  });
  if (!res.ok) {
    tokenStore.clear();
    window.dispatchEvent(new Event('auth:logout'));
    throw new ApiError(401, 'unauthorized', 'Your session has expired. Please sign in again.');
  }
  const data = await res.json();
  tokenStore.set({ user: data.user, accessToken: data.accessToken, refreshToken: data.refreshToken });
  return data;
}

/**
 * fetch wrapper: JSON or FormData bodies, bearer auth, one transparent
 * token refresh on 401, and typed errors from the API's {error:{code,message}}.
 */
export async function api(path, { method = 'GET', body, form, auth = true, retry = true } = {}) {
  const headers = { 'x-client': 'web' };
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const tokens = tokenStore.get();
  if (auth && tokens?.accessToken) headers.authorization = `Bearer ${tokens.accessToken}`;

  let res;
  try {
    res = await fetch(path, { method, headers, body: payload });
  } catch {
    throw new ApiError(0, 'network', 'Cannot reach the server. Is the API running?');
  }

  if (res.status === 401 && auth && retry && tokens?.refreshToken) {
    refreshing ??= refreshTokens().finally(() => {
      refreshing = null;
    });
    await refreshing;
    return api(path, { method, body, form, auth, retry: false });
  }

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const e = data?.error || {};
    throw new ApiError(res.status, e.code || 'error', e.message || `Request failed (HTTP ${res.status})`, e.details);
  }
  return data;
}

export function errorMessage(err) {
  if (!err) return '';
  if (err.code === 'validation_error' && Array.isArray(err.details) && err.details.length) {
    return err.details.map((d) => d.message).join('. ');
  }
  return err.message || 'Something went wrong';
}

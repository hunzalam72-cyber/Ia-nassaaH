const AUTH_TOKEN_STORAGE_KEY = 'hassan_auth_token';
const USER_CACHE_STORAGE_KEY = 'hassan_cached_user';
const SAVED_ACCOUNTS_STORAGE_KEY = 'hassan_saved_accounts';

export interface SavedAccountEntry<T = Record<string, unknown>> {
  token: string;
  user: T;
  lastUsedAt: number;
}

function readInitialToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

let authToken: string | null = readInitialToken();
let remoteWipeHandler: ((reason: string) => void) | null = null;

export function getSavedAccounts<T extends { id: string }>(): SavedAccountEntry<T>[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedAccountEntry<T> =>
        Boolean(item && typeof item.token === 'string' && item.token.length > 0 && item.user && item.user.id)
    );
  } catch {
    return [];
  }
}

export function upsertSavedAccount<T extends { id: string }>(token: string, user: T) {
  if (typeof window === 'undefined' || !token || !user?.id) return;
  try {
    const existing = getSavedAccounts<T>().filter((a) => a.user.id !== user.id);
    const next: SavedAccountEntry<T>[] = [{ token, user, lastUsedAt: Date.now() }, ...existing].slice(0, 12);
    window.localStorage.setItem(SAVED_ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export function removeSavedAccount(userId: string) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const existing = getSavedAccounts<{ id: string }>().filter((a) => a.user.id !== userId);
    window.localStorage.setItem(SAVED_ACCOUNTS_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // ignore
  }
}

export function setAuthToken(token: string | null) {
  authToken = token;
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
      window.localStorage.removeItem(USER_CACHE_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function getAuthToken(): string | null {
  if (!authToken && typeof window !== 'undefined') {
    try {
      authToken = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) || null;
    } catch {
      // ignore
    }
  }
  return authToken;
}

export function saveCachedUser<T>(user: T | null) {
  if (typeof window === 'undefined') return;
  try {
    if (user) {
      window.localStorage.setItem(USER_CACHE_STORAGE_KEY, JSON.stringify(user));
    } else {
      window.localStorage.removeItem(USER_CACHE_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function getCachedUser<T>(): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const token = getAuthToken();
    if (!token) return null;
    const raw = window.localStorage.getItem(USER_CACHE_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function setRemoteWipeHandler(handler: ((reason: string) => void) | null) {
  remoteWipeHandler = handler;
}

export async function clearLocalDeviceData(): Promise<void> {
  authToken = null;
  try {
    window.localStorage.clear();
  } catch {
    // ignore
  }
  try {
    window.sessionStorage.clear();
  } catch {
    // ignore
  }
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  } catch {
    // ignore
  }
  try {
    if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
      const dbs = await indexedDB.databases();
      for (const d of dbs) {
        if (d.name) indexedDB.deleteDatabase(d.name);
      }
    }
  } catch {
    // ignore
  }
}

export interface ApiError extends Error {
  status?: number;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  const currentToken = getAuthToken();
  if (currentToken) {
    headers.set('Authorization', `Bearer ${currentToken}`);
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && (data?.remoteWipe === true || response.headers.get('X-Hassan-Remote-Wipe') === '1')) {
    const reason =
      typeof data?.error === 'string'
        ? data.error
        : 'This device was remotely locked and wiped by the account owner.';
    await clearLocalDeviceData();
    remoteWipeHandler?.(reason);
    const err = new Error(reason) as ApiError;
    err.status = 401;
    throw err;
  }

  if (!response.ok) {
    const message =
      typeof data?.error === 'string' && data.error.length > 0
        ? data.error
        : `Request failed with status ${response.status}`;
    const err = new Error(message) as ApiError;
    err.status = response.status;
    throw err;
  }
  return data as T;
}

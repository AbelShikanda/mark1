/// <reference types="vite/client" />
import axios from 'axios';

// Same-origin by default: the FastAPI server also serves the built UI.
// Dev mode sets VITE_API_BASE=http://localhost:8000 in .env.development.
export const API_BASE = import.meta.env.VITE_API_BASE ?? '';

export const api = axios.create({ baseURL: API_BASE });

// ── active workspace/account ────────────────────────────────────────────
// The dashboard persists the active scope so every request can send it as a
// header. Missing keys keep the historical single-account behaviour.
const SCOPE_WORKSPACE_KEY = 'active_workspace_id';
const SCOPE_ACCOUNT_KEY = 'active_account_id';

export type StoredScope = { workspaceId: number | null; accountId: number | null };

function _readScopeInt(key: string): number | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw || raw === 'undefined' || raw === 'null') return null;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? Math.trunc(value) : null;
  } catch {
    return null;
  }
}

export function getStoredScope(): StoredScope {
  return {
    workspaceId: _readScopeInt(SCOPE_WORKSPACE_KEY),
    accountId: _readScopeInt(SCOPE_ACCOUNT_KEY),
  };
}

export function setStoredScope(scope: StoredScope): void {
  try {
    if (scope.workspaceId) window.localStorage.setItem(SCOPE_WORKSPACE_KEY, String(scope.workspaceId));
    else window.localStorage.removeItem(SCOPE_WORKSPACE_KEY);
    if (scope.accountId) window.localStorage.setItem(SCOPE_ACCOUNT_KEY, String(scope.accountId));
    else window.localStorage.removeItem(SCOPE_ACCOUNT_KEY);
  } catch {
    // localStorage unavailable; the backend still defaults to account #1.
  }
}

export function scopeHeaders(): Record<string, string> {
  const scope = getStoredScope();
  const headers: Record<string, string> = {};
  if (scope.workspaceId) headers['X-Workspace-Id'] = String(scope.workspaceId);
  if (scope.accountId) headers['X-Account-Id'] = String(scope.accountId);
  return headers;
}

api.interceptors.request.use((config) => {
  for (const [key, value] of Object.entries(scopeHeaders())) {
    config.headers.set(key, value);
  }
  return config;
});

// A stale backend (started before the latest routes were added) answers unknown
// API paths with index.html. Surface that as a clear message instead of letting
// the UI fail with confusing parse errors.
api.interceptors.response.use(
  (response) => {
    const contentType = String(response.headers?.['content-type'] ?? '');
    if (contentType.includes('text/html') && typeof response.data === 'string') {
      return Promise.reject(
        new Error(
          'The server is returning the web page instead of data. Restart the backend so the latest API routes load, then try again.',
        ),
      );
    }
    return response;
  },
  (error) => Promise.reject(error),
);

type DetailItem = { msg?: string; loc?: (string | number)[] };

/** Turn any axios/network failure into a message the user can actually read. */
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { detail?: unknown } | undefined;
    const detail = data?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) {
      return detail
        .map((item: DetailItem) => {
          const field = item.loc?.filter((part) => part !== 'body').join('.');
          return field ? `${field}: ${item.msg ?? 'invalid value'}` : item.msg ?? 'invalid value';
        })
        .join('; ');
    }
    if (error.response) return `Request failed (HTTP ${error.response.status})`;
    return error.message || 'Cannot reach the server. Is the backend running?';
  }
  return error instanceof Error ? error.message : 'Something went wrong';
}

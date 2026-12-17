import { api } from './api';

export type UpdateCheckStatus = 'ok' | 'no_releases' | 'unavailable';

export type UpdateStatus = {
  current_version: string;
  latest_version: string | null;
  update_available: boolean;
  release_name: string | null;
  release_url: string;
  published_at: string | null;
  notes: string | null;
  status: UpdateCheckStatus;
  message: string | null;
  repo: string;
  checked_at: string;
};

export const RELEASES_URL = 'https://github.com/AbelShikanda/mark1/releases';

/**
 * Ask the local backend whether a newer GitHub Release exists. This is a
 * read-only check: nothing is downloaded or installed automatically.
 */
export async function fetchUpdateStatus(force = false): Promise<UpdateStatus> {
  const response = await api.get<UpdateStatus>('/updates/check', {
    params: force ? { force: true } : undefined,
    timeout: 9000,
  });
  const data = response.data;
  if (!data || typeof data !== 'object' || typeof data.current_version !== 'string') {
    throw new Error('The update check returned an unexpected response.');
  }
  return data;
}

export function versionLabel(value?: string | null): string {
  if (!value) return '—';
  return /^v/i.test(value) ? value : `v${value}`;
}

export function checkedAtLabel(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function releaseDateLabel(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

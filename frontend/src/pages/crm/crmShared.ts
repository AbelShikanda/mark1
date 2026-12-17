import { API_BASE } from '../../api';
import type { IconName } from '../accounts/ui';

/* ── API data shapes ─────────────────────────────────────────────────────── */

export type Product = {
  id: number;
  name: string;
  description: string | null;
  media_url: string | null;
  link: string | null;
  category: string | null;
  platform: string | null;
  status: string;
  posted_at: string | null;
  last_posted_at: string | null;
  updated_at?: string | null;
};

export type Target = {
  id: number;
  platform: string;
  kind: string;
  name: string;
  external_id: string | null;
  category: string | null;
  location: string | null;
  n: number;
  isPostedProductToday: number;
  link: string | null;
  is_my_group: boolean;
  is_core: boolean;
  failures: number;
  is_active: boolean;
  total_misses: number;
  is_silenced: boolean;
  silenced_at: string | null;
  silence_reason: string | null;
  last_missed_at: string | null;
  last_success_at: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type Client = {
  id: number;
  name: string;
  number: string;
  category: string | null;
  location: string | null;
  birthdays: string | null;
};

export type BatchItem = {
  id: number;
  name: string;
  description: string | null;
  ids: number[];
  itemCount: number;
  campaignCount: number;
  created_at: string | null;
  updated_at: string | null;
};

export type Campaign = {
  id: number;
  name: string;
  campaign_type: string;
  product_id: number | null;
  group_id: number | null;
  target_ids?: number[] | null;
  collection_ids?: number[] | null;
  batch_ids?: number[] | null;
  client_id: number | null;
  client_ids?: number[] | null;
  my_group_link: string | null;
  scheduled_time: string | null;
  status: string;
  posts_sent: number;
  rePost: boolean;
  repeatPost: boolean;
  frequency: string | null;
  repeat_day: number | null;
  repeat_time: string | null;
  target_scope: string;
  auto_product: boolean;
  batch_size: number;
  duration_minutes: number;
  capture_replies: boolean;
  capture_dwell_seconds: number;
  next_run_at: string | null;
  last_run_at: string | null;
};

export type CampaignProduct = { id: number; name: string; status: string; category: string | null };
export type CampaignClient = { id: number; name: string };
export type CampaignCollection = {
  id: number;
  name: string;
  description: string | null;
  target_ids: number[];
  target_count: number;
  campaign_count: number;
};

export type LiveRun = {
  id: number;
  campaign_id: number;
  campaign_name: string | null;
  status: string;
  phase: string;
  current_target: { name: string; attempts: number } | null;
  counts: {
    total: number;
    processed: number;
    sent: number;
    failed: number;
    skipped: number;
    remaining: number;
  };
};

/* ── Option metadata ─────────────────────────────────────────────────────── */

export const TARGET_PLATFORMS = ['whatsapp', 'instagram', 'facebook', 'linkedin', 'x', 'telegram', 'tiktok'];
export const TARGET_KINDS = ['group', 'page', 'profile', 'account', 'channel', 'board'];
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export type ProductStatusMeta = {
  value: string;
  label: string;
  icon: IconName;
  chip: string;
  dot: string;
  accent: 'slate' | 'blue' | 'emerald';
  bar: string;
};

export const PRODUCT_STATUSES: ProductStatusMeta[] = [
  {
    value: 'isNotPosted',
    label: 'Not posted',
    icon: 'clock',
    chip: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
    dot: 'bg-slate-400',
    accent: 'slate',
    bar: 'from-slate-400 to-slate-500',
  },
  {
    value: 'isPending',
    label: 'Pending',
    icon: 'send',
    chip: 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
    dot: 'bg-blue-500',
    accent: 'blue',
    bar: 'from-blue-500 to-sky-400',
  },
  {
    value: 'isPosted',
    label: 'Posted',
    icon: 'checkCircle',
    chip: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    dot: 'bg-emerald-500',
    accent: 'emerald',
    bar: 'from-emerald-500 to-teal-400',
  },
];

export function productStatusMeta(status: string): ProductStatusMeta {
  return PRODUCT_STATUSES.find((item) => item.value === status) ?? PRODUCT_STATUSES[0];
}

export type CampaignTypeMeta = {
  value: string;
  label: string;
  short: string;
  caption: string;
  icon: IconName;
  chip: string;
  accent: 'purple' | 'blue' | 'emerald';
};

export const CAMPAIGN_TYPES: CampaignTypeMeta[] = [
  {
    value: 'product_group',
    label: 'Product → targets',
    short: 'Product → targets',
    caption: 'Publishes a product to selected targets, collections or all targets.',
    icon: 'megaphone',
    chip: 'border-purple-300 bg-purple-50 text-purple-700 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300',
    accent: 'purple',
  },
  {
    value: 'product_client',
    label: 'Product → clients',
    short: 'Product → clients',
    caption: 'Sends product posts directly to individual clients or client groups.',
    icon: 'users',
    chip: 'border-cyan-300 bg-cyan-50 text-cyan-700 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300',
    accent: 'blue',
  },
  {
    value: 'myGroupLink',
    label: 'My group link → targets',
    short: 'My group link',
    caption: 'Uses my targets that have links as the campaign source.',
    icon: 'link',
    chip: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    accent: 'emerald',
  },
];

export function campaignTypeMeta(type: string): CampaignTypeMeta {
  return CAMPAIGN_TYPES.find((item) => item.value === type) ?? CAMPAIGN_TYPES[0];
}

export type CampaignStatusMeta = {
  label: string;
  chip: string;
  dot: string;
  icon: IconName;
  pulse?: boolean;
};

export const CAMPAIGN_STATUSES: Record<string, CampaignStatusMeta> = {
  isScheduledFor: {
    label: 'Scheduled',
    chip: 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
    dot: 'bg-blue-500',
    icon: 'clock',
  },
  isRunning: {
    label: 'Running',
    chip: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    dot: 'bg-emerald-500',
    icon: 'play',
    pulse: true,
  },
  isBusy: {
    label: 'Busy',
    chip: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    dot: 'bg-amber-500',
    icon: 'clock',
    pulse: true,
  },
  isPosted: {
    label: 'Done',
    chip: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
    dot: 'bg-slate-400',
    icon: 'checkCircle',
  },
};

export function campaignStatusMeta(status: string): CampaignStatusMeta {
  return CAMPAIGN_STATUSES[status] ?? { ...CAMPAIGN_STATUSES.isScheduledFor, label: status };
}

/* ── Formatting helpers ──────────────────────────────────────────────────── */

function normalizeTimestamp(value: string): string {
  if (value.includes('T')) return value;
  return `${value.replace(' ', 'T')}Z`;
}

export function parseTimestamp(value?: string | null): number {
  if (!value) return 0;
  const parsed = new Date(normalizeTimestamp(value)).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Treat naive backend timestamps (YYYY-MM-DD HH:MM[:SS]) as local wall-clock
 * values instead of UTC, so live/runner times display exactly as recorded.
 */
export function parseWallClock(value?: string | null): number {
  if (!value) return 0;
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (match) {
    const date = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4] ?? '0'),
      Number(match[5] ?? '0'),
      Number(match[6] ?? '0'),
    );
    return Number.isNaN(date.getTime()) ? 0 : date.getTime();
  }
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function formatWallClockDateTime(value?: string | null): string {
  if (!value) return '—';
  const timestamp = parseWallClock(value);
  if (!timestamp) return value;
  return new Date(timestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatWallClockRelative(value?: string | null): string {
  if (!value) return '';
  const timestamp = parseWallClock(value);
  if (!timestamp) return '';
  const diff = timestamp - Date.now();
  const abs = Math.abs(diff);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  let text: string;
  if (abs < minute) text = 'just now';
  else if (abs < hour) text = `${Math.round(abs / minute)}m`;
  else if (abs < day) text = `${Math.round(abs / hour)}h`;
  else if (abs < 30 * day) text = `${Math.round(abs / day)}d`;
  else return formatWallClockDateTime(value);
  if (text === 'just now') return text;
  return diff > 0 ? `in ${text}` : `${text} ago`;
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(normalizeTimestamp(value));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDateOnly(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(normalizeTimestamp(value));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatRelative(value?: string | null): string {
  if (!value) return '';
  const timestamp = parseTimestamp(value);
  if (!timestamp) return '';
  const diff = timestamp - Date.now();
  const abs = Math.abs(diff);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  let text: string;
  if (abs < minute) text = 'just now';
  else if (abs < hour) text = `${Math.round(abs / minute)}m`;
  else if (abs < day) text = `${Math.round(abs / hour)}h`;
  else if (abs < 30 * day) text = `${Math.round(abs / day)}d`;
  else return formatDateOnly(value);
  if (text === 'just now') return text;
  return diff > 0 ? `in ${text}` : `${text} ago`;
}

export function formatNumber(value: number): string {
  return Number.isFinite(value) ? value.toLocaleString() : '0';
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return `${formatNumber(count)} ${count === 1 ? singular : plural ?? `${singular}s`}`;
}

export function formatPhone(number: string): string {
  const raw = (number ?? '').trim();
  if (!raw) return '—';
  const hasPlus = raw.startsWith('+');
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length < 9) return raw;
  const grouped = digits.replace(/(\d{3})(?=\d)/g, '$1 ').trim();
  return `${hasPlus ? '+' : ''}${grouped}`;
}

export function formatBirthday(value: string | null): string {
  if (!value) return '—';
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function birthdayMonthDay(value: string | null): string {
  if (!value) return '';
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function resolveMediaUrl(url: string): string {
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  const base = API_BASE.replace(/\/$/, '');
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function externalHref(value: string): string {
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

export function displayLink(value: string): string {
  return value.replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

export function weekdayName(index: number | null | undefined): string {
  const idx = Number.isInteger(index) ? (index as number) : 0;
  return WEEKDAYS[Math.min(6, Math.max(0, idx))] ?? WEEKDAYS[0];
}

export function repeatSummary(campaign: Campaign): string {
  if (!campaign.repeatPost) return 'Runs once';
  const time = campaign.repeat_time || (campaign.scheduled_time ? campaign.scheduled_time.slice(11, 16) : '09:00');
  if (campaign.frequency === 'weekly') return `Weekly on ${weekdayName(campaign.repeat_day)} at ${time}`;
  if (campaign.frequency === 'monthly') return `Monthly on day ${campaign.repeat_day ?? 1} at ${time}`;
  return `Daily at ${time}`;
}

export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    const ok = document.execCommand('copy');
    if (!ok) throw new Error('Copy command failed');
  } finally {
    area.remove();
  }
}

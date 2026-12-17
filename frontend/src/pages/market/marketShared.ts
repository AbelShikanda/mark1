export type MarketTab = 'reports' | 'review' | 'unclassified' | 'vault';

export type ReportRow = {
  id: number;
  title: string;
  period_start: string;
  period_end: string;
  generated_at: string;
  trigger: string;
};

export type ReportProductStat = {
  id: number;
  name: string;
  posts: number;
  replies: number;
};

export type ReportGroupStat = {
  id: number;
  name: string;
  posts: number;
  replies: number;
};

export type ReportBody = {
  period?: { from?: string; to?: string };
  scope_campaign_id?: number | null;
  summary?: Record<string, number>;
  intents?: Record<string, number>;
  sentiments?: Record<string, number>;
  top_keywords?: Array<[string, number]>;
  top_questions?: Array<[string, number]>;
  group_stats?: ReportGroupStat[];
  product_stats?: Record<string, ReportProductStat>;
  best_hour?: number | null;
  best_weekday?: string | null;
  best_hour_replies?: Record<string, number>;
  best_weekday_replies?: Record<string, number>;
  spam?: { flagged?: number };
};

export type ReportDetail = ReportRow & {
  body: ReportBody;
  summary_md?: string | null;
};

export type ReviewRow = {
  id: number;
  group_id: number | null;
  group_name: string | null;
  sender: string;
  text: string;
  captured_at: string;
  intent: string;
  sentiment: string;
  topics?: string | null;
};

export type VaultRow = {
  id: number;
  normalized_link: string;
  source: string | null;
  group_id?: number | null;
  group_name: string | null;
  first_seen: string;
  last_seen: string;
  seen_count: number;
};

export type CampaignOption = { id: number; name: string };

export type ReviewAction = 'spam' | 'clean' | 'keep';

export const INTENTS = [
  'price',
  'availability',
  'order',
  'location',
  'delivery',
  'complaint',
  'compliment',
  'greeting',
  'other',
] as const;

export type IntentValue = (typeof INTENTS)[number];

export const INTENT_META: Record<
  IntentValue,
  { label: string; icon: string; chip: string; dot: string }
> = {
  price: {
    label: 'Price',
    icon: 'tag',
    chip: 'border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300 dark:hover:bg-blue-500/20',
    dot: 'bg-blue-500',
  },
  availability: {
    label: 'Availability',
    icon: 'check',
    chip: 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20',
    dot: 'bg-emerald-500',
  },
  order: {
    label: 'Order',
    icon: 'package',
    chip: 'border-purple-300 bg-purple-50 text-purple-700 hover:bg-purple-100 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300 dark:hover:bg-purple-500/20',
    dot: 'bg-purple-500',
  },
  location: {
    label: 'Location',
    icon: 'target',
    chip: 'border-sky-300 bg-sky-50 text-sky-700 hover:bg-sky-100 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-300 dark:hover:bg-sky-500/20',
    dot: 'bg-sky-500',
  },
  delivery: {
    label: 'Delivery',
    icon: 'send',
    chip: 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20',
    dot: 'bg-amber-500',
  },
  complaint: {
    label: 'Complaint',
    icon: 'alert',
    chip: 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20',
    dot: 'bg-red-500',
  },
  compliment: {
    label: 'Compliment',
    icon: 'checkCircle',
    chip: 'border-pink-300 bg-pink-50 text-pink-700 hover:bg-pink-100 dark:border-pink-500/25 dark:bg-pink-500/10 dark:text-pink-300 dark:hover:bg-pink-500/20',
    dot: 'bg-pink-500',
  },
  greeting: {
    label: 'Greeting',
    icon: 'messageCircle',
    chip: 'border-teal-300 bg-teal-50 text-teal-700 hover:bg-teal-100 dark:border-teal-500/25 dark:bg-teal-500/10 dark:text-teal-300 dark:hover:bg-teal-500/20',
    dot: 'bg-teal-500',
  },
  other: {
    label: 'Other',
    icon: 'layers',
    chip: 'border-slate-300 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-500/30 dark:bg-slate-500/10 dark:text-slate-300 dark:hover:bg-slate-500/20',
    dot: 'bg-slate-400',
  },
};

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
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
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function parseTimestamp(value?: string | null): number {
  if (!value) return 0;
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const t = new Date(normalized).getTime();
  return Number.isNaN(t) ? 0 : t;
}

export function triggerLabel(trigger: string): string {
  const normalized = (trigger || 'manual').toLowerCase();
  if (normalized === 'manual') return 'Manual';
  if (normalized === 'weekly') return 'Automatic · Weekly';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function triggerChip(trigger: string): string {
  const normalized = (trigger || 'manual').toLowerCase();
  if (normalized === 'manual') {
    return 'border-purple-300 bg-purple-50 text-purple-700 dark:border-accent/35 dark:bg-accent/10 dark:text-accent-pale';
  }
  if (normalized === 'weekly') {
    return 'border-cyan-300 bg-cyan-50 text-cyan-700 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300';
  }
  return 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-500/30 dark:bg-slate-500/10 dark:text-slate-300';
}

export function normalizedGroup(row: { group_id?: number | null; group_name?: string | null }): string {
  if (row.group_name) return row.group_name;
  if (row.group_id !== null && row.group_id !== undefined) return `Group #${row.group_id}`;
  return 'Unknown group';
}

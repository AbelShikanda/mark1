/** Shared workspace/account types for the scope switcher and Accounts page. */

export type PlatformCapabilities = {
  platform: string;
  label: string;
  badge: string;
  auth_modes: string[];
  supports_media: boolean;
  supports_links: boolean;
  supports_text: boolean;
  requires_target: boolean;
  max_caption_chars: number | null;
  notes: string;
};

export type AccountInfo = {
  id: number;
  workspace_id: number;
  platform: string;
  label: string;
  auth_mode: string;
  credentials_ref: string | null;
  session_dir: string | null;
  is_demo: boolean;
  platform_label?: string;
  platform_badge?: string;
  capabilities?: PlatformCapabilities;
  connection_state?: string | null;
  connection_message?: string | null;
  connection_updated_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type WorkspaceInfo = {
  id: number;
  name: string;
  slug?: string | null;
  account_count: number;
  created_at?: string | null;
  updated_at?: string | null;
};

export type ScopeInfo = {
  workspace_id: number;
  account_id: number;
  workspace_name: string;
  account_label: string;
  platform: string;
  auth_mode: string;
  session_dir: string | null;
  is_demo: boolean;
  accounts: AccountInfo[];
  workspaces: WorkspaceInfo[];
};

export type PlatformTargetInfo = {
  id: number;
  workspace_id: number;
  account_id: number;
  platform: string;
  name: string;
  external_id: string | null;
  kind: string;
  is_active: boolean;
  created_at?: string | null;
};

export type WorkspaceTemplateInfo = {
  id: number;
  workspace_id: number;
  kind: 'product' | 'campaign';
  name: string;
  created_at?: string | null;
  updated_at?: string | null;
};

export const PLATFORM_ORDER = ['whatsapp', 'instagram', 'facebook', 'linkedin', 'x'] as const;

export const PLATFORM_LABELS: Record<string, string> = {
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
  x: 'X',
};

export const PLATFORM_BADGES: Record<string, string> = {
  whatsapp: 'WA',
  instagram: 'IG',
  facebook: 'FB',
  linkedin: 'IN',
  x: 'X',
};

const PLATFORM_STYLES: Record<string, string> = {
  whatsapp: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  instagram: 'bg-pink-100 text-pink-800 dark:bg-pink-950/60 dark:text-pink-300',
  facebook: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  linkedin: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  x: 'bg-slate-200 text-slate-800 dark:bg-surface-3 dark:text-neutral-200',
};

export function platformBadgeClass(platform: string): string {
  return PLATFORM_STYLES[platform] ?? PLATFORM_STYLES.whatsapp;
}

export function platformLabel(platform: string): string {
  return PLATFORM_LABELS[platform] ?? platform;
}

export function isPlatform(value: string): boolean {
  return (PLATFORM_ORDER as readonly string[]).includes(value);
}

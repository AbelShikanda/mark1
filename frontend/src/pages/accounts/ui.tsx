import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

/* ──────────────────────────────────────────────────────────────────────────
 * Shared visual tokens for the Workspaces & Accounts command centre.
 * Light mode keeps a clean slate look; dark mode uses the premium #080B14 /
 * #0D1220 / #11182A stack with restrained purple lighting.
 * ────────────────────────────────────────────────────────────────────────── */

export const SURFACE =
  'rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-line/[0.13] dark:bg-surface-1 dark:shadow-[0_24px_60px_-36px_rgba(0,0,0,0.95)]';
export const ELEVATED =
  'rounded-xl border border-slate-200 bg-white dark:border-line/[0.13] dark:bg-surface-2';
export const NESTED =
  'rounded-xl border border-slate-200 bg-slate-50 dark:border-line/[0.1] dark:bg-surface-3';
export const INPUT =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25 dark:border-line/[0.16] dark:bg-surface-2 dark:text-ink-strong dark:placeholder:text-ink-muted';
export const PRIMARY_BTN =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-accent to-accent-strong px-4 py-2 text-sm font-semibold text-white shadow-[0_10px_30px_-12px_rgb(var(--accent-rgb)/0.9)] transition hover:brightness-110 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-surface-0';
export const SECONDARY_BTN =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-line/[0.16] dark:bg-surface-2 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong';
export const GHOST_BTN =
  'inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong';
export const DANGER_BTN =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-500 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:cursor-not-allowed disabled:opacity-50';
export const TEXT_PRIMARY = 'text-slate-900 dark:text-ink-strong';
export const TEXT_SECONDARY = 'text-slate-600 dark:text-ink-secondary';
export const TEXT_MUTED = 'text-slate-500 dark:text-ink-muted';
export const ICON_BTN =
  'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/* ──────────────────────────────────────────────────────────────────────────
 * Icons (inline SVG, currentColor, no extra dependency).
 * ────────────────────────────────────────────────────────────────────────── */

export type IconName =
  | 'whatsapp'
  | 'instagram'
  | 'facebook'
  | 'linkedin'
  | 'x'
  | 'building'
  | 'plus'
  | 'search'
  | 'sliders'
  | 'more'
  | 'chevronDown'
  | 'edit'
  | 'trash'
  | 'swap'
  | 'eye'
  | 'target'
  | 'layers'
  | 'check'
  | 'alert'
  | 'wifi'
  | 'wifiOff'
  | 'clock'
  | 'arrowRight'
  | 'close'
  | 'package'
  | 'megaphone'
  | 'shield'
  | 'loader'
  | 'info'
  | 'fileText'
  | 'shieldAlert'
  | 'messageQuestion'
  | 'link'
  | 'copy'
  | 'refresh'
  | 'download'
  | 'chevronLeft'
  | 'chevronRight'
  | 'chevronUp'
  | 'externalLink'
  | 'settings'
  | 'send'
  | 'messageCircle'
  | 'barChart'
  | 'pieChart'
  | 'helpCircle'
  | 'activity'
  | 'checkCircle'
  | 'xCircle'
  | 'arrowUpDown'
  | 'tag'
  | 'phone'
  | 'calendar'
  | 'mapPin'
  | 'image'
  | 'upload'
  | 'play'
  | 'stop'
  | 'users'
  | 'user'
  | 'repeat'
  | 'folder'
  | 'filter'
  | 'grid'
  | 'list'
  | 'zap'
  | 'arrowUp'
  | 'arrowDown'
  | 'bell'
  | 'smartphone'
  | 'monitor'
  | 'install'
  | 'share';

const ICON_PATHS: Record<IconName, ReactNode> = {
  whatsapp: (
    <>
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      <path d="M9.2 8.8c.2-.4.5-.5.8-.5h.5c.2 0 .4.1.5.5l.7 1.7c.1.2.1.4-.1.6l-.5.6c-.2.2-.2.4-.1.6.5.9 1.2 1.6 2.1 2.1.2.1.4.1.6-.1l.6-.5c.2-.2.4-.2.6-.1l1.7.7c.4.1.5.3.5.5v.5c0 .3-.1.6-.5.8-.4.2-.9.3-1.4.2-2.6-.4-4.8-2.6-5.2-5.2-.1-.5 0-1 .2-1.4z" />
    </>
  ),
  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  facebook: <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />,
  linkedin: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7" />
    </>
  ),
  x: <path d="M4 4l16 16M20 4L4 20" />,
  building: (
    <>
      <path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M15 9h3a2 2 0 0 1 2 2v10" />
      <path d="M9 7h2M9 11h2M9 15h2" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </>
  ),
  sliders: <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4" />,
  more: (
    <>
      <circle cx="5" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="19" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  chevronDown: <path d="M6 9l6 6 6-6" />,
  edit: (
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
    </>
  ),
  trash: (
    <>
      <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  swap: <path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" />,
  eye: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  layers: (
    <>
      <path d="M12 2l9 5-9 5-9-5 9-5z" />
      <path d="M3 12l9 5 9-5M3 17l9 5 9-5" />
    </>
  ),
  check: <path d="M20 6L9 17l-5-5" />,
  alert: (
    <>
      <path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
      <path d="M12 9v4M12 17h.01" />
    </>
  ),
  wifi: (
    <>
      <path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01" />
    </>
  ),
  wifiOff: (
    <>
      <path d="M2 2l20 20M8.5 16a5 5 0 0 1 7 0M5 12.5a10 10 0 0 1 4-2.4M15 10.1a10 10 0 0 1 4 2.4M12 19.5h.01" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  arrowRight: <path d="M5 12h14M13 6l6 6-6 6" />,
  close: <path d="M18 6L6 18M6 6l12 12" />,
  package: (
    <>
      <path d="M21 8l-9-5-9 5v8l9 5 9-5z" />
      <path d="M3.3 7.5L12 12l8.7-4.5M12 12v10" />
    </>
  ),
  megaphone: (
    <>
      <path d="M3 11v2a1 1 0 0 0 1 1h2l6 4V6L6 10H4a1 1 0 0 0-1 1z" />
      <path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12" />
    </>
  ),
  shield: (
    <>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="M9 12l2 2 4-4" />
    </>
  ),
  loader: <path d="M21 12a9 9 0 1 1-6.2-8.6" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  fileText: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6M9 13h6M9 17h6M9 9h1" />
    </>
  ),
  shieldAlert: (
    <>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="M12 8v4M12 16h.01" />
    </>
  ),
  messageQuestion: (
    <>
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      <path d="M9.6 9a2.4 2.4 0 1 1 4.4 1.4c-.6.8-2 1.2-2 2.6M12 16.5h.01" />
    </>
  ),
  link: (
    <>
      <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
      <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </>
  ),
  refresh: (
    <>
      <path d="M21 12a9 9 0 0 0-15.5-6.3L3 8M3 3v5h5" />
      <path d="M3 12a9 9 0 0 0 15.5 6.3L21 16M21 21v-5h-5" />
    </>
  ),
  download: (
    <>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="M7 10l5 5 5-5M12 15V3" />
    </>
  ),
  chevronLeft: <path d="M15 18l-6-6 6-6" />,
  chevronRight: <path d="M9 18l6-6-6-6" />,
  chevronUp: <path d="M18 15l-6-6-6 6" />,
  externalLink: (
    <>
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <path d="M15 3h6v6M10 14L21 3" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </>
  ),
  send: <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" />,
  messageCircle: <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />,
  barChart: <path d="M3 3v18h18M8 17V9M13 17V5M18 17v-6" />,
  pieChart: (
    <>
      <path d="M21.2 15.9A10 10 0 1 1 8.1 2.8" />
      <path d="M22 12A10 10 0 0 0 12 2v10z" />
    </>
  ),
  helpCircle: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01" />
    </>
  ),
  activity: <path d="M22 12h-4l-3 9L9 3l-3 9H2" />,
  checkCircle: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.5l2.3 2.3 4.7-5" />
    </>
  ),
  xCircle: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M15 9l-6 6M9 9l6 6" />
    </>
  ),
  arrowUpDown: <path d="M8 4v16M4 8l4-4 4 4M16 20V4M12 16l4 4 4-4" />,
  tag: (
    <>
      <path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z" />
      <circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.8 2.1z" />,
  calendar: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </>
  ),
  mapPin: (
    <>
      <path d="M21 10c0 7-9 12-9 12S3 17 3 10a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="M21 15l-5-5L5 21" />
    </>
  ),
  upload: (
    <>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="M17 8l-5-5-5 5M12 3v12" />
    </>
  ),
  play: <path d="M6 3l14 9-14 9z" />,
  stop: <rect x="5" y="5" width="14" height="14" rx="2" />,
  users: (
    <>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
    </>
  ),
  user: (
    <>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </>
  ),
  repeat: <path d="M17 2l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3" />,
  folder: <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />,
  filter: <path d="M22 3H2l8 9.5V19l4 2v-8.5z" />,
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  list: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  zap: <path d="M13 2L3 14h9l-1 8 10-12h-9z" />,
  arrowUp: <path d="M12 19V5M5 12l7-7 7 7" />,
  arrowDown: <path d="M12 5v14M19 12l-7 7-7-7" />,
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </>
  ),
  smartphone: (
    <>
      <rect x="6" y="2" width="12" height="20" rx="2.5" />
      <path d="M11 18h2" />
    </>
  ),
  monitor: (
    <>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  install: (
    <>
      <path d="M12 3v12M7 10l5 5 5-5" />
      <path d="M5 21h14" />
    </>
  ),
  share: (
    <>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="M8.6 10.7l6.8-3.4M8.6 13.3l6.8 3.4" />
    </>
  ),
};

export function Icon({
  name,
  className = 'h-4 w-4',
  strokeWidth = 1.8,
}: {
  name: IconName;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <Icon name="loader" className={`animate-spin ${className}`} />;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Platform / auth / environment / connection metadata (all from real data).
 * ────────────────────────────────────────────────────────────────────────── */

export type PlatformVariant = {
  icon: IconName;
  gradient: string;
  chip: string;
  accentText: string;
  avatar: string;
};

const PLATFORM_VARIANTS: Record<string, PlatformVariant> = {
  whatsapp: {
    icon: 'whatsapp',
    gradient: 'from-emerald-500/25 to-emerald-400/5',
    chip: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    accentText: 'text-emerald-600 dark:text-emerald-400',
    avatar: 'from-emerald-500 to-teal-600',
  },
  instagram: {
    icon: 'instagram',
    gradient: 'from-pink-500/25 to-fuchsia-400/5',
    chip: 'border-pink-300 bg-pink-50 text-pink-700 dark:border-pink-500/25 dark:bg-pink-500/10 dark:text-pink-300',
    accentText: 'text-pink-600 dark:text-pink-400',
    avatar: 'from-pink-500 via-fuchsia-500 to-orange-400',
  },
  facebook: {
    icon: 'facebook',
    gradient: 'from-blue-500/25 to-sky-400/5',
    chip: 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
    accentText: 'text-blue-600 dark:text-blue-400',
    avatar: 'from-blue-500 to-blue-700',
  },
  linkedin: {
    icon: 'linkedin',
    gradient: 'from-sky-500/25 to-cyan-400/5',
    chip: 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-300',
    accentText: 'text-sky-600 dark:text-sky-400',
    avatar: 'from-sky-500 to-cyan-700',
  },
  x: {
    icon: 'x',
    gradient: 'from-slate-500/25 to-slate-400/5',
    chip: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/10 dark:text-slate-200',
    accentText: 'text-slate-600 dark:text-slate-300',
    avatar: 'from-slate-600 to-slate-900',
  },
};

const FALLBACK_PLATFORM: PlatformVariant = {
  icon: 'layers',
  gradient: 'from-purple-500/25 to-indigo-400/5',
  chip: 'border-purple-300 bg-purple-50 text-purple-700 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300',
  accentText: 'text-purple-600 dark:text-purple-400',
  avatar: 'from-purple-500 to-indigo-600',
};

export function platformVariant(platform: string): PlatformVariant {
  return PLATFORM_VARIANTS[platform] ?? FALLBACK_PLATFORM;
}

export function PlatformAvatar({
  platform,
  size = 'md',
}: {
  platform: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const v = platformVariant(platform);
  const cls =
    size === 'sm' ? 'h-6 w-6 rounded-md' : size === 'lg' ? 'h-11 w-11 rounded-xl' : 'h-8 w-8 rounded-lg';
  const iconCls = size === 'sm' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-5 w-5' : 'h-4 w-4';
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center justify-center bg-gradient-to-br text-white shadow-sm ring-1 ring-white/10',
        v.avatar,
        cls,
      )}
    >
      <Icon name={v.icon} className={iconCls} strokeWidth={2} />
    </span>
  );
}

export function PlatformBadge({ platform, label }: { platform: string; label?: string }) {
  const v = platformVariant(platform);
  const name = label ?? platform.charAt(0).toUpperCase() + platform.slice(1);
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold',
        v.chip,
      )}
    >
      <Icon name={v.icon} className="h-3.5 w-3.5" />
      {name}
    </span>
  );
}

export function AuthModeBadge({ mode }: { mode: string }) {
  const normalized = (mode || 'mock').toLowerCase();
  const styles: Record<string, string> = {
    mock: 'border-purple-300 bg-purple-50 text-purple-700 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300',
    qr: 'border-cyan-300 bg-cyan-50 text-cyan-700 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300',
    oauth:
      'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/25 dark:bg-indigo-500/10 dark:text-indigo-300',
  };
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide',
        styles[normalized] ??
          'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300',
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden />
      {normalized}
    </span>
  );
}

export function EnvironmentBadge({ isDemo }: { isDemo: boolean }) {
  return isDemo ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
      <Icon name="shield" className="h-3.5 w-3.5" />
      DEMO
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
      LIVE
    </span>
  );
}

export type ConnectionKind = 'connected' | 'disconnected' | 'pending' | 'error' | 'unknown';

export type ConnectionMeta = {
  kind: ConnectionKind;
  label: string;
  description: string;
  dot: string;
  text: string;
  chip: string;
  pulse?: boolean;
};

export function connectionInfo(state?: string | null, isDemo?: boolean): ConnectionMeta {
  const raw = (state || 'unknown').toLowerCase();
  if (raw === 'connected') {
    return {
      kind: 'connected',
      label: 'Connected',
      description: 'The backend reports an active session for this account.',
      dot: 'bg-emerald-500',
      text: 'text-emerald-700 dark:text-emerald-300',
      chip: 'border-emerald-300 bg-emerald-50 dark:border-emerald-500/25 dark:bg-emerald-500/10',
      pulse: true,
    };
  }
  if (raw === 'disconnected') {
    return {
      kind: 'disconnected',
      label: 'Disconnected',
      description: 'The backend reports no active connection for this account.',
      dot: 'bg-rose-500',
      text: 'text-rose-700 dark:text-rose-300',
      chip: 'border-rose-300 bg-rose-50 dark:border-rose-500/25 dark:bg-rose-500/10',
    };
  }
  if (['waiting_qr', 'waiting_login', 'launching', 'loading', 'reconnecting', 'expired'].includes(raw)) {
    return {
      kind: 'pending',
      label: raw === 'expired' ? 'Expired' : 'Pending',
      description:
        raw === 'reconnecting'
          ? 'The browser session is reconnecting.'
          : raw === 'expired'
            ? 'The saved session has expired and needs attention.'
            : 'Waiting for login, QR scan or browser startup.',
      dot: 'bg-amber-500',
      text: 'text-amber-700 dark:text-amber-300',
      chip: 'border-amber-300 bg-amber-50 dark:border-amber-500/25 dark:bg-amber-500/10',
      pulse: true,
    };
  }
  if (raw === 'error') {
    return {
      kind: 'error',
      label: 'Connection error',
      description: 'The backend reported an error for this account connection.',
      dot: 'bg-red-500',
      text: 'text-red-700 dark:text-red-300',
      chip: 'border-red-300 bg-red-50 dark:border-red-500/25 dark:bg-red-500/10',
    };
  }
  if (raw === 'stopped') {
    return {
      kind: 'unknown',
      label: 'Stopped',
      description: 'No browser session is currently running for this account.',
      dot: 'bg-slate-400',
      text: 'text-slate-600 dark:text-slate-400',
      chip: 'border-slate-300 bg-slate-100 dark:border-slate-600/40 dark:bg-slate-500/10',
    };
  }
  return {
    kind: 'unknown',
    label: isDemo ? 'Not configured' : 'Status unavailable',
    description: isDemo
      ? 'Demo accounts run offline through the mock adapter, so no live connection is tracked.'
      : 'The backend has not recorded a connection state for this account yet.',
    dot: 'bg-slate-400',
    text: 'text-slate-600 dark:text-ink-secondary',
    chip: 'border-slate-300 bg-slate-100 dark:border-slate-600/40 dark:bg-slate-500/10',
  };
}

export function ConnectionStatusBadge({
  state,
  isDemo,
  size = 'sm',
}: {
  state?: string | null;
  isDemo?: boolean;
  size?: 'sm' | 'md';
}) {
  const meta = connectionInfo(state, isDemo);
  return (
    <span
      title={meta.description}
      className={cx(
        'inline-flex items-center gap-2 rounded-full border font-medium',
        meta.chip,
        meta.text,
        size === 'md' ? 'px-3 py-1.5 text-sm' : 'px-2.5 py-1 text-xs',
      )}
    >
      <span className="relative inline-flex h-2 w-2" aria-hidden>
        {meta.pulse && <span className={cx('absolute inline-flex h-full w-full animate-ping rounded-full opacity-60', meta.dot)} />}
        <span className={cx('relative inline-flex h-2 w-2 rounded-full', meta.dot)} />
      </span>
      {meta.label}
    </span>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Formatting helpers
 * ────────────────────────────────────────────────────────────────────────── */

export function formatDate(value?: string | null): string {
  if (!value) return '—';
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/* ──────────────────────────────────────────────────────────────────────────
 * Layout primitives
 * ────────────────────────────────────────────────────────────────────────── */

export function SectionHeader({
  id,
  title,
  description,
  count,
  children,
}: {
  id?: string;
  title: string;
  description?: string;
  count?: number;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={id} className={cx('text-lg font-semibold tracking-tight sm:text-xl', TEXT_PRIMARY)}>{title}</h2>
          {typeof count === 'number' && (
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:border-line/[0.16] dark:bg-surface-3 dark:text-ink-secondary">
              {count}
            </span>
          )}
        </div>
        {description && <p className={cx('mt-1 max-w-2xl text-sm', TEXT_MUTED)}>{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cx(
        'animate-pulse rounded-lg bg-slate-200/80 dark:bg-surface-3',
        className,
      )}
    />
  );
}

export function TableSkeleton({ rows = 4, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className={cx(SURFACE, 'overflow-hidden')} role="status" aria-label="Loading">
      <div className="flex items-center gap-4 border-b border-slate-200 px-4 py-3 dark:border-line/[0.1]">
        {Array.from({ length: columns }).map((_, i) => (
          <Skeleton key={i} className="h-3 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          className="flex items-center gap-4 border-b border-slate-100 px-4 py-4 last:border-0 dark:border-line/[0.06]"
        >
          {Array.from({ length: columns }).map((_, c) => (
            <Skeleton key={c} className={cx('h-4 flex-1', c === 0 && 'max-w-[180px]')} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-500 dark:border-line/[0.14] dark:bg-surface-2 dark:text-accent-soft">
        <Icon name={icon} className="h-5 w-5" />
      </div>
      <div>
        <p className={cx('text-sm font-semibold', TEXT_PRIMARY)}>{title}</p>
        {description && <p className={cx('mx-auto mt-1 max-w-md text-sm', TEXT_MUTED)}>{description}</p>}
      </div>
      {action}
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Modal (accessible, portal, focus trap, Escape to close)
 * ────────────────────────────────────────────────────────────────────────── */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  busy = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  busy?: boolean;
}) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const lastFocused = useRef<HTMLElement | null>(null);
  // Keep latest callbacks in refs so typing inside a modal (which re-renders
  // the parent) never tears down and re-runs the focus trap effect.
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);
  onCloseRef.current = onClose;
  busyRef.current = busy;

  useEffect(() => {
    if (!open) return;
    lastFocused.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const target =
        panel.querySelector<HTMLElement>('[data-autofocus]') ??
        panel.querySelector<HTMLElement>('input, select, textarea, button:not([disabled])');
      (target ?? panel).focus();
    }, 20);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busyRef.current) {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      lastFocused.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const width = size === 'sm' ? 'max-w-md' : size === 'xl' ? 'max-w-4xl' : size === 'lg' ? 'max-w-2xl' : 'max-w-lg';

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close dialog"
        tabIndex={-1}
        onClick={() => !busy && onClose()}
        className="acct-fade-in absolute inset-0 cursor-default bg-slate-950/70 backdrop-blur-sm"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cx(
          'acct-modal-in relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl outline-none dark:border-line/[0.16] dark:bg-surface-1 sm:rounded-2xl',
          width,
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-line/[0.1]">
          <div className="min-w-0">
            <h3 id={titleId} className={cx('text-base font-semibold', TEXT_PRIMARY)}>
              {title}
            </h3>
            {description && (
              <p id={descId} className={cx('mt-1 text-sm', TEXT_MUTED)}>
                {description}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} disabled={busy} className={ICON_BTN} aria-label="Close">
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-line/[0.1] dark:bg-surface-2/60">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  loading = false,
  onConfirm,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      busy={loading}
      footer={
        <>
          <button type="button" className={SECONDARY_BTN} onClick={onClose} disabled={loading}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={tone === 'danger' ? DANGER_BTN : PRIMARY_BTN}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading && <Spinner />}
            {loading ? 'Working…' : confirmLabel}
          </button>
        </>
      }
    >
      {children}
    </Modal>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Contextual action menu (portal + fixed positioning, no clipping)
 * ────────────────────────────────────────────────────────────────────────── */

export type MenuAction = {
  label: string;
  icon?: IconName;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  hint?: string;
  loading?: boolean;
};

export function ActionMenu({
  items,
  label = 'More actions',
  trigger,
  triggerClassName,
}: {
  items: MenuAction[];
  label?: string;
  trigger?: ReactNode;
  triggerClassName?: string;
}) {
  const [position, setPosition] = useState<{ top: number; right: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = () => setPosition(null);

  const openMenu = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const estimatedHeight = Math.min(320, items.length * 40 + 16);
    const top = Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - estimatedHeight - 8));
    setPosition({ top, right: Math.max(8, window.innerWidth - rect.right) });
  };

  useEffect(() => {
    if (!position) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        buttonRef.current?.focus();
      }
    };
    const onScroll = () => close();
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScroll);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [position]);

  useEffect(() => {
    if (!position) return;
    const first = menuRef.current?.querySelector<HTMLButtonElement>('button:not([disabled])');
    first?.focus();
  }, [position]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={position !== null}
        onClick={() => (position ? close() : openMenu())}
        className={triggerClassName ?? ICON_BTN}
      >
        {trigger ?? <Icon name="more" className="h-4 w-4" />}
      </button>
      {position &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[75]" onClick={close} aria-hidden />
            <div
              ref={menuRef}
              role="menu"
              aria-label={label}
              className="acct-menu-in fixed z-[80] w-56 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl dark:border-line/[0.18] dark:bg-surface-2"
              style={{ top: position.top, right: position.right }}
            >
              {items.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled || item.loading}
                  title={item.hint}
                  onClick={() => {
                    if (item.disabled || item.loading) return;
                    close();
                    item.onClick();
                  }}
                  className={cx(
                    'flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-40',
                    item.danger
                      ? 'text-red-600 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-500/10'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-ink-strong dark:hover:bg-surface-3',
                  )}
                >
                  {item.loading ? (
                    <Spinner className="mt-0.5 h-4 w-4" />
                  ) : item.icon ? (
                    <Icon name={item.icon} className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : null}
                  <span className="min-w-0">
                    <span className="block">{item.label}</span>
                    {item.hint && (
                      <span className={cx('mt-0.5 block text-xs', TEXT_MUTED)}>{item.hint}</span>
                    )}
                  </span>
                </button>
              ))}
            </div>
          </>,
          document.body,
        )}
    </>
  );
}

export function InlineBanner({
  tone,
  message,
  onDismiss,
}: {
  tone: 'error' | 'success' | 'info';
  message: string;
  onDismiss?: () => void;
}) {
  const styles =
    tone === 'error'
      ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-200'
      : tone === 'success'
        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-200'
        : 'border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-200';
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      className={cx('flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm', styles)}
    >
      <span className="flex items-start gap-2">
        <Icon name={tone === 'error' ? 'alert' : tone === 'success' ? 'check' : 'info'} className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{message}</span>
      </span>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="shrink-0 text-xs font-semibold hover:underline">
          Dismiss
        </button>
      )}
    </div>
  );
}

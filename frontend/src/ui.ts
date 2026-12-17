/** Shared semantic class presets backed by the application theme variables.
 *
 * Colours resolve through CSS variables (see index.css), so every preset works
 * across all dark variations and the soft light theme without per-theme forks.
 */

export const APP_SHELL = 'flex h-screen w-full overflow-hidden bg-surface-0 text-ink-strong';

// Z layering scale (literal Tailwind values; keep in sync with Z below).
export const Z = {
  BASE: 0,
  TABLE_FILTER: 10,
  TABLE_HEAD: 20,
  STICKY_BAR: 20,
  OVERLAY: 30,
  MODAL: 40,
} as const;

// Page width policy: main is the only page-content scroll container; inner
// page content is capped at a generous measure and centred on ultra-wide screens.
export const PAGE = 'mx-auto w-full max-w-[1800px]';
export const MAIN =
  'h-screen min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain bg-surface-0 p-4 pt-16 sm:p-6 sm:pt-16 md:pt-6';

// Cards / surfaces
export const CARD = 'rounded-md border border-slate-200 bg-white shadow-sm dark:border-line-strong dark:bg-surface-1 dark:shadow-none';
export const CARD_PAD = `${CARD} p-4`;
export const PANEL = 'rounded-md border border-slate-200 bg-white dark:border-line-strong dark:bg-surface-1';
export const SUBPANEL = 'rounded-md border border-slate-200 bg-slate-50 dark:border-line-strong dark:bg-surface-2';
// Elevation lift for hoverable rows / interactive rows inside panels.
export const ELEVATE = 'transition-colors hover:border-slate-300 dark:hover:border-line-strong';

// Inputs
export const INPUT =
  'rounded-md border border-slate-300 bg-white p-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-accent focus:outline-none dark:border-line-strong dark:bg-surface-2 dark:text-ink-strong dark:placeholder:text-ink-muted';

export const BTN_PRIMARY =
  'rounded-md bg-accent px-4 py-2 text-white hover:bg-accent-strong disabled:opacity-50 dark:bg-accent dark:text-white dark:hover:bg-accent-strong';

export const BTN_SECONDARY =
  'rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-line-strong dark:text-ink-secondary dark:hover:bg-surface-3';

// Ghost/action buttons used in table rows and toolbars (replaces inline copies).
export const ACTION_BTN =
  'rounded-md border border-indigo-300 px-2 py-1 text-xs text-indigo-700 hover:bg-indigo-50 disabled:opacity-40 dark:border-accent/30 dark:text-accent-soft dark:hover:bg-accent/10';
// Neutral shell for callers that inject their own border/text/hover hues.
export const ACTION_BTN_NEUTRAL = 'rounded-md border px-2 py-1 text-xs disabled:opacity-40';

// Semantic text tones
export const MUTED = 'text-slate-500 dark:text-ink-muted';
export const SUBTLE = 'text-slate-400 dark:text-ink-subtle';
export const FG = 'text-slate-800 dark:text-ink-strong';

// Table surfaces (sticky layers; keep Z values in sync)
export const TABLE_WRAP =
  'w-full overflow-auto rounded-md border border-slate-200 bg-white dark:border-line-strong dark:bg-surface-1';

export const TABLE = 'w-full border-collapse';
export const THEAD_ROW =
  'text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-surface-2 dark:text-ink-muted';
export const TH = 'sticky top-0 z-20 border-b border-slate-200 bg-slate-100 p-3 dark:border-line-strong dark:bg-surface-2';
export const FILTER_TH =
  'sticky top-10 z-10 border-b border-slate-200 bg-slate-50 p-2 align-top dark:border-line-strong dark:bg-surface-1';
export const ROW =
  'border-b border-slate-200 hover:bg-slate-50 dark:border-b-line-strong dark:hover:bg-surface-2';
export const TD = 'p-3';

export const FILTER_INPUT =
  'w-full min-w-[90px] rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-normal normal-case tracking-normal text-slate-700 placeholder:text-slate-400 focus:border-accent focus:outline-none dark:border-line-strong dark:bg-surface-2 dark:text-ink-strong dark:placeholder:text-ink-muted';

export const EMPTY_CELL = 'p-6 text-center text-slate-400 dark:text-ink-subtle';

// Notices
export const NOTICE_INFO =
  'rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200';
export const NOTICE_SUCCESS =
  'rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200';
export const NOTICE_ERROR =
  'rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200';

// Sidebar shell: the sidebar scrolls independently inside its own fixed column.
export const SIDEBAR =
  'h-screen max-h-screen flex-col overflow-y-auto overflow-x-hidden overscroll-contain border-r border-sidebar-border bg-sidebar-bg text-sidebar-text';
export const SIDEBAR_NAV_ITEM =
  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60';
export const SIDEBAR_NAV_ITEM_ACTIVE =
  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold bg-accent/15 text-sidebar-text ring-1 ring-inset ring-accent/35 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60';

// Dataflow (canvas) fallback tokens - plain hex for Canvas 2D. CanvasSection
// reads live values from the theme CSS variables and falls back to these.
export const DATAFLOW = {
  canvasBg: '#080B14',
  canvasGrid: '#17213A',
  nodeFill: '#11182A',
  nodeStroke: '#2A354C',
  nodeText: '#F8FAFC',
  nodeMuted: '#A1AFC4',
  edgeIdle: '#26324A',
  edgeActive: '#506486',
  healthy: '#34D399',
  warning: '#FBBF24',
  error: '#EF4444',
  info: '#818CF8',
  dot: '#A5B4FC',
  panelSurface: '#0D1220',
  panelBorder: '#2A354C',
  heading: '#F8FAFC',
  body: '#A1AFC4',
  code: '#718096',
} as const;

/** Dataflow: caps for the canvas renderer. */
export const DATAFLOW_CAPS = {
  MAX_NODES: 50,
  MAX_EDGES: 200,
  MAX_EVENTS: 500,
  SAMPLE_SECONDS: 60,
} as const;

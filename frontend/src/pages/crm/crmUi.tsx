import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  Icon,
  INPUT,
  Skeleton,
  SURFACE,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  cx,
  type IconName,
} from '../accounts/ui';
import { formatNumber } from './crmShared';

export type Accent = 'purple' | 'blue' | 'emerald' | 'amber' | 'cyan' | 'rose' | 'slate';

type AccentStyle = {
  iconTile: string;
  chip: string;
  blob: string;
  bar: string;
  glow: string;
  activeBorder: string;
};

const ACCENTS: Record<Accent, AccentStyle> = {
  purple: {
    iconTile:
      'bg-gradient-to-br from-accent to-accent-strong text-white shadow-[0_16px_40px_-16px_rgb(var(--accent-rgb)/0.95)]',
    chip: 'border-purple-200 bg-purple-50/80 text-purple-700 dark:border-accent/30 dark:bg-accent/10 dark:text-accent-pale',
    blob: 'bg-accent/20',
    bar: 'from-accent to-accent-soft',
    glow: 'bg-accent/10',
    activeBorder: 'border-accent/60 shadow-[0_16px_36px_-24px_rgb(var(--accent-rgb)/0.75)]',
  },
  blue: {
    iconTile:
      'bg-gradient-to-br from-blue-500 to-cyan-500 text-white shadow-[0_16px_40px_-16px_rgba(59,130,246,0.95)]',
    chip: 'border-blue-200 bg-blue-50/80 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300',
    blob: 'bg-blue-500/15',
    bar: 'from-blue-500 to-cyan-400',
    glow: 'bg-blue-500/10',
    activeBorder: 'border-blue-500/60 shadow-[0_16px_36px_-24px_rgba(59,130,246,0.7)]',
  },
  emerald: {
    iconTile:
      'bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-[0_16px_40px_-16px_rgba(16,185,129,0.95)]',
    chip: 'border-emerald-200 bg-emerald-50/80 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
    blob: 'bg-emerald-500/15',
    bar: 'from-emerald-500 to-teal-400',
    glow: 'bg-emerald-500/10',
    activeBorder: 'border-emerald-500/60 shadow-[0_16px_36px_-24px_rgba(16,185,129,0.7)]',
  },
  amber: {
    iconTile:
      'bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-[0_16px_40px_-16px_rgba(245,158,11,0.9)]',
    chip: 'border-amber-200 bg-amber-50/80 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
    blob: 'bg-amber-500/15',
    bar: 'from-amber-500 to-yellow-300',
    glow: 'bg-amber-500/10',
    activeBorder: 'border-amber-500/60 shadow-[0_16px_36px_-24px_rgba(245,158,11,0.65)]',
  },
  cyan: {
    iconTile:
      'bg-gradient-to-br from-cyan-500 to-sky-500 text-white shadow-[0_16px_40px_-16px_rgba(6,182,212,0.9)]',
    chip: 'border-cyan-200 bg-cyan-50/80 text-cyan-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300',
    blob: 'bg-cyan-500/15',
    bar: 'from-cyan-500 to-sky-300',
    glow: 'bg-cyan-500/10',
    activeBorder: 'border-cyan-500/60 shadow-[0_16px_36px_-24px_rgba(6,182,212,0.65)]',
  },
  rose: {
    iconTile:
      'bg-gradient-to-br from-rose-500 to-red-500 text-white shadow-[0_16px_40px_-16px_rgba(244,63,94,0.9)]',
    chip: 'border-rose-200 bg-rose-50/80 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300',
    blob: 'bg-rose-500/15',
    bar: 'from-rose-500 to-red-400',
    glow: 'bg-rose-500/10',
    activeBorder: 'border-rose-500/60 shadow-[0_16px_36px_-24px_rgba(244,63,94,0.65)]',
  },
  slate: {
    iconTile: 'bg-gradient-to-br from-slate-600 to-slate-800 text-white shadow-lg',
    chip: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/10 dark:text-slate-300',
    blob: 'bg-slate-500/10',
    bar: 'from-slate-500 to-slate-400',
    glow: 'bg-slate-500/10',
    activeBorder: 'border-slate-500/50 shadow-sm',
  },
};

/* ── Hero ────────────────────────────────────────────────────────────────── */

export function CrmHero({
  eyebrow,
  title,
  description,
  icon,
  accent = 'purple',
  badges,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  icon: IconName;
  accent?: Accent;
  badges?: ReactNode;
  actions?: ReactNode;
}) {
  const a = ACCENTS[accent];
  return (
    <header className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-line/[0.14] dark:bg-gradient-to-br dark:from-surface-3 dark:via-surface-1 dark:to-surface-0 sm:p-6">
      <div
        aria-hidden
        className={cx('pointer-events-none absolute -right-20 -top-28 h-72 w-72 rounded-full blur-3xl', a.blob)}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-cyan-400/10 blur-3xl"
      />
      <svg
        aria-hidden
        viewBox="0 0 420 200"
        className="pointer-events-none absolute right-0 top-0 hidden h-full w-[42%] opacity-60 lg:block"
        fill="none"
      >
        <defs>
          <linearGradient id={`crm-hero-${accent}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.05" />
            <stop offset="50%" stopColor="currentColor" stopOpacity="0.55" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.1" />
          </linearGradient>
        </defs>
        <g className="text-accent-soft" stroke={`url(#crm-hero-${accent})`} strokeWidth="1.2">
          <path d="M40 160C100 125 120 65 190 88s95-50 190-36" />
          <path d="M20 120C90 100 140 140 210 110s105 20 190-18" strokeOpacity="0.5" />
          <path d="M80 185C140 160 180 180 235 140s95-10 155-42" strokeOpacity="0.35" />
          {[40, 190, 380].map((x, i) => (
            <circle
              key={x}
              cx={x}
              cy={i === 1 ? 88 : i === 0 ? 160 : 52}
              r="4"
              fill="currentColor"
              fillOpacity="0.8"
              stroke="none"
            />
          ))}
          {[210, 300, 350].map((x, i) => (
            <circle
              key={x}
              cx={x}
              cy={i === 0 ? 110 : i === 1 ? 92 : 132}
              r="2.5"
              fill="currentColor"
              fillOpacity="0.7"
              stroke="none"
            />
          ))}
        </g>
      </svg>

      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <div className="relative shrink-0">
            <div aria-hidden className={cx('absolute inset-0 rounded-2xl blur-xl', a.blob)} />
            <div
              className={cx(
                'relative flex h-14 w-14 items-center justify-center rounded-2xl ring-1 ring-white/15',
                a.iconTile,
              )}
            >
              <Icon name={icon} className="h-7 w-7" strokeWidth={1.7} />
            </div>
          </div>
          <div className="min-w-0">
            <span
              className={cx(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em]',
                a.chip,
              )}
            >
              {eyebrow}
            </span>
            <h1 className={cx('mt-2 text-2xl font-bold tracking-tight sm:text-3xl', TEXT_PRIMARY)}>{title}</h1>
            <p className={cx('mt-2 max-w-2xl text-sm leading-relaxed', TEXT_SECONDARY)}>{description}</p>
            {badges && <div className="mt-4 flex flex-wrap items-center gap-2">{badges}</div>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 lg:justify-end">{actions}</div>}
      </div>
    </header>
  );
}

export function HeroPill({
  icon,
  label,
  value,
  accent = 'purple',
}: {
  icon: IconName;
  label: string;
  value: ReactNode;
  accent?: Accent;
}) {
  const a = ACCENTS[accent];
  return (
    <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs dark:border-line/[0.14] dark:bg-surface-2/80">
      <Icon name={icon} className={cx('h-4 w-4', accent === 'slate' ? 'text-slate-500 dark:text-slate-300' : a.chip.split(' ').slice(-1)[0])} />
      <span className={TEXT_MUTED}>{label}</span>
      <span className={cx('font-semibold tabular-nums', TEXT_PRIMARY)}>{value}</span>
    </span>
  );
}

/* ── Summary cards ───────────────────────────────────────────────────────── */

export function StatCard({
  label,
  value,
  caption,
  icon,
  accent = 'purple',
  loading = false,
  active = false,
  onClick,
}: {
  label: string;
  value: number | string;
  caption: string;
  icon: IconName;
  accent?: Accent;
  loading?: boolean;
  active?: boolean;
  onClick?: () => void;
}) {
  const a = ACCENTS[accent];
  const className = cx(
    'group relative w-full overflow-hidden rounded-2xl border bg-white p-4 text-left shadow-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 dark:bg-surface-1',
    onClick && 'motion-safe:hover:-translate-y-0.5',
    active
      ? cx(a.activeBorder, 'dark:bg-surface-2')
      : 'border-slate-200 hover:border-slate-300 dark:border-line/[0.13] dark:hover:border-line/[0.26]',
    !onClick && 'cursor-default',
  );

  const body = (
    <>
      <div aria-hidden className={cx('pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full blur-2xl', a.glow)} />
      <div
        aria-hidden
        className={cx(
          'absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r transition-opacity',
          a.bar,
          active ? 'opacity-100' : 'opacity-0 group-hover:opacity-60',
        )}
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className={cx('truncate text-xs font-semibold', TEXT_SECONDARY)}>{label}</div>
          {loading ? (
            <Skeleton className="mt-2 h-8 w-16" />
          ) : (
            <div className={cx('mt-1.5 text-3xl font-bold tabular-nums tracking-tight', TEXT_PRIMARY)}>
              {typeof value === 'number' ? formatNumber(value) : value}
            </div>
          )}
        </div>
        <span
          className={cx(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
            a.chip,
          )}
        >
          <Icon name={icon} className="h-5 w-5" />
        </span>
      </div>
      <p className={cx('relative mt-2 text-[11px] leading-relaxed', TEXT_MUTED)}>{caption}</p>
      {active && !loading && (
        <span className={cx('relative mt-2 inline-flex items-center gap-1 text-[11px] font-semibold', TEXT_SECONDARY)}>
          Viewing
          <Icon name="chevronRight" className="h-3 w-3" />
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-pressed={active} aria-busy={loading} className={className}>
        {body}
      </button>
    );
  }
  return <div className={className}>{body}</div>;
}

/* ── Segmented tabs ──────────────────────────────────────────────────────── */

export type TabItem = {
  id: string;
  label: string;
  icon?: IconName;
  count?: number;
};

export function SegmentedTabs({
  tabs,
  active,
  onChange,
  label,
}: {
  tabs: TabItem[];
  active: string;
  onChange: (id: string) => void;
  label: string;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((item) => item.id === active);
    if (index < 0) return;
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    const nextId = tabs[next].id;
    onChange(nextId);
    refs.current[nextId]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx(SURFACE, 'flex gap-1.5 overflow-x-auto p-1.5')}
    >
      {tabs.map((item) => {
        const selected = item.id === active;
        return (
          <button
            key={item.id}
            ref={(node) => {
              refs.current[item.id] = node;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.id)}
            className={cx(
              'inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
              selected
                ? 'bg-gradient-to-r from-accent to-accent-strong text-white shadow-[0_10px_24px_-14px_rgb(var(--accent-rgb)/0.9)]'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong',
            )}
          >
            {item.icon && <Icon name={item.icon} className="h-4 w-4" />}
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span
                className={cx(
                  'rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums',
                  selected
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-surface-3 dark:text-ink-secondary',
                )}
              >
                {formatNumber(item.count)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ── Inputs & form helpers ───────────────────────────────────────────────── */

export const FILTER_SELECT = `${INPUT} w-full min-w-[140px] py-2 text-xs sm:!w-auto`;

export function SearchField({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <div className={cx('relative min-w-0 flex-1', className)}>
      <Icon
        name="search"
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-ink-muted"
      />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className={cx(INPUT, 'py-2 pl-9 pr-9 text-sm')}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-ink-muted dark:hover:bg-surface-3 dark:hover:text-slate-200"
        >
          <Icon name="close" className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function FormField({
  label,
  hint,
  required,
  htmlFor,
  children,
  className,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label htmlFor={htmlFor} className={cx('block', className)}>
      <span className={cx('mb-1.5 flex items-center gap-1 text-xs font-semibold', TEXT_SECONDARY)}>
        {label}
        {required && <span className="text-rose-500">*</span>}
      </span>
      {children}
      {hint && <span className={cx('mt-1 block text-[11px]', TEXT_MUTED)}>{hint}</span>}
    </label>
  );
}

export function CheckboxRow({
  checked,
  onChange,
  title,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <label
      className={cx(
        'flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition',
        checked
          ? 'border-accent/40 bg-accent/5 dark:bg-accent/10'
          : 'border-slate-200 hover:border-slate-300 dark:border-line/[0.14] dark:hover:border-line/[0.26]',
        disabled && 'cursor-not-allowed opacity-60',
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-accent"
      />
      <span className="min-w-0">
        <span className={cx('block text-sm font-medium', TEXT_PRIMARY)}>{title}</span>
        {description && <span className={cx('mt-0.5 block text-xs leading-relaxed', TEXT_MUTED)}>{description}</span>}
      </span>
    </label>
  );
}

export function FilterToolbar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        SURFACE,
        'flex flex-wrap items-center gap-2 p-3 sm:gap-2.5 sm:p-3.5',
        className,
      )}
    >
      {children}
    </div>
  );
}

/* ── Pagination (client-side over loaded rows) ───────────────────────────── */

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  if (total <= 0) return null;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), pageCount);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(total, safePage * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-1 py-1 text-xs">
      <span className={TEXT_MUTED}>
        Showing <span className={cx('font-semibold tabular-nums', TEXT_PRIMARY)}>{formatNumber(start)}</span>–
        <span className={cx('font-semibold tabular-nums', TEXT_PRIMARY)}>{formatNumber(end)}</span> of{' '}
        <span className={cx('font-semibold tabular-nums', TEXT_PRIMARY)}>{formatNumber(total)}</span> loaded
      </span>
      {pageCount > 1 && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onPageChange(safePage - 1)}
            disabled={safePage <= 1}
            aria-label="Previous page"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-line/[0.16] dark:text-ink-secondary dark:hover:bg-surface-3"
          >
            <Icon name="chevronLeft" className="h-4 w-4" />
          </button>
          <span className={cx('tabular-nums', TEXT_SECONDARY)}>
            Page {safePage} of {pageCount}
          </span>
          <button
            type="button"
            onClick={() => onPageChange(safePage + 1)}
            disabled={safePage >= pageCount}
            aria-label="Next page"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-line/[0.16] dark:text-ink-secondary dark:hover:bg-surface-3"
          >
            <Icon name="chevronRight" className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

/* ── Toast ───────────────────────────────────────────────────────────────── */

export function useToast(duration = 4200) {
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  const showNotice = (message: string) => {
    setNotice(message);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNotice(null), duration);
  };

  const dismissNotice = () => setNotice(null);
  return { notice, showNotice, dismissNotice };
}

export function Toast({ notice, onClose }: { notice: string | null; onClose: () => void }) {
  if (!notice) return null;
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[70] flex justify-center sm:inset-x-auto sm:bottom-6 sm:right-6 sm:justify-end">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl border border-emerald-200 bg-white px-3.5 py-3 text-sm text-slate-800 shadow-[0_18px_45px_-18px_rgba(15,23,42,0.35)] dark:border-emerald-500/25 dark:bg-surface-2 dark:text-ink-strong"
      >
        <Icon name="checkCircle" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
        <span className="min-w-0 flex-1 leading-snug">{notice}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss notification"
          className="rounded-lg p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-ink-muted dark:hover:bg-surface-3 dark:hover:text-slate-200"
        >
          <Icon name="close" className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      className={cx(
        'rounded-2xl border border-slate-200 bg-white p-4 dark:border-line/[0.13] dark:bg-surface-1',
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <Skeleton className="h-11 w-11 rounded-xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      </div>
      <div className="mt-4 space-y-2">
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-4/5" />
      </div>
    </div>
  );
}

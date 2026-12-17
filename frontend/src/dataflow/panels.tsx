/**
 * Panels for the Dataflow board: Conclusions, controls and legend.
 * Kept separate from the page shell so they can grow without touching it.
 */

import {
  Icon,
  SURFACE,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  cx,
} from '../pages/accounts/ui';
import { DENSITY_OPTIONS, type DensityKey } from './density';
import { buildConclusions } from './conclusions';
import { METRICS } from './registry';
import type { Conclusion, LiveDbPayload } from './types';

const TONE_TEXT: Record<Conclusion['tone'], string> = {
  ok: 'text-emerald-700 dark:text-emerald-300',
  info: 'text-blue-700 dark:text-blue-300',
  warning: 'text-amber-700 dark:text-amber-300',
  error: 'text-rose-700 dark:text-rose-300',
  neutral: TEXT_SECONDARY,
};

const TONE_DOT: Record<Conclusion['tone'], string> = {
  ok: 'bg-emerald-500',
  info: 'bg-blue-500',
  warning: 'bg-amber-500',
  error: 'bg-rose-500',
  neutral: 'bg-slate-400 dark:bg-ink-muted',
};

/** Conclusions — the primary deliverable; turns the payload into sentences. */
export function ConclusionsPanel({
  payload,
  throughputHistory,
}: {
  payload: LiveDbPayload | null;
  throughputHistory: number[];
}) {
  if (!payload) {
    return (
      <section className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')}>
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300">
            <Icon name="activity" className="h-4 w-4" />
          </span>
          <div>
            <h2 className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Conclusions</h2>
            <p className={cx('mt-0.5 text-[11px]', TEXT_MUTED)}>
              Plain-English summary grounded in measured payload values.
            </p>
          </div>
        </div>
        <div className={cx('mt-4 flex items-center gap-2.5 rounded-xl border border-dashed border-slate-300 px-3 py-4 text-xs dark:border-line/[0.2]', TEXT_MUTED)}>
          <Icon name="clock" className="h-4 w-4 shrink-0" />
          Waiting for the first /live/db response…
        </div>
      </section>
    );
  }
  const lines = buildConclusions(payload, throughputHistory);
  return (
    <section className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')} aria-label="Conclusions">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-20 h-44 w-44 rounded-full bg-accent/10 blur-3xl"
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300">
            <Icon name="activity" className="h-4 w-4" />
          </span>
          <div>
            <h2 className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Conclusions</h2>
            <p className={cx('mt-0.5 text-[11px]', TEXT_MUTED)}>
              Plain-English summary grounded in measured payload values.
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-ink-muted dark:border-line/[0.14] dark:bg-surface-2">
          {lines.length} finding{lines.length === 1 ? '' : 's'}
        </span>
      </div>
      <ul className="relative mt-3.5 space-y-2">
        {lines.map((line, index) => (
          <li
            key={`${line.tone}-${index}`}
            className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 dark:border-line/[0.1] dark:bg-surface-2/70"
          >
            <span
              className={cx('mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full', TONE_DOT[line.tone])}
              aria-hidden
            />
            <span className={cx('text-xs leading-relaxed', TONE_TEXT[line.tone])}>{line.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Legend of every registered metric; keeps the renderer honest. */
export function LegendPanel() {
  return (
    <section className={cx(SURFACE, 'p-4 sm:p-5')} aria-label="Metric legend">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-muted">
          <Icon name="layers" className="h-4 w-4" />
        </span>
        <div>
          <h2 className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Legend · registered metrics</h2>
          <p className={cx('mt-0.5 text-[11px]', TEXT_MUTED)}>
            Every node on the board maps to one registry metric.
          </p>
        </div>
      </div>
      <ul className="mt-3.5 grid grid-cols-2 gap-1.5">
        {METRICS.map((metric) => (
          <li
            key={metric.key}
            className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/60 px-2 py-1.5 dark:border-line/[0.08] dark:bg-surface-2/60"
            title={metric.plainEnglish}
          >
            <div className="truncate font-mono text-[9px] text-ink-muted">{metric.key}</div>
            <div className="truncate text-[11px] font-medium text-ink-secondary">{metric.label}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Pause/resume + canvas/table toggle + density controls. */
export function ControlsPanel({
  paused,
  onTogglePaused,
  view,
  onToggleView,
  onViewChange,
  cadenceMs,
  density,
  onDensityChange,
  onResetLayout,
}: {
  paused: boolean;
  onTogglePaused: () => void;
  view: 'canvas' | 'table';
  onToggleView: () => void;
  onViewChange?: (view: 'canvas' | 'table') => void;
  cadenceMs: number;
  density: DensityKey;
  onDensityChange: (density: DensityKey) => void;
  onResetLayout?: () => void;
}) {
  const buttonBase =
    'inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50';
  const segmentBase =
    'inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50';

  return (
    <section className={cx(SURFACE, 'flex flex-wrap items-center gap-2 p-3 sm:gap-2.5')} aria-label="Dataflow controls">
      <button
        type="button"
        onClick={onTogglePaused}
        aria-pressed={paused}
        className={cx(
          buttonBase,
          paused
            ? 'border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20'
            : 'border border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20',
        )}
      >
        <Icon name={paused ? 'play' : 'stop'} className="h-3.5 w-3.5" />
        {paused ? 'Resume live view' : 'Pause live view'}
      </button>

      <div
        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/70 p-1 dark:border-line/[0.12] dark:bg-surface-2/70"
        role="group"
        aria-label="Board view"
      >
        <button
          type="button"
          onClick={() => (onViewChange ? onViewChange('canvas') : view !== 'canvas' && onToggleView())}
          aria-pressed={view === 'canvas'}
          className={cx(
            segmentBase,
            view === 'canvas'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-surface-3 dark:text-ink-strong'
              : 'text-slate-500 hover:text-slate-800 dark:text-ink-muted dark:hover:text-ink-secondary',
          )}
        >
          <Icon name="grid" className="h-3.5 w-3.5" />
          Canvas
        </button>
        <button
          type="button"
          onClick={() => (onViewChange ? onViewChange('table') : view === 'canvas' && onToggleView())}
          aria-pressed={view === 'table'}
          className={cx(
            segmentBase,
            view === 'table'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-surface-3 dark:text-ink-strong'
              : 'text-slate-500 hover:text-slate-800 dark:text-ink-muted dark:hover:text-ink-secondary',
          )}
        >
          <Icon name="list" className="h-3.5 w-3.5" />
          Table
        </button>
      </div>

      <div
        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/70 p-1 dark:border-line/[0.12] dark:bg-surface-2/70"
        role="group"
        aria-label="Canvas density"
      >
        {DENSITY_OPTIONS.map((option) => {
          const active = option.key === density;
          return (
            <button
              key={option.key}
              type="button"
              onClick={() => onDensityChange(option.key)}
              aria-pressed={active}
              title={`${option.label} node spacing`}
              className={cx(
                segmentBase,
                active
                  ? 'border border-accent/40 bg-accent/10 text-accent dark:border-accent/35 dark:bg-accent/15 dark:text-accent-soft'
                  : 'border border-transparent text-slate-500 hover:text-slate-800 dark:text-ink-muted dark:hover:text-ink-secondary',
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs dark:border-line/[0.12] dark:bg-surface-2/70">
        <Icon name="clock" className="h-3.5 w-3.5 text-ink-muted" />
        <span className={TEXT_MUTED}>{paused ? 'Polling paused' : 'Poll every'}</span>
        {!paused && <span className={cx('font-semibold tabular-nums', TEXT_PRIMARY)}>{cadenceMs} ms</span>}
      </span>

      {onResetLayout && (
        <button
          type="button"
          onClick={onResetLayout}
          title="Return nodes to their computed positions"
          className={cx(
            buttonBase,
            'ml-auto border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary dark:hover:bg-surface-3',
          )}
        >
          <Icon name="refresh" className="h-3.5 w-3.5" />
          Reset layout
        </button>
      )}
    </section>
  );
}

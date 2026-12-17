import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  EmptyState,
  Icon,
  InlineBanner,
  SECONDARY_BTN,
  Skeleton,
  Spinner,
  SURFACE,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  cx,
  type IconName,
} from '../accounts/ui';
import {
  formatDateOnly,
  formatDateTime,
  triggerChip,
  triggerLabel,
  type CampaignOption,
  type ReportDetail,
} from './marketShared';

type ExportKind = 'markdown' | 'csv' | 'pdf';

type Props = {
  selected: ReportDetail | null;
  loading: boolean;
  exportingKey: string | null;
  error?: string | null;
  onClearError?: () => void;
  campaigns: CampaignOption[];
  onExport: (id: number, kind: ExportKind) => void;
  onRequestDelete: (report: ReportDetail) => void;
  onBack?: () => void;
  onOpenSettings?: () => void;
};

type SectionId = 'overview' | 'activity' | 'sentiment' | 'questions' | 'details';

const SECTION_TABS: Array<{ id: SectionId; label: string; icon: IconName }> = [
  { id: 'overview', label: 'Overview', icon: 'fileText' },
  { id: 'activity', label: 'Activity', icon: 'activity' },
  { id: 'sentiment', label: 'Sentiment', icon: 'pieChart' },
  { id: 'questions', label: 'Questions', icon: 'helpCircle' },
  { id: 'details', label: 'Details', icon: 'barChart' },
];

const H3_CLS = 'text-sm font-semibold tracking-tight text-slate-900 dark:text-ink-strong';
const CARD_INNER =
  'rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-line/[0.1] dark:bg-surface-2';

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={`${keyPrefix}-${index}`} className="font-semibold text-slate-900 dark:text-ink-strong">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={`${keyPrefix}-${index}`}
          className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[0.85em] dark:bg-surface-3"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={`${keyPrefix}-${index}`}>{part}</span>;
  });
}

function MarkdownSummary({ markdown }: { markdown: string }) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let paragraph: string[] = [];

  const flushList = () => {
    if (!list.length) return;
    blocks.push(
      <ul key={`list-${blocks.length}`} className="space-y-1.5 pl-1">
        {list.map((item, index) => (
          <li key={index} className="flex gap-2.5 text-sm leading-relaxed text-slate-600 dark:text-ink-secondary">
            <span className="mt-[8px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent dark:bg-accent-soft" aria-hidden />
            <span>{renderInline(item, `li-${blocks.length}-${index}`)}</span>
          </li>
        ))}
      </ul>,
    );
    list = [];
  };

  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push(
      <p key={`p-${blocks.length}`} className="text-sm leading-relaxed text-slate-600 dark:text-ink-secondary">
        {renderInline(paragraph.join(' '), `p-${blocks.length}`)}
      </p>,
    );
    paragraph = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      flushParagraph();
      continue;
    }
    if (line.startsWith('### ')) {
      flushList();
      flushParagraph();
      blocks.push(
        <h4 key={`h4-${blocks.length}`} className="pt-1 text-sm font-semibold text-slate-800 dark:text-ink-strong">
          {renderInline(line.slice(4), `h4-${blocks.length}`)}
        </h4>,
      );
    } else if (line.startsWith('## ')) {
      flushList();
      flushParagraph();
      blocks.push(
        <h3 key={`h3-${blocks.length}`} className="pt-2 text-base font-semibold text-slate-900 dark:text-ink-strong">
          {renderInline(line.slice(3), `h3-${blocks.length}`)}
        </h3>,
      );
    } else if (line.startsWith('# ')) {
      flushList();
      flushParagraph();
      blocks.push(
        <h2 key={`h2-${blocks.length}`} className="text-lg font-bold tracking-tight text-slate-900 dark:text-ink-strong">
          {renderInline(line.slice(2), `h2-${blocks.length}`)}
        </h2>,
      );
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      flushParagraph();
      list.push(line.slice(2));
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushList();
  flushParagraph();

  return <div className="space-y-2.5">{blocks}</div>;
}

function formatNumber(value: number | undefined, decimals?: number): string {
  if (value === undefined || value === null || Number.isNaN(Number(value))) return '—';
  if (decimals !== undefined || !Number.isInteger(Number(value))) {
    return Number(value).toLocaleString(undefined, { maximumFractionDigits: decimals ?? 2 });
  }
  return Number(value).toLocaleString();
}

function KpiCards({ detail }: { detail: ReportDetail }) {
  const summary = detail.body.summary ?? {};
  const cards: Array<{
    label: string;
    value: string;
    hint: string;
    icon: IconName;
    iconCls: string;
    accent: string;
  }> = [
    {
      label: 'Posts Sent',
      value: formatNumber(summary.posts_sent),
      hint:
        summary.posts_with_capture !== undefined
          ? `${formatNumber(summary.posts_with_capture)} with reply capture enabled`
          : 'Total posts sent in this report period',
      icon: 'send',
      iconCls: 'border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
      accent: 'from-blue-500/10',
    },
    {
      label: 'Replies',
      value: formatNumber(summary.replies_captured),
      hint: 'Captured replies linked to campaign posts',
      icon: 'messageCircle',
      iconCls:
        'border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
      accent: 'from-emerald-500/10',
    },
    {
      label: 'Messages per Post',
      value: formatNumber(summary.messages_per_post, 2),
      hint: 'Average captured messages per sent post',
      icon: 'activity',
      iconCls:
        'border-purple-200 bg-purple-50 text-purple-600 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300',
      accent: 'from-purple-500/10',
    },
    {
      label: 'Spam Flagged',
      value: formatNumber(summary.spam_flagged),
      hint: 'Messages flagged as spam or suspicious',
      icon: 'shieldAlert',
      iconCls: 'border-red-200 bg-red-50 text-red-600 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300',
      accent: 'from-red-500/10',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <div
          key={card.label}
          title={card.hint}
          className={cx(
            'relative overflow-hidden rounded-xl border border-slate-200 bg-white p-4 dark:border-line/[0.12] dark:bg-surface-2',
          )}
        >
          <div
            aria-hidden
            className={cx('pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-gradient-to-br to-transparent blur-2xl', card.accent)}
          />
          <div className="relative flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className={cx('text-xs font-medium', TEXT_MUTED)}>{card.label}</div>
              <div className={cx('mt-1.5 text-2xl font-bold tabular-nums tracking-tight', TEXT_PRIMARY)}>
                {card.value}
              </div>
            </div>
            <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border', card.iconCls)}>
              <Icon name={card.icon} className="h-4 w-4" />
            </span>
          </div>
          <p className={cx('relative mt-2 text-[11px] leading-relaxed', TEXT_MUTED)}>{card.hint}</p>
        </div>
      ))}
    </div>
  );
}

function ActivityChart({ detail }: { detail: ReportDetail }) {
  const body = detail.body;
  const entries = useMemo(() => {
    const raw = body.best_hour_replies ?? {};
    const parsed = Object.entries(raw)
      .map(([hour, value]) => [Number(hour), Number(value)] as [number, number])
      .filter(([hour, value]) => Number.isFinite(hour) && Number.isFinite(value))
      .sort((a, b) => a[0] - b[0]);
    return parsed;
  }, [body.best_hour_replies]);

  const maxValue = Math.max(1, ...entries.map(([, value]) => value));
  const niceMax = Math.max(1, Math.ceil(maxValue));
  const midTick = Math.round(niceMax / 2);
  const ticks = Array.from(new Set([niceMax, midTick, 0])).sort((a, b) => b - a);

  if (!entries.length || body.best_hour === null || body.best_hour === undefined) {
    return (
      <div className={CARD_INNER}>
        <EmptyState
          icon="activity"
          title="Not enough reply activity yet"
          description="No hourly reply distribution was captured for this report. Enable reply capture and regenerate to populate this chart."
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className={cx(CARD_INNER, 'flex items-center gap-3')}>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
            <Icon name="clock" className="h-4 w-4" />
          </span>
          <div>
            <div className={cx('text-[11px] font-semibold uppercase tracking-wider', TEXT_MUTED)}>Best hour</div>
            <div className={cx('text-lg font-semibold', TEXT_PRIMARY)}>{body.best_hour}:00</div>
          </div>
        </div>
        <div className={cx(CARD_INNER, 'flex items-center gap-3')}>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-600 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300">
            <Icon name="barChart" className="h-4 w-4" />
          </span>
          <div>
            <div className={cx('text-[11px] font-semibold uppercase tracking-wider', TEXT_MUTED)}>Best weekday</div>
            <div className={cx('text-lg font-semibold', TEXT_PRIMARY)}>{body.best_weekday ?? 'Unavailable'}</div>
          </div>
        </div>
      </div>

      <div className="flex gap-2">
        <div className="flex h-56 w-7 shrink-0 flex-col justify-between pb-0.5 text-right text-[10px] tabular-nums text-slate-400 dark:text-ink-muted">
          {ticks.map((tick) => (
            <span key={tick}>{tick}</span>
          ))}
        </div>
        <div className="min-w-0 flex-1 overflow-x-auto pb-1">
          <div className="relative w-max min-w-full">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 flex h-56 flex-col justify-between"
            >
              {ticks.map((tick) => (
                <div key={tick} className="border-t border-slate-200/80 dark:border-white/[0.06]" />
              ))}
            </div>
            <div className="relative flex items-end gap-2">
              {entries.map(([hour, value]) => {
                const height = Math.max(value > 0 ? 4 : 0, (value / niceMax) * 100);
                return (
                  <div key={hour} className="flex w-9 shrink-0 flex-col items-center">
                    <div className="flex h-56 w-full items-end justify-center">
                      <div
                        title={`${hour}:00 — ${value} repl${value === 1 ? 'y' : 'ies'}`}
                        aria-label={`${hour}:00 — ${value} replies`}
                        style={{ height: `${height}%` }}
                        className={cx(
                          'w-5 rounded-t-md bg-gradient-to-t from-emerald-500/55 via-emerald-400/80 to-cyan-300 transition-all duration-200 hover:brightness-110',
                          value === 0 && 'opacity-30',
                        )}
                      />
                    </div>
                    <div className="mt-1.5 text-[10px] tabular-nums text-slate-500 dark:text-ink-muted">
                      {String(hour).padStart(2, '0')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <p className={cx('text-[11px]', TEXT_MUTED)}>
        Only hours with returned reply data are plotted. Hour labels use 24-hour time.
      </p>
    </div>
  );
}

function IntentChart({ intents }: { intents: Record<string, number> }) {
  const entries = useMemo(
    () =>
      Object.entries(intents ?? {})
        .map(([intent, count]) => [intent, Number(count)] as [string, number])
        .filter(([, count]) => Number.isFinite(count))
        .sort((a, b) => b[1] - a[1]),
    [intents],
  );
  const total = entries.reduce((sum, [, count]) => sum + count, 0);

  if (!entries.length || total <= 0) {
    return (
      <div className={CARD_INNER}>
        <EmptyState
          icon="pieChart"
          title="No intent data"
          description="No classified intents were captured in this report period."
        />
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {entries.map(([intent, count]) => {
        const pct = total > 0 ? (count / total) * 100 : 0;
        return (
          <div key={intent}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
              <span className={cx('truncate font-medium capitalize', TEXT_PRIMARY)} title={intent}>
                {intent.replace(/_/g, ' ')}
              </span>
              <span className={cx('shrink-0 text-xs tabular-nums', TEXT_SECONDARY)}>
                <strong className={TEXT_PRIMARY}>{count.toLocaleString()}</strong> · {pct.toFixed(1)}%
              </span>
            </div>
            <div
              className="h-2.5 overflow-hidden rounded-full bg-slate-200/80 dark:bg-surface-3"
              title={`${intent}: ${count} (${pct.toFixed(1)}% of classified messages)`}
            >
              <div
                style={{ width: `${pct}%` }}
                className="h-full rounded-full bg-gradient-to-r from-accent to-accent-soft transition-all duration-300"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

const SENTIMENT_STYLES: Record<
  string,
  { label: string; hex: string; dot: string; chip: string }
> = {
  positive: {
    label: 'Positive',
    hex: '#22C55E',
    dot: 'bg-emerald-500',
    chip: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
  },
  neutral: {
    label: 'Neutral',
    hex: '#64748B',
    dot: 'bg-slate-500',
    chip: 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-500/30 dark:bg-slate-500/10 dark:text-slate-300',
  },
  negative: {
    label: 'Negative',
    hex: '#EF4444',
    dot: 'bg-red-500',
    chip: 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300',
  },
  mixed: {
    label: 'Mixed',
    hex: '#F59E0B',
    dot: 'bg-amber-500',
    chip: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
  },
  unknown: {
    label: 'Unknown',
    hex: '#A78BFA',
    dot: 'bg-purple-400',
    chip: 'border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300',
  },
};

const FALLBACK_SENTIMENT_COLORS = ['#22D3EE', '#F59E0B', '#A78BFA', '#38BDF8', '#FB7185'];

function SentimentChart({ sentiments }: { sentiments: Record<string, number> }) {
  const entries = useMemo(
    () =>
      Object.entries(sentiments ?? {})
        .map(([key, count]) => [key, Number(count)] as [string, number])
        .filter(([, count]) => Number.isFinite(count) && count > 0)
        .sort((a, b) => b[1] - a[1]),
    [sentiments],
  );
  const total = entries.reduce((sum, [, count]) => sum + count, 0);

  if (!entries.length || total <= 0) {
    return (
      <div className={CARD_INNER}>
        <EmptyState
          icon="pieChart"
          title="No sentiment data"
          description="The backend did not return sentiment counts for this report."
        />
      </div>
    );
  }

  let cumulative = 0;
  const segments = entries.map(([key, count], index) => {
    const start = cumulative;
    const pct = (count / total) * 100;
    cumulative += pct;
    const style = SENTIMENT_STYLES[key.toLowerCase()];
    return {
      key,
      count,
      pct,
      start,
      end: cumulative,
      label: style?.label ?? key.charAt(0).toUpperCase() + key.slice(1),
      hex: style?.hex ?? FALLBACK_SENTIMENT_COLORS[index % FALLBACK_SENTIMENT_COLORS.length],
      dot: style?.dot ?? 'bg-cyan-500',
      chip:
        style?.chip ??
        'border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300',
    };
  });

  const gradient = segments
    .map((segment) => `${segment.hex} ${segment.start.toFixed(2)}% ${segment.end.toFixed(2)}%`)
    .join(', ');

  return (
    <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-[auto_minmax(0,1fr)]">
      <div
        className="relative mx-auto h-40 w-40 shrink-0 rounded-full"
        style={{ background: `conic-gradient(${gradient})` }}
        role="img"
        aria-label={`Sentiment distribution across ${total} classified messages`}
      >
        <div className="absolute inset-[22%] flex flex-col items-center justify-center rounded-full bg-white dark:bg-surface-2">
          <span className={cx('text-2xl font-bold tabular-nums', TEXT_PRIMARY)}>{total.toLocaleString()}</span>
          <span className={cx('text-[10px] uppercase tracking-wider', TEXT_MUTED)}>messages</span>
        </div>
      </div>
      <div className="space-y-2">
        {segments.map((segment) => (
          <div
            key={segment.key}
            className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 dark:border-line/[0.1] dark:bg-surface-2"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', segment.dot)} aria-hidden />
              <span className={cx('truncate text-sm font-medium', TEXT_PRIMARY)}>{segment.label}</span>
            </span>
            <span className={cx('shrink-0 text-xs tabular-nums', TEXT_SECONDARY)}>
              <strong className={TEXT_PRIMARY}>{segment.count.toLocaleString()}</strong> · {segment.pct.toFixed(1)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TopQuestions({ questions }: { questions: Array<[string, number]> }) {
  const rows = questions.filter((item) => Array.isArray(item) && item.length >= 2).slice(0, 25);
  if (!rows.length) {
    return (
      <div className={CARD_INNER}>
        <EmptyState
          icon="helpCircle"
          title="No question data"
          description="No recurring question keywords were returned for this report."
        />
      </div>
    );
  }
  return (
    <ol className="space-y-2">
      {rows.map(([text, count], index) => (
        <li
          key={`${text}-${index}`}
          className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 dark:border-line/[0.1] dark:bg-surface-2"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-xs font-bold tabular-nums text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
            {index + 1}
          </span>
          <span className={cx('min-w-0 flex-1 break-words text-sm leading-relaxed', TEXT_PRIMARY)}>{text}</span>
          <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-600 dark:border-line/[0.14] dark:bg-surface-1 dark:text-ink-secondary">
            {Number(count).toLocaleString()}
          </span>
        </li>
      ))}
    </ol>
  );
}

function KeywordAnalysis({ keywords }: { keywords: Array<[string, number]> }) {
  const [expanded, setExpanded] = useState(false);
  const rows = useMemo(
    () => keywords.filter((item) => Array.isArray(item) && item.length >= 2),
    [keywords],
  );
  const maxCount = Math.max(1, ...rows.map(([, count]) => Number(count) || 0));
  const visible = expanded ? rows : rows.slice(0, 12);

  if (!rows.length) {
    return (
      <div className={CARD_INNER}>
        <EmptyState
          icon="search"
          title="No keyword data"
          description="No recurring keywords were captured in this report period."
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {visible.map(([word, count], index) => {
        const pct = (Number(count) / maxCount) * 100;
        return (
          <div key={`${word}-${index}`} className="flex items-center gap-3">
            <span className="w-5 shrink-0 text-right text-[11px] tabular-nums text-slate-400 dark:text-ink-muted">
              {index + 1}
            </span>
            <span
              className={cx('w-28 shrink-0 truncate text-sm sm:w-40', TEXT_SECONDARY)}
              title={word}
            >
              {word}
            </span>
            <div
              className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-surface-3"
              title={`${word}: ${count}`}
            >
              <div
                style={{ width: `${Math.max(3, pct)}%` }}
                className="h-full rounded-full bg-gradient-to-r from-cyan-500/70 to-cyan-300 transition-all duration-300"
              />
            </div>
            <span className={cx('w-10 shrink-0 text-right text-xs font-semibold tabular-nums', TEXT_PRIMARY)}>
              {Number(count).toLocaleString()}
            </span>
          </div>
        );
      })}
      {rows.length > 12 && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-cyan-600 transition hover:bg-cyan-50 dark:text-cyan-300 dark:hover:bg-cyan-500/10"
        >
          <Icon name={expanded ? 'chevronUp' : 'chevronDown'} className="h-3.5 w-3.5" />
          {expanded ? 'Show fewer keywords' : `Show all ${rows.length} keywords`}
        </button>
      )}
    </div>
  );
}

type PerformanceRow = { id: number; name: string; posts: number; replies: number };

function PerformanceTable({
  title,
  description,
  nameHeader,
  rows,
  icon,
}: {
  title: string;
  description: string;
  nameHeader: string;
  rows: PerformanceRow[];
  icon: IconName;
}) {
  const visible = rows.slice(0, 15);
  if (!visible.length) {
    return (
      <div className={cx(CARD_INNER, 'space-y-3')}>
        <div className="flex items-center gap-2">
          <Icon name={icon} className="h-4 w-4 text-accent dark:text-accent-soft" />
          <h3 className={H3_CLS}>{title}</h3>
        </div>
        <EmptyState
          icon={icon}
          title={`No ${nameHeader.toLowerCase()} data`}
          description="Nothing was recorded for this section in the report period."
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-center gap-2">
          <Icon name={icon} className="h-4 w-4 text-accent dark:text-accent-soft" />
          <h3 className={H3_CLS}>{title}</h3>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-500 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
            Top {visible.length}
          </span>
        </div>
        <p className={cx('mt-1 text-xs', TEXT_MUTED)}>{description}</p>
      </div>

      {/* Table on tablet/desktop */}
      <div className="hidden overflow-hidden rounded-xl border border-slate-200 sm:block dark:border-line/[0.12]">
        <table className="w-full border-collapse text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/80 dark:border-line/[0.1] dark:bg-surface-2">
            <tr>
              <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-ink-muted">
                {nameHeader}
              </th>
              <th className="w-24 px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-ink-muted">
                Posts
              </th>
              <th className="w-24 px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-ink-muted">
                Replies
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row, index) => (
              <tr
                key={`${row.id}-${index}`}
                className={cx(
                  'border-b border-slate-100 transition-colors last:border-0 hover:bg-purple-50/50 dark:border-line/[0.06] dark:hover:bg-surface-3',
                  index % 2 === 1 ? 'bg-slate-50/50 dark:bg-surface-2/50' : 'bg-transparent',
                )}
              >
                <td className={cx('max-w-0 px-4 py-3', TEXT_PRIMARY)}>
                  <div className="flex items-center gap-2.5">
                    <span className="w-5 shrink-0 text-right text-[11px] tabular-nums text-slate-400 dark:text-ink-muted">
                      {index + 1}
                    </span>
                    <span className="truncate font-medium" title={row.name}>
                      {row.name}
                    </span>
                  </div>
                </td>
                <td className={cx('px-4 py-3 text-right font-mono text-xs tabular-nums', TEXT_SECONDARY)}>
                  {Number(row.posts).toLocaleString()}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {Number(row.replies).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Stacked cards on mobile */}
      <div className="space-y-2 sm:hidden">
        {visible.map((row, index) => (
          <div
            key={`${row.id}-${index}`}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-2"
          >
            <div className="flex items-start gap-2">
              <span className="text-[11px] font-semibold tabular-nums text-slate-400 dark:text-ink-muted">
                {index + 1}.
              </span>
              <span className={cx('min-w-0 flex-1 break-words text-sm font-medium', TEXT_PRIMARY)}>
                {row.name}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-4 pl-5 text-xs">
              <span className={TEXT_MUTED}>
                Posts <strong className={cx('ml-1 font-mono', TEXT_PRIMARY)}>{row.posts}</strong>
              </span>
              <span className={TEXT_MUTED}>
                Replies{' '}
                <strong className="ml-1 font-mono text-emerald-700 dark:text-emerald-300">{row.replies}</strong>
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ViewerSkeleton() {
  return (
    <div className="space-y-5" role="status" aria-label="Loading report">
      <div className="space-y-2.5">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-4 w-52" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-9 w-full max-w-md rounded-xl" />
      <div className="space-y-3">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-5/6" />
        <Skeleton className="h-3 w-2/3" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    </div>
  );
}

function ReportTabs({
  active,
  detail,
  onChange,
}: {
  active: SectionId;
  detail: ReportDetail;
  onChange: (id: SectionId) => void;
}) {
  const navRef = useRef<HTMLDivElement>(null);
  const available = useMemo(() => {
    const body = detail.body;
    const sentimentsTotal = Object.values(body.sentiments ?? {}).reduce(
      (sum, value) => sum + (Number(value) || 0),
      0,
    );
    const hasQuestions = Array.isArray(body.top_questions) && body.top_questions.length > 0;
    const hasDetails =
      (Array.isArray(body.group_stats) && body.group_stats.length > 0) ||
      (body.product_stats && Object.keys(body.product_stats).length > 0);
    return SECTION_TABS.filter((tab) => {
      if (tab.id === 'sentiment') return sentimentsTotal > 0;
      if (tab.id === 'questions') return hasQuestions;
      if (tab.id === 'details') return Boolean(hasDetails);
      return true;
    });
  }, [detail]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = available.findIndex((tab) => tab.id === active);
    if (currentIndex < 0) return;
    let next = currentIndex;
    if (event.key === 'ArrowRight') next = (currentIndex + 1) % available.length;
    else if (event.key === 'ArrowLeft') next = (currentIndex - 1 + available.length) % available.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = available.length - 1;
    else return;
    event.preventDefault();
    const nextId = available[next].id;
    onChange(nextId);
    const buttons = navRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons?.[next]?.focus();
  };

  return (
    <div
      ref={navRef}
      role="tablist"
      aria-label="Report sections"
      onKeyDown={onKeyDown}
      className="flex gap-1.5 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50/80 p-1.5 dark:border-line/[0.12] dark:bg-surface-2/70"
    >
      {available.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={cx(
              'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
              selected
                ? 'bg-gradient-to-r from-accent to-accent-strong text-white shadow-[0_8px_20px_-10px_rgb(var(--accent-rgb)/0.9)]'
                : 'text-slate-600 hover:bg-white hover:text-slate-900 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong',
            )}
          >
            <Icon name={tab.icon} className="h-3.5 w-3.5" />
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export default function ReportViewer({
  selected,
  loading,
  exportingKey,
  error,
  onClearError,
  campaigns,
  onExport,
  onRequestDelete,
  onBack,
  onOpenSettings,
}: Props) {
  const [section, setSection] = useState<SectionId>('overview');

  useEffect(() => {
    setSection('overview');
  }, [selected?.id]);

  const detail = selected?.body;

  if (loading) {
    return (
      <div className={cx(SURFACE, 'p-4 sm:p-5')}>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className={cx(SECONDARY_BTN, 'mb-4 py-1.5 text-xs xl:hidden')}
          >
            <Icon name="chevronLeft" className="h-3.5 w-3.5" />
            Back to reports
          </button>
        )}
        <ViewerSkeleton />
      </div>
    );
  }

  if (!selected || !detail) {
    return (
      <div className={cx(SURFACE, 'p-4 sm:p-5')}>
        <EmptyState
          icon="fileText"
          title="Select a report to explore its market intelligence."
          description="Choose a report from the library or generate a new snapshot to inspect KPIs, activity, intents, sentiment and question trends."
        />
      </div>
    );
  }

  const body = selected.body;
  const summary = body.summary ?? {};
  const captureWarning =
    (summary.posts_with_capture ?? 0) === 0 || (summary.replies_captured ?? 0) === 0;
  const scopeCampaign =
    body.scope_campaign_id !== null && body.scope_campaign_id !== undefined
      ? campaigns.find((campaign) => campaign.id === body.scope_campaign_id)?.name ??
        `Campaign #${body.scope_campaign_id}`
      : 'All campaigns';

  const availableSectionIds: SectionId[] = SECTION_TABS.filter((tab) => {
    if (tab.id === 'sentiment') {
      return Object.values(body.sentiments ?? {}).some((value) => Number(value) > 0);
    }
    if (tab.id === 'questions') {
      return Array.isArray(body.top_questions) && body.top_questions.length > 0;
    }
    if (tab.id === 'details') {
      return (
        (Array.isArray(body.group_stats) && body.group_stats.length > 0) ||
        Boolean(body.product_stats && Object.keys(body.product_stats).length > 0)
      );
    }
    return true;
  }).map((tab) => tab.id);
  const activeSection = availableSectionIds.includes(section) ? section : 'overview';

  const exportBusy = (kind: ExportKind) => exportingKey === `${selected.id}:${kind}`;
  const anyExportBusy = Boolean(exportingKey && exportingKey.startsWith(`${selected.id}:`));

  const productRows: PerformanceRow[] = Object.values(body.product_stats ?? {})
    .map((stat) => ({ id: stat.id, name: stat.name, posts: stat.posts, replies: stat.replies }))
    .sort((a, b) => b.replies - a.replies || b.posts - a.posts);

  const groupRows: PerformanceRow[] = [...(body.group_stats ?? [])].sort(
    (a, b) => b.replies - a.replies || b.posts - a.posts,
  );

  return (
    <div className={cx(SURFACE, 'p-4 sm:p-5')}>
        {((error && onClearError) || onBack) && (
          <div className="mb-4 flex flex-col gap-3">
            {error && onClearError && (
              <InlineBanner tone="error" message={error} onDismiss={onClearError} />
            )}
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className={cx(SECONDARY_BTN, 'py-1.5 text-xs xl:hidden')}
              >
                <Icon name="chevronLeft" className="h-3.5 w-3.5" />
                Back to reports
              </button>
            )}
          </div>
        )}

      <div className="space-y-4">
        {/* Report header */}
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 dark:border-line/[0.1] lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-purple-200 bg-purple-50 text-purple-600 dark:border-accent/30 dark:bg-accent/15 dark:text-accent-soft">
              <Icon name="fileText" className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className={cx('text-lg font-bold tracking-tight sm:text-xl', TEXT_PRIMARY)}>
                  {selected.title}
                </h2>
                <span
                  className={cx(
                    'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                    triggerChip(selected.trigger),
                  )}
                >
                  {triggerLabel(selected.trigger)}
                </span>
              </div>
              <div className={cx('mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs', TEXT_MUTED)}>
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="clock" className="h-3.5 w-3.5" />
                  {formatDateOnly(body.period?.from ?? selected.period_start)} →{' '}
                  {formatDateOnly(body.period?.to ?? selected.period_end)}
                </span>
                <span aria-hidden>·</span>
                <span>Generated {formatDateTime(selected.generated_at)}</span>
                <span aria-hidden>·</span>
                <span className="inline-flex items-center gap-1">
                  <Icon name="target" className="h-3.5 w-3.5" />
                  {scopeCampaign}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50/80 p-1 dark:border-line/[0.14] dark:bg-surface-2"
              role="group"
              aria-label="Export report"
            >
              {(
                [
                  { kind: 'markdown' as const, label: 'Markdown', short: 'MD' },
                  { kind: 'csv' as const, label: 'CSV', short: 'CSV' },
                  { kind: 'pdf' as const, label: 'PDF', short: 'PDF' },
                ]
              ).map((item) => (
                <button
                  key={item.kind}
                  type="button"
                  title={`Export ${item.label}`}
                  aria-label={`Export ${item.label}`}
                  disabled={anyExportBusy}
                  onClick={() => onExport(selected.id, item.kind)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-white hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong"
                >
                  {exportBusy(item.kind) ? (
                    <Spinner className="h-3.5 w-3.5" />
                  ) : (
                    <Icon name="download" className="h-3.5 w-3.5" />
                  )}
                  {item.short}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onRequestDelete(selected)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:opacity-50 dark:border-red-500/25 dark:text-red-300 dark:hover:bg-red-500/10"
            >
              <Icon name="trash" className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        </div>

        {captureWarning && (
          <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-start gap-2.5">
              <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Limited conversation capture detected. Enable reply capture in Settings and regenerate
                this report for more complete insights.
              </span>
            </span>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-amber-300 bg-white/70 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-white dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100 dark:hover:bg-amber-500/20 sm:self-auto"
              >
                <Icon name="settings" className="h-3.5 w-3.5" />
                Open Settings
              </button>
            )}
          </div>
        )}

        <ReportTabs active={activeSection} detail={selected} onChange={setSection} />

        <div role="tabpanel" className="min-w-0">
          {activeSection === 'overview' && (
            <div className="space-y-5">
              <KpiCards detail={selected} />
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Icon name="fileText" className="h-4 w-4 text-accent dark:text-accent-soft" />
                  <h3 className={H3_CLS}>Executive Summary</h3>
                </div>
                {selected.summary_md && selected.summary_md.trim() ? (
                  <div className={cx(CARD_INNER, 'space-y-3')}>
                    <MarkdownSummary markdown={selected.summary_md} />
                  </div>
                ) : (
                  <div className={cx(CARD_INNER, 'flex items-start gap-2.5 text-sm', TEXT_MUTED)}>
                    <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
                    No executive summary was stored for this report.
                  </div>
                )}
              </section>
            </div>
          )}

          {activeSection === 'activity' && (
            <div className="space-y-6">
              <section className="space-y-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Icon name="activity" className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
                    <h3 className={H3_CLS}>Best Time &amp; Hourly Activity</h3>
                  </div>
                  <p className={cx('mt-1 text-xs', TEXT_MUTED)}>
                    Reply activity by hour of day for posts sent in this report period.
                  </p>
                </div>
                <ActivityChart detail={selected} />
              </section>
              <section className="space-y-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Icon name="pieChart" className="h-4 w-4 text-accent dark:text-accent-soft" />
                    <h3 className={H3_CLS}>Intent Analysis</h3>
                  </div>
                  <p className={cx('mt-1 text-xs', TEXT_MUTED)}>
                    Distribution of captured message intents, ranked by count.
                  </p>
                </div>
                <IntentChart intents={body.intents ?? {}} />
              </section>
              <section className="space-y-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Icon name="search" className="h-4 w-4 text-cyan-600 dark:text-cyan-300" />
                    <h3 className={H3_CLS}>Top Keywords</h3>
                  </div>
                  <p className={cx('mt-1 text-xs', TEXT_MUTED)}>
                    Leading keywords captured across conversations in this period.
                  </p>
                </div>
                <KeywordAnalysis keywords={body.top_keywords ?? []} />
              </section>
            </div>
          )}

          {activeSection === 'sentiment' && (
            <section className="space-y-3">
              <div>
                <div className="flex items-center gap-2">
                  <Icon name="pieChart" className="h-4 w-4 text-accent dark:text-accent-soft" />
                  <h3 className={H3_CLS}>Sentiment Distribution</h3>
                </div>
                <p className={cx('mt-1 text-xs', TEXT_MUTED)}>
                  Sentiment counts returned by the report for captured messages.
                </p>
              </div>
              <SentimentChart sentiments={body.sentiments ?? {}} />
            </section>
          )}

          {activeSection === 'questions' && (
            <section className="space-y-3">
              <div>
                <div className="flex items-center gap-2">
                  <Icon name="helpCircle" className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                  <h3 className={H3_CLS}>Top Questions</h3>
                </div>
                <p className={cx('mt-1 text-xs', TEXT_MUTED)}>
                  Most frequent keywords extracted from captured messages that contain question marks.
                </p>
              </div>
              <TopQuestions questions={body.top_questions ?? []} />
            </section>
          )}

          {activeSection === 'details' && (
            <div className="space-y-6">
              <PerformanceTable
                title="Groups by Replies"
                description="Leading groups ranked by captured replies and posts."
                nameHeader="Group"
                rows={groupRows}
                icon="messageCircle"
              />
              <PerformanceTable
                title="Products by Replies"
                description="Leading products ranked by captured replies and posts."
                nameHeader="Product"
                rows={productRows}
                icon="package"
              />
            </div>
          )}
        </div>

        {onBack && (
          <div className="border-t border-slate-200 pt-4 dark:border-line/[0.1] xl:hidden">
            <button type="button" onClick={onBack} className={cx(SECONDARY_BTN, 'w-full')}>
              <Icon name="chevronLeft" className="h-4 w-4" />
              Back to report library
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

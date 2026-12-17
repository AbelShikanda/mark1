import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { api, getErrorMessage } from '../api';
import {
  Icon,
  InlineBanner,
  Skeleton,
  SURFACE,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  cx,
  type IconName,
} from './accounts/ui';
import ReportsWorkspace from './market/ReportsWorkspace';
import SpamReviewWorkspace from './market/SpamReviewWorkspace';
import UnclassifiedWorkspace from './market/UnclassifiedWorkspace';
import VaultWorkspace from './market/VaultWorkspace';
import type {
  CampaignOption,
  MarketTab,
  ReportDetail,
  ReportRow,
  ReviewAction,
  ReviewRow,
  VaultRow,
} from './market/marketShared';

type ErrorArea = 'page' | 'reports' | 'report-detail' | 'review' | 'unclassified' | 'vault';
type MarketError = { area: ErrorArea; message: string };
type ExportKind = 'markdown' | 'csv' | 'pdf';

type Props = {
  onOpenSettings?: () => void;
};

const TABS: Array<{ id: MarketTab; label: string; icon: IconName }> = [
  { id: 'reports', label: 'Reports', icon: 'fileText' },
  { id: 'review', label: 'Spam Review', icon: 'shieldAlert' },
  { id: 'unclassified', label: 'Unclassified', icon: 'messageQuestion' },
  { id: 'vault', label: 'Vault', icon: 'link' },
];

const SUMMARY_CARD_META: Array<{
  id: MarketTab;
  label: string;
  caption: string;
  icon: IconName;
  iconCls: string;
  glow: string;
  bar: string;
}> = [
  {
    id: 'reports',
    label: 'Reports',
    caption: 'Saved market snapshots',
    icon: 'fileText',
    iconCls:
      'border-purple-200 bg-purple-50 text-purple-600 dark:border-accent/30 dark:bg-accent/15 dark:text-accent-soft',
    glow: 'bg-purple-500/10',
    bar: 'from-accent to-accent-soft',
  },
  {
    id: 'review',
    label: 'Spam Review',
    caption: 'Flagged messages awaiting review',
    icon: 'shieldAlert',
    iconCls: 'border-red-200 bg-red-50 text-red-600 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300',
    glow: 'bg-red-500/10',
    bar: 'from-red-500 to-rose-400',
  },
  {
    id: 'unclassified',
    label: 'Unclassified',
    caption: 'Messages needing an intent',
    icon: 'messageQuestion',
    iconCls:
      'border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    glow: 'bg-amber-500/10',
    bar: 'from-amber-500 to-yellow-300',
  },
  {
    id: 'vault',
    label: 'Vault Links',
    caption: 'Unique group invite links',
    icon: 'link',
    iconCls: 'border-cyan-200 bg-cyan-50 text-cyan-600 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300',
    glow: 'bg-cyan-500/10',
    bar: 'from-cyan-500 to-sky-300',
  },
];

async function extractBlobError(err: unknown): Promise<string> {
  const fallback = getErrorMessage(err);
  const data = (err as { response?: { data?: unknown } })?.response?.data;
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    try {
      const text = await data.text();
      const parsed = JSON.parse(text) as { detail?: string };
      if (parsed?.detail) return String(parsed.detail);
    } catch {
      // Keep the axios fallback message.
    }
  }
  return fallback;
}

export default function MarketPage({ onOpenSettings }: Props) {
  const [tab, setTab] = useState<MarketTab>('reports');
  const [campaigns, setCampaigns] = useState<CampaignOption[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [selected, setSelected] = useState<ReportDetail | null>(null);
  const [review, setReview] = useState<ReviewRow[]>([]);
  const [unclassified, setUnclassified] = useState<ReviewRow[]>([]);
  const [vault, setVault] = useState<VaultRow[]>([]);

  const [initialLoading, setInitialLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [reportsRefreshing, setReportsRefreshing] = useState(false);
  const [reviewRefreshing, setReviewRefreshing] = useState(false);
  const [unclassifiedRefreshing, setUnclassifiedRefreshing] = useState(false);
  const [vaultRefreshing, setVaultRefreshing] = useState(false);
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [mobileReportOpen, setMobileReportOpen] = useState(false);

  const [error, setError] = useState<MarketError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const showNotice = (message: string) => {
    setNotice(message);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 4200);
  };

  useEffect(() => {
    return () => {
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadInitial = async () => {
      setInitialLoading(true);
      setError(null);
      const results = await Promise.allSettled([
        api.get<ReportRow[]>('/market/reports'),
        api.get<ReviewRow[]>('/market/review?limit=100'),
        api.get<ReviewRow[]>('/market/unclassified?limit=100'),
        api.get<VaultRow[]>('/market/vault'),
      ]);
      if (cancelled) return;

      const [rep, rev, unc, vaultRes] = results;
      if (rep.status === 'fulfilled') setReports(Array.isArray(rep.value.data) ? rep.value.data : []);
      if (rev.status === 'fulfilled') setReview(Array.isArray(rev.value.data) ? rev.value.data : []);
      if (unc.status === 'fulfilled') {
        setUnclassified(Array.isArray(unc.value.data) ? unc.value.data : []);
      }
      if (vaultRes.status === 'fulfilled') {
        setVault(Array.isArray(vaultRes.value.data) ? vaultRes.value.data : []);
      }
      const firstFailure = results.find((result) => result.status === 'rejected');
      if (firstFailure && firstFailure.status === 'rejected') {
        setError({ area: 'page', message: getErrorMessage(firstFailure.reason) });
      }
      setInitialLoading(false);
    };
    void loadInitial();

    api
      .get<CampaignOption[]>('/campaigns')
      .then((res) => {
        if (!cancelled) setCampaigns(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {
        if (!cancelled) setCampaigns([]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const summaryCounts = useMemo<Record<MarketTab, number>>(
    () => ({
      reports: reports.length,
      review: review.length,
      unclassified: unclassified.length,
      vault: vault.length,
    }),
    [reports.length, review.length, unclassified.length, vault.length],
  );

  const reportsError = error?.area === 'reports' ? error.message : null;
  const reportDetailError = error?.area === 'report-detail' ? error.message : null;

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = TABS.findIndex((item) => item.id === tab);
    if (currentIndex < 0) return;
    let next = currentIndex;
    if (event.key === 'ArrowRight') next = (currentIndex + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') next = (currentIndex - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = TABS.length - 1;
    else return;
    event.preventDefault();
    const nextTab = TABS[next].id;
    setTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  const generateReport = async (days: number, campaignId: string): Promise<boolean> => {
    if (generating) return false;
    setGenerating(true);
    setError(null);
    try {
      const res = await api.post<ReportDetail>('/market/reports', {
        days,
        campaign_id: campaignId === 'all' ? 'all' : parseInt(campaignId, 10),
      });
      setSelected(res.data);
      setMobileReportOpen(true);
      setTab('reports');
      showNotice('Report generated.');
      try {
        const listRes = await api.get<ReportRow[]>('/market/reports');
        setReports(Array.isArray(listRes.data) ? listRes.data : []);
      } catch {
        // The new report is already open; a later refresh will reconcile the library list.
      }
      return true;
    } catch (err) {
      setError({ area: 'reports', message: getErrorMessage(err) });
      return false;
    } finally {
      setGenerating(false);
    }
  };

  const openReport = async (id: number) => {
    setError(null);
    setDetailLoading(true);
    try {
      const res = await api.get<ReportDetail>(`/market/reports/${id}`);
      setSelected(res.data);
      setMobileReportOpen(true);
    } catch (err) {
      setError({ area: 'reports', message: getErrorMessage(err) });
    } finally {
      setDetailLoading(false);
    }
  };

  const deleteReport = async (id: number): Promise<boolean> => {
    setError(null);
    try {
      await api.delete(`/market/reports/${id}`);
      setReports((prev) => prev.filter((report) => report.id !== id));
      if (selected?.id === id) {
        setSelected(null);
        setMobileReportOpen(false);
      }
      showNotice('Report deleted.');
      return true;
    } catch (err) {
      setError({ area: 'reports', message: getErrorMessage(err) });
      return false;
    }
  };

  const exportReport = async (id: number, kind: ExportKind) => {
    if (exportingKey) return;
    const key = `${id}:${kind}`;
    setExportingKey(key);
    setError(null);
    try {
      const res = await api.get<Blob>(`/market/reports/${id}/${kind}`, { responseType: 'blob' });
      const ext = kind === 'markdown' ? 'md' : kind;
      const url = URL.createObjectURL(res.data);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `market-report-${id}.${ext}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showNotice(`Downloaded ${ext.toUpperCase()} report.`);
    } catch (err) {
      const message = await extractBlobError(err);
      setError({ area: 'report-detail', message });
    } finally {
      setExportingKey(null);
    }
  };

  const refreshReports = async (): Promise<boolean> => {
    setError(null);
    setReportsRefreshing(true);
    try {
      const res = await api.get<ReportRow[]>('/market/reports');
      setReports(Array.isArray(res.data) ? res.data : []);
      showNotice('Reports refreshed.');
      return true;
    } catch (err) {
      setError({ area: 'reports', message: getErrorMessage(err) });
      return false;
    } finally {
      setReportsRefreshing(false);
    }
  };

  const refreshReview = async (): Promise<boolean> => {
    setError(null);
    setReviewRefreshing(true);
    try {
      const res = await api.get<ReviewRow[]>('/market/review?limit=100');
      setReview(Array.isArray(res.data) ? res.data : []);
      showNotice('Spam review queue refreshed.');
      return true;
    } catch (err) {
      setError({ area: 'review', message: getErrorMessage(err) });
      return false;
    } finally {
      setReviewRefreshing(false);
    }
  };

  const refreshUnclassified = async (): Promise<boolean> => {
    setError(null);
    setUnclassifiedRefreshing(true);
    try {
      const res = await api.get<ReviewRow[]>('/market/unclassified?limit=100');
      setUnclassified(Array.isArray(res.data) ? res.data : []);
      showNotice('Unclassified queue refreshed.');
      return true;
    } catch (err) {
      setError({ area: 'unclassified', message: getErrorMessage(err) });
      return false;
    } finally {
      setUnclassifiedRefreshing(false);
    }
  };

  const refreshVault = async (): Promise<boolean> => {
    setError(null);
    setVaultRefreshing(true);
    try {
      const res = await api.get<VaultRow[]>('/market/vault');
      setVault(Array.isArray(res.data) ? res.data : []);
      showNotice('Link vault refreshed.');
      return true;
    } catch (err) {
      setError({ area: 'vault', message: getErrorMessage(err) });
      return false;
    } finally {
      setVaultRefreshing(false);
    }
  };

  const actOnReview = async (id: number, action: ReviewAction): Promise<boolean> => {
    setError(null);
    try {
      await api.post(`/market/review/${id}`, { action });
      setReview((prev) => prev.filter((row) => row.id !== id));
      showNotice(
        action === 'spam'
          ? 'Marked as spam.'
          : action === 'clean'
            ? 'Marked as clean.'
            : 'Kept for later.',
      );
      return true;
    } catch (err) {
      setError({ area: 'review', message: getErrorMessage(err) });
      return false;
    }
  };

  const classifyMessage = async (id: number, intent: string): Promise<boolean> => {
    setError(null);
    try {
      await api.post(`/market/classify/${id}`, { intent });
      setUnclassified((prev) => prev.filter((row) => row.id !== id));
      showNotice(`Intent set to "${intent}".`);
      return true;
    } catch (err) {
      setError({ area: 'unclassified', message: getErrorMessage(err) });
      return false;
    }
  };

  const deleteVaultLink = async (id: number): Promise<boolean> => {
    setError(null);
    try {
      await api.delete(`/market/vault/${id}`);
      setVault((prev) => prev.filter((row) => row.id !== id));
      showNotice('Saved link removed from vault.');
      return true;
    } catch (err) {
      setError({ area: 'vault', message: getErrorMessage(err) });
      return false;
    }
  };

  const clearError = () => setError(null);

  return (
    <div className="space-y-5 pb-10">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-white to-purple-50/70 p-5 shadow-sm dark:border-line/[0.14] dark:bg-gradient-to-br dark:from-surface-3 dark:via-surface-1 dark:to-surface-2 sm:p-6">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-20 -top-24 h-64 w-64 rounded-full bg-accent/10 blur-3xl dark:bg-accent/20"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-28 right-1/4 h-64 w-64 rounded-full bg-cyan-400/10 blur-3xl dark:bg-cyan-500/10"
        />

        <svg
          aria-hidden
          viewBox="0 0 520 220"
          className="pointer-events-none absolute right-0 top-0 hidden h-full w-[48%] opacity-[0.55] dark:opacity-[0.65] lg:block"
          fill="none"
        >
          <defs>
            <linearGradient id="market-hero-line" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgb(var(--accent-rgb))" stopOpacity="0.15" />
              <stop offset="50%" stopColor="rgb(var(--accent-soft-rgb))" stopOpacity="0.9" />
              <stop offset="100%" stopColor="rgb(var(--accent-2-rgb))" stopOpacity="0.8" />
            </linearGradient>
            <linearGradient id="market-hero-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(var(--accent-rgb))" stopOpacity="0.28" />
              <stop offset="100%" stopColor="rgb(var(--accent-rgb))" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="market-hero-bar-up" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#22C55E" stopOpacity="0.35" />
              <stop offset="100%" stopColor="rgb(var(--accent-2-rgb))" stopOpacity="0.9" />
            </linearGradient>
            <linearGradient id="market-hero-bar-down" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#EF4444" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#FB7185" stopOpacity="0.8" />
            </linearGradient>
          </defs>
          {[40, 80, 120, 160, 200].map((y) => (
            <line
              key={y}
              x1="20"
              x2="520"
              y1={y}
              y2={y}
              stroke="currentColor"
              strokeOpacity="0.09"
              className="text-slate-500 dark:text-slate-300"
            />
          ))}
          {[80, 160, 240, 320, 400, 480].map((x) => (
            <line
              key={x}
              x1={x}
              x2={x}
              y1="12"
              y2="215"
              stroke="currentColor"
              strokeOpacity="0.06"
              className="text-slate-500 dark:text-slate-300"
            />
          ))}
          <path
            d="M40 170 C90 150 110 125 150 138 C190 152 210 92 250 104 C292 118 315 72 355 80 C398 88 425 46 480 32 L480 215 L40 215 Z"
            fill="url(#market-hero-fill)"
          />
          <path
            d="M40 170 C90 150 110 125 150 138 C190 152 210 92 250 104 C292 118 315 72 355 80 C398 88 425 46 480 32"
            stroke="url(#market-hero-line)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {[
            { x: 78, up: true, y: 128, h: 39 },
            { x: 112, up: false, y: 122, h: 28 },
            { x: 146, up: true, y: 112, h: 44 },
            { x: 184, up: true, y: 106, h: 36 },
            { x: 220, up: false, y: 84, h: 34 },
            { x: 256, up: true, y: 80, h: 46 },
            { x: 294, up: true, y: 70, h: 40 },
            { x: 332, up: false, y: 60, h: 28 },
            { x: 370, up: true, y: 56, h: 42 },
            { x: 410, up: true, y: 50, h: 48 },
            { x: 448, up: true, y: 40, h: 38 },
          ].map((candle) => (
            <g key={candle.x} opacity="0.75">
              <line
                x1={candle.x}
                x2={candle.x}
                y1={candle.y - 8}
                y2={candle.y + candle.h + 8}
                stroke={candle.up ? 'rgb(var(--accent-2-rgb))' : '#FB7185'}
                strokeOpacity="0.5"
                strokeWidth="1.2"
              />
              <rect
                x={candle.x - 4.5}
                y={candle.y}
                width="9"
                height={candle.h}
                rx="2"
                fill={candle.up ? 'url(#market-hero-bar-up)' : 'url(#market-hero-bar-down)'}
                stroke={candle.up ? 'rgb(var(--accent-2-rgb))' : '#FB7185'}
                strokeOpacity="0.5"
              />
            </g>
          ))}
          <circle cx="250" cy="104" r="4" fill="rgb(var(--accent-soft-rgb))" />
          <circle cx="250" cy="104" r="10" stroke="rgb(var(--accent-soft-rgb))" strokeOpacity="0.35" />
          <circle cx="480" cy="32" r="4" fill="rgb(var(--accent-2-rgb))" />
          <circle cx="480" cy="32" r="11" stroke="rgb(var(--accent-2-rgb))" strokeOpacity="0.35" />
        </svg>

        <div className="relative max-w-2xl">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-purple-700 dark:border-accent/30 dark:bg-accent/10 dark:text-accent-pale">
            <Icon name="barChart" className="h-3.5 w-3.5" />
            Market Intelligence
          </div>
          <h1 className={cx('mt-3 text-2xl font-bold tracking-tight sm:text-3xl', TEXT_PRIMARY)}>
            Market
          </h1>
          <p className={cx('mt-2 max-w-xl text-sm leading-relaxed sm:text-[15px]', TEXT_SECONDARY)}>
            Reports, spam review and group-link vault from captured WhatsApp messages.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-accent-soft" aria-hidden />
              Report snapshots
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-red-400" aria-hidden />
              Moderation queues
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" aria-hidden />
              Invite-link vault
            </span>
          </div>
        </div>
      </section>

      {error?.area === 'page' && (
        <InlineBanner tone="error" message={error.message} onDismiss={clearError} />
      )}

      {/* Real summary cards */}
      <section aria-label="Market overview" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {SUMMARY_CARD_META.map((card) => {
          const active = tab === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setTab(card.id)}
              aria-pressed={active}
              aria-busy={initialLoading}
              className={cx(
                'group relative overflow-hidden rounded-2xl border bg-white p-4 text-left shadow-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 motion-safe:hover:-translate-y-0.5 dark:bg-surface-1',
                active
                  ? 'border-accent/60 shadow-[0_16px_36px_-24px_rgb(var(--accent-rgb)/0.75)] dark:border-accent/60 dark:bg-surface-2'
                  : 'border-slate-200 hover:border-slate-300 dark:border-line/[0.13] dark:hover:border-line/[0.26]',
              )}
            >
              <div
                aria-hidden
                className={cx('pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full blur-2xl', card.glow)}
              />
              <div
                aria-hidden
                className={cx(
                  'absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r transition-opacity',
                  card.bar,
                  active ? 'opacity-100' : 'opacity-0 group-hover:opacity-60',
                )}
              />
              <div className="relative flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className={cx('text-xs font-semibold', TEXT_SECONDARY)}>{card.label}</div>
                  {initialLoading ? (
                    <Skeleton className="mt-2 h-8 w-16" />
                  ) : (
                    <div className={cx('mt-1.5 text-3xl font-bold tabular-nums tracking-tight', TEXT_PRIMARY)}>
                      {summaryCounts[card.id].toLocaleString()}
                    </div>
                  )}
                </div>
                <span className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border', card.iconCls)}>
                  <Icon name={card.icon} className="h-5 w-5" />
                </span>
              </div>
              <p className={cx('relative mt-2 text-[11px] leading-relaxed', TEXT_MUTED)}>
                {initialLoading ? 'Loading latest counts…' : card.caption}
              </p>
              {active && !initialLoading && (
                <span className={cx('relative mt-2 inline-flex items-center gap-1 text-[11px] font-semibold', TEXT_SECONDARY)}>
                  Viewing
                  <Icon name="chevronRight" className="h-3 w-3" />
                </span>
              )}
            </button>
          );
        })}
      </section>

      {/* Segmented tabs */}
      <div
        role="tablist"
        aria-label="Market sections"
        onKeyDown={handleTabKeyDown}
        className={cx(SURFACE, 'flex gap-1.5 overflow-x-auto p-1.5')}
      >
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              ref={(node) => {
                tabRefs.current[item.id] = node;
              }}
              id={`market-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`market-panel-${item.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setTab(item.id)}
              className={cx(
                'inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
                active
                  ? 'bg-gradient-to-r from-accent to-accent-strong text-white shadow-[0_10px_24px_-14px_rgb(var(--accent-rgb)/0.9)]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong',
              )}
            >
              <Icon name={item.icon} className="h-4 w-4" />
              <span>{item.label}</span>
              {!initialLoading && (
                <span
                  className={cx(
                    'rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums',
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-600 dark:bg-surface-3 dark:text-ink-secondary',
                  )}
                >
                  {summaryCounts[item.id].toLocaleString()}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Workspace panels */}
      <div
        id={`market-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`market-tab-${tab}`}
        className="min-w-0"
      >
        {tab === 'reports' && (
          <ReportsWorkspace
            reports={reports}
            selected={selected}
            campaigns={campaigns}
            loading={initialLoading}
            detailLoading={detailLoading}
            generating={generating}
            refreshing={reportsRefreshing}
            exportingKey={exportingKey}
            error={reportsError}
            viewerError={reportDetailError}
            onClearError={clearError}
            onGenerate={generateReport}
            onOpenReport={(id) => void openReport(id)}
            onDeleteReport={deleteReport}
            onRefreshReports={refreshReports}
            onExport={(id, kind) => void exportReport(id, kind)}
            onOpenSettings={onOpenSettings}
            mobileReportOpen={mobileReportOpen}
            onBackToLibrary={() => setMobileReportOpen(false)}
          />
        )}

        {tab === 'review' && (
          <SpamReviewWorkspace
            rows={review}
            loading={initialLoading}
            refreshing={reviewRefreshing}
            error={error?.area === 'review' ? error.message : null}
            onClearError={clearError}
            onAction={actOnReview}
            onRefresh={refreshReview}
            onNotify={showNotice}
          />
        )}

        {tab === 'unclassified' && (
          <UnclassifiedWorkspace
            rows={unclassified}
            loading={initialLoading}
            refreshing={unclassifiedRefreshing}
            error={error?.area === 'unclassified' ? error.message : null}
            onClearError={clearError}
            onClassify={classifyMessage}
            onRefresh={refreshUnclassified}
            onNotify={showNotice}
          />
        )}

        {tab === 'vault' && (
          <VaultWorkspace
            rows={vault}
            loading={initialLoading}
            refreshing={vaultRefreshing}
            error={error?.area === 'vault' ? error.message : null}
            onClearError={clearError}
            onDelete={deleteVaultLink}
            onRefresh={refreshVault}
            onNotify={showNotice}
          />
        )}
      </div>

      {/* Toast */}
      {notice && (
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
              onClick={() => setNotice(null)}
              aria-label="Dismiss notification"
              className="rounded-lg p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-ink-muted dark:hover:bg-surface-3 dark:hover:text-slate-200"
            >
              <Icon name="close" className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

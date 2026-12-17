import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, getErrorMessage } from '../api';
import {
  ActionMenu,
  ConfirmDialog,
  EmptyState,
  Icon,
  InlineBanner,
  INPUT,
  Modal,
  PRIMARY_BTN,
  SECONDARY_BTN,
  Spinner,
  SURFACE,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  cx,
  type IconName,
  type MenuAction,
} from './accounts/ui';
import {
  CheckboxRow,
  CrmHero,
  FILTER_SELECT,
  FilterToolbar,
  FormField,
  HeroPill,
  Pagination,
  SearchField,
  SkeletonCard,
  StatCard,
  Toast,
  useToast,
} from './crm/crmUi';
import {
  CAMPAIGN_TYPES,
  WEEKDAYS,
  campaignStatusMeta,
  campaignTypeMeta,
  formatDateTime,
  formatNumber,
  formatRelative,
  parseTimestamp,
  productStatusMeta,
  repeatSummary,
  type Campaign,
  type CampaignCollection,
  type Client,
  type LiveRun,
  type Product,
  type Target,
} from './crm/crmShared';

const CAMPAIGN_PAGE_SIZE = 8;

type CampaignFormType = 'product_group' | 'product_client' | 'myGroupLink';
type CampaignScope = 'selected' | 'collection' | 'all';
type StatusFilter = 'all' | 'active' | 'isScheduledFor' | 'isRunning' | 'isBusy' | 'isPosted';

type CampaignFormState = {
  name: string;
  type: CampaignFormType;
  productId: number | null;
  autoProduct: boolean;
  selectedTargetIds: number[];
  collectionIds: number[];
  clientIds: number[];
  scope: CampaignScope;
  batchSize: string;
  scheduledTime: string;
  duration: string;
  rePost: boolean;
  repeatPost: boolean;
  frequency: string;
  repeatDay: string;
  repeatTime: string;
  captureReplies: boolean;
  captureDwellSeconds: string;
};

const EMPTY_FORM: CampaignFormState = {
  name: '',
  type: 'product_group',
  productId: null,
  autoProduct: false,
  selectedTargetIds: [],
  collectionIds: [],
  clientIds: [],
  scope: 'selected',
  batchSize: '0',
  scheduledTime: '',
  duration: '60',
  rePost: false,
  repeatPost: false,
  frequency: 'daily',
  repeatDay: '1',
  repeatTime: '',
  captureReplies: false,
  captureDwellSeconds: '30',
};

const TYPE_ACCENTS: Record<
  'purple' | 'blue' | 'emerald',
  { iconTile: string; chip: string; bar: string; soft: string }
> = {
  purple: {
    iconTile:
      'bg-gradient-to-br from-accent to-accent-strong text-white shadow-[0_12px_28px_-14px_rgb(var(--accent-rgb)/0.9)]',
    chip: 'border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300',
    bar: 'from-accent to-accent-soft',
    soft: 'bg-purple-50/70 dark:bg-accent/10',
  },
  blue: {
    iconTile:
      'bg-gradient-to-br from-blue-500 to-cyan-500 text-white shadow-[0_12px_28px_-14px_rgba(59,130,246,0.85)]',
    chip: 'border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300',
    bar: 'from-blue-500 to-cyan-400',
    soft: 'bg-cyan-50/70 dark:bg-cyan-500/10',
  },
  emerald: {
    iconTile:
      'bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-[0_12px_28px_-14px_rgba(16,185,129,0.85)]',
    chip: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    bar: 'from-emerald-500 to-teal-400',
    soft: 'bg-emerald-50/70 dark:bg-emerald-500/10',
  },
};

function FormSection({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description?: string;
  icon: IconName;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-line/[0.12] dark:bg-surface-2/60">
      <div className="mb-3 flex items-start gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-50 text-purple-600 dark:bg-accent/15 dark:text-accent-pale">
          <Icon name={icon} className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h4 className={cx('text-sm font-semibold', TEXT_PRIMARY)}>{title}</h4>
          {description && <p className={cx('mt-0.5 text-[11px] leading-relaxed', TEXT_MUTED)}>{description}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function CampaignStatusBadge({ status }: { status: string }) {
  const meta = campaignStatusMeta(status);
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
        meta.chip,
      )}
    >
      <span
        aria-hidden
        className={cx('h-1.5 w-1.5 rounded-full', meta.dot, meta.pulse && 'motion-safe:animate-pulse')}
      />
      {meta.label}
    </span>
  );
}

function CampaignsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-2" role="status" aria-label="Loading campaigns">
      {Array.from({ length: 4 }).map((_, index) => (
        <SkeletonCard key={index} className="min-h-[220px]" />
      ))}
    </div>
  );
}

type AudienceInfo = { primary: string; detail: string };
type ProductLineInfo = { title: string; detail: string; statusLabel?: string; statusChip?: string };

function CampaignCard({
  campaign,
  productLine,
  audience,
  busy,
  onEdit,
  onRun,
  onStop,
  onCancel,
  onDelete,
  onOpenLive,
}: {
  campaign: Campaign;
  productLine: ProductLineInfo;
  audience: AudienceInfo;
  busy: boolean;
  onEdit: (campaign: Campaign) => void;
  onRun: (campaign: Campaign) => void;
  onStop: (campaign: Campaign) => void;
  onCancel: (campaign: Campaign) => void;
  onDelete: (campaign: Campaign) => void;
  onOpenLive?: (campaignId?: number) => void;
}) {
  const typeMeta = campaignTypeMeta(campaign.campaign_type);
  const accent = TYPE_ACCENTS[typeMeta.accent];
  const running = campaign.status === 'isRunning';
  const menuItems: MenuAction[] = [
    ...(onOpenLive
      ? [
          {
            label: 'Open live view',
            icon: 'eye' as const,
            hint: 'Watch this campaign’s live run',
            onClick: () => onOpenLive(campaign.id),
            disabled: busy,
          },
        ]
      : []),
    ...(!running
      ? [
          {
            label: 'Cancel campaign',
            icon: 'calendar' as const,
            hint: 'Remove its schedule; keep the campaign record',
            onClick: () => onCancel(campaign),
            disabled: busy,
          },
        ]
      : []),
    {
      label: 'Delete campaign',
      icon: 'trash',
      hint: 'Permanently remove this campaign',
      danger: true,
      onClick: () => onDelete(campaign),
      disabled: busy,
    },
  ];

  return (
    <article className={cx(SURFACE, 'group relative flex flex-col overflow-hidden p-4')}>
      <div
        aria-hidden
        className={cx(
          'absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r opacity-70 transition-opacity group-hover:opacity-100',
          accent.bar,
        )}
      />
      <div className="flex items-start gap-3">
        <div className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', accent.iconTile)}>
          <Icon name={typeMeta.icon} className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className={cx('line-clamp-2 text-sm font-semibold leading-snug', TEXT_PRIMARY)}>{campaign.name}</h3>
              <span
                className={cx(
                  'mt-1 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                  accent.chip,
                )}
              >
                {typeMeta.label}
              </span>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <CampaignStatusBadge status={campaign.status} />
              <span className={cx('text-[10px]', TEXT_MUTED)}>
                <span className={cx('font-semibold tabular-nums', TEXT_SECONDARY)}>
                  {formatNumber(campaign.posts_sent ?? 0)}
                </span>{' '}
                posts sent
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 text-xs">
        <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 dark:border-line/[0.1] dark:bg-surface-2">
          <Icon name="package" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-purple-500 dark:text-accent-soft" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={cx('truncate font-semibold', TEXT_PRIMARY)}>{productLine.title}</span>
              {productLine.statusLabel && productLine.statusChip && (
                <span
                  className={cx(
                    'inline-flex shrink-0 items-center rounded-full border px-1.5 py-0 text-[10px] font-semibold',
                    productLine.statusChip,
                  )}
                >
                  {productLine.statusLabel}
                </span>
              )}
            </div>
            <p className={cx('mt-0.5 text-[11px]', TEXT_MUTED)}>{productLine.detail}</p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 dark:border-line/[0.1] dark:bg-surface-2">
          <Icon
            name={campaign.campaign_type === 'product_client' ? 'users' : 'target'}
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-500 dark:text-cyan-300"
          />
          <div className="min-w-0 flex-1">
            <p className={cx('line-clamp-2 font-semibold', TEXT_PRIMARY)}>{audience.primary}</p>
            <p className={cx('mt-0.5 text-[11px]', TEXT_MUTED)}>{audience.detail}</p>
          </div>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-1 gap-x-3 gap-y-2 text-[11px] sm:grid-cols-3">
        <div className="min-w-0">
          <dt className={cx('text-[10px] font-semibold uppercase tracking-wide', TEXT_MUTED)}>Next run</dt>
          <dd className={cx('mt-0.5 font-medium', TEXT_SECONDARY)}>
            {campaign.next_run_at ? formatDateTime(campaign.next_run_at) : 'Manual only'}
          </dd>
          {campaign.next_run_at && (
            <dd className={cx('text-[10px]', TEXT_MUTED)}>{formatRelative(campaign.next_run_at)}</dd>
          )}
        </div>
        <div className="min-w-0">
          <dt className={cx('text-[10px] font-semibold uppercase tracking-wide', TEXT_MUTED)}>Repeat</dt>
          <dd className={cx('mt-0.5 font-medium', TEXT_SECONDARY)}>{repeatSummary(campaign)}</dd>
        </div>
        <div className="min-w-0">
          <dt className={cx('text-[10px] font-semibold uppercase tracking-wide', TEXT_MUTED)}>Last run</dt>
          <dd className={cx('mt-0.5 font-medium', TEXT_SECONDARY)}>
            {campaign.last_run_at ? formatRelative(campaign.last_run_at) || formatDateTime(campaign.last_run_at) : 'Never'}
          </dd>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 dark:border-line/[0.08]">
        {running ? (
          <button
            type="button"
            onClick={() => onStop(campaign)}
            disabled={busy}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 transition hover:bg-orange-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-orange-500/25 dark:bg-orange-500/10 dark:text-orange-300 dark:hover:bg-orange-500/20"
          >
            {busy ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="stop" className="h-3.5 w-3.5" />}
            {busy ? 'Stopping…' : 'Stop'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onRun(campaign)}
            disabled={busy}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-accent to-accent-strong px-3 py-1.5 text-xs font-semibold text-white shadow-[0_10px_24px_-14px_rgb(var(--accent-rgb)/0.9)] transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="play" className="h-3.5 w-3.5" />}
            {busy ? 'Starting…' : campaign.status === 'isPosted' ? 'Run again' : 'Run now'}
          </button>
        )}
        <button
          type="button"
          onClick={() => onEdit(campaign)}
          disabled={busy}
          className={cx(SECONDARY_BTN, 'px-3 py-1.5 text-xs')}
        >
          <Icon name="edit" className="h-3.5 w-3.5" />
          Edit
        </button>
        {onOpenLive && (
          <button
            type="button"
            onClick={() => onOpenLive(campaign.id)}
            disabled={busy}
            className={cx(SECONDARY_BTN, 'px-3 py-1.5 text-xs')}
          >
            <Icon name="eye" className="h-3.5 w-3.5" />
            Live
          </button>
        )}
        <div className="ml-auto">
          <ActionMenu
            label={`More actions for ${campaign.name}`}
            items={menuItems}
            triggerClassName={cx(
              'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong',
              busy && 'pointer-events-none opacity-40',
            )}
          />
        </div>
      </div>
    </article>
  );
}

export default function CampaignsPage({
  onOpenLive,
  platform = 'whatsapp',
}: {
  onOpenLive?: (campaignId?: number) => void;
  platform?: string;
}) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [targets, setTargets] = useState<Target[]>([]);
  const [collections, setCollections] = useState<CampaignCollection[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [liveRun, setLiveRun] = useState<LiveRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const { notice, showNotice, dismissNotice } = useToast();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<CampaignFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [targetPickerSearch, setTargetPickerSearch] = useState('');

  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [skipOpen, setSkipOpen] = useState(false);
  const [liveBusy, setLiveBusy] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Campaign | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Campaign | null>(null);

  const load = async (mode: 'initial' | 'silent' = 'silent') => {
    if (mode === 'initial') setLoading(true);
    try {
      const [c, p, g, b, cl] = await Promise.all([
        api.get<Campaign[]>('/campaigns'),
        api.get<Product[]>('/products'),
        api.get<Target[]>('/targets'),
        api.get<CampaignCollection[]>('/target-collections'),
        api.get<Client[]>('/clients'),
      ]);
      setCampaigns(Array.isArray(c.data) ? c.data : []);
      setProducts(Array.isArray(p.data) ? p.data : []);
      setTargets(Array.isArray(g.data) ? g.data : []);
      setCollections(Array.isArray(b.data) ? b.data : []);
      setClients(Array.isArray(cl.data) ? cl.data : []);
      if (mode === 'initial') setError(null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      if (mode === 'initial') setLoading(false);
    }
  };

  useEffect(() => {
    void load('initial');
  }, []);

  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      try {
        const res = await api.get<{ active: boolean; run: LiveRun | null }>('/live/active');
        if (!stopped) setLiveRun(res.data.active ? res.data.run : null);
      } catch {
        if (!stopped) setLiveRun(null);
      }
    };
    void tick();
    const timer = window.setInterval(() => void tick(), 5000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, []);

  const refreshAll = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const [c, p, g, b, cl, live] = await Promise.all([
        api.get<Campaign[]>('/campaigns'),
        api.get<Product[]>('/products'),
        api.get<Target[]>('/targets'),
        api.get<CampaignCollection[]>('/target-collections'),
        api.get<Client[]>('/clients'),
        api.get<{ active: boolean; run: LiveRun | null }>('/live/active'),
      ]);
      setCampaigns(Array.isArray(c.data) ? c.data : []);
      setProducts(Array.isArray(p.data) ? p.data : []);
      setTargets(Array.isArray(g.data) ? g.data : []);
      setCollections(Array.isArray(b.data) ? b.data : []);
      setClients(Array.isArray(cl.data) ? cl.data : []);
      setLiveRun(live.data.active ? live.data.run : null);
      showNotice('Campaigns refreshed.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setPage(1);
  }, [search, typeFilter, statusFilter, sort]);

  const productById = useMemo(() => new Map(products.map((item) => [item.id, item])), [products]);
  const targetById = useMemo(() => new Map(targets.map((item) => [item.id, item])), [targets]);
  const clientById = useMemo(() => new Map(clients.map((item) => [item.id, item])), [clients]);
  const collectionById = useMemo(() => new Map(collections.map((item) => [item.id, item])), [collections]);

  const audienceFor = (campaign: Campaign): AudienceInfo => {
    if (campaign.campaign_type === 'product_group') {
      if (campaign.target_scope === 'batch' || campaign.target_scope === 'collection') {
        const ids =
          campaign.collection_ids && campaign.collection_ids.length
            ? campaign.collection_ids
            : campaign.batch_ids ?? [];
        const selected = ids.map((id) => collectionById.get(id)).filter(Boolean) as CampaignCollection[];
        const collectionNames = ids.map((id) => collectionById.get(id)?.name ?? `Collection #${id}`);
        const uniqueTargetIds = new Set(selected.flatMap((collection) => collection.target_ids ?? []));
        const perBatch = campaign.batch_size
          ? ` · ${formatNumber(campaign.batch_size)} per batch`
          : '';
        return {
          primary: collectionNames.length ? collectionNames.join(', ') : 'No collections selected',
          detail: `${formatNumber(uniqueTargetIds.size)} unique target${uniqueTargetIds.size === 1 ? '' : 's'} across ${formatNumber(ids.length)} collection${ids.length === 1 ? '' : 's'}${perBatch}`,
        };
      }
      if (campaign.target_scope === 'all') {
        return {
          primary: 'All targets',
          detail: `${campaign.batch_size ? `${formatNumber(campaign.batch_size)} targets per batch` : 'All targets at once'} · batched, no repeats`,
        };
      }
      const ids =
        campaign.target_ids && campaign.target_ids.length
          ? campaign.target_ids
          : campaign.group_id
            ? [campaign.group_id]
            : [];
      const names = ids.map((id) => targetById.get(id)?.name ?? `#${id}`);
      return {
        primary: names.length ? names.join(', ') : 'No targets selected',
        detail: `${formatNumber(ids.length)} selected target${ids.length === 1 ? '' : 's'}${
          campaign.batch_size ? ` · ${formatNumber(campaign.batch_size)} per batch` : ''
        }`,
      };
    }
    if (campaign.campaign_type === 'product_client') {
      if (campaign.target_scope === 'all') {
        return {
          primary: 'All clients',
          detail: `${campaign.batch_size ? `${formatNumber(campaign.batch_size)} clients per batch` : 'All clients at once'} · batched`,
        };
      }
      const ids =
        campaign.client_ids && campaign.client_ids.length
          ? campaign.client_ids
          : campaign.client_id
            ? [campaign.client_id]
            : [];
      const names = ids.map((id) => clientById.get(id)?.name ?? `#${id}`);
      return {
        primary: names.length ? names.join(', ') : 'No clients selected',
        detail: `${formatNumber(ids.length)} selected client${ids.length === 1 ? '' : 's'}${
          campaign.batch_size ? ` · ${formatNumber(campaign.batch_size)} per batch` : ''
        }`,
      };
    }
    return {
      primary: 'My targets with links',
      detail: 'Non-core targets with links; core targets are skipped as destinations',
    };
  };

  const productLineFor = (campaign: Campaign): ProductLineInfo => {
    if (campaign.campaign_type === 'myGroupLink') {
      return {
        title: 'My group link',
        detail: 'Uses my targets that have links as the campaign source',
      };
    }
    if (campaign.auto_product) {
      return {
        title: 'Auto product',
        detail: 'Selected equitably by category at run time',
      };
    }
    const product = campaign.product_id !== null ? productById.get(campaign.product_id) : undefined;
    if (!product) {
      return {
        title: campaign.product_id !== null ? `Product #${campaign.product_id}` : 'No product selected',
        detail: 'Fixed product',
      };
    }
    const meta = productStatusMeta(product.status);
    return {
      title: product.name,
      detail: 'Fixed product',
      statusLabel: meta.label,
      statusChip: meta.chip,
    };
  };

  const counts = useMemo(
    () => ({
      total: campaigns.length,
      active: campaigns.filter((item) => item.status === 'isRunning' || item.status === 'isBusy').length,
      scheduled: campaigns.filter((item) => item.status === 'isScheduledFor').length,
      postsSent: campaigns.reduce((sum, item) => sum + (Number(item.posts_sent) || 0), 0),
    }),
    [campaigns],
  );

  const filteredCampaigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = campaigns.filter((campaign) => {
      if (typeFilter !== 'all' && campaign.campaign_type !== typeFilter) return false;
      if (statusFilter === 'active') {
        if (campaign.status !== 'isRunning' && campaign.status !== 'isBusy') return false;
      } else if (statusFilter !== 'all' && campaign.status !== statusFilter) {
        return false;
      }
      if (q) {
        const typeMeta = campaignTypeMeta(campaign.campaign_type);
        const productLine = productLineFor(campaign);
        const audience = audienceFor(campaign);
        const haystack = [
          campaign.name,
          typeMeta.label,
          productLine.title,
          productLine.detail,
          audience.primary,
          audience.detail,
          campaignStatusMeta(campaign.status).label,
          repeatSummary(campaign),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sort === 'oldest') return a.id - b.id;
      if (sort === 'name-asc') return a.name.localeCompare(b.name);
      if (sort === 'name-desc') return b.name.localeCompare(a.name);
      if (sort === 'posts') return (Number(b.posts_sent) || 0) - (Number(a.posts_sent) || 0) || b.id - a.id;
      if (sort === 'next-run') {
        const ta = a.next_run_at ? parseTimestamp(a.next_run_at) : Number.MAX_SAFE_INTEGER;
        const tb = b.next_run_at ? parseTimestamp(b.next_run_at) : Number.MAX_SAFE_INTEGER;
        return ta - tb || b.id - a.id;
      }
      return b.id - a.id;
    });
  }, [campaigns, search, typeFilter, statusFilter, sort, productById, targetById, clientById, collectionById]);

  const pageCount = Math.max(1, Math.ceil(filteredCampaigns.length / CAMPAIGN_PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visibleCampaigns = filteredCampaigns.slice(
    (safePage - 1) * CAMPAIGN_PAGE_SIZE,
    safePage * CAMPAIGN_PAGE_SIZE,
  );
  const hasFilters = Boolean(
    search.trim() || typeFilter !== 'all' || statusFilter !== 'all' || sort !== 'newest',
  );

  const clearFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setStatusFilter('all');
    setSort('newest');
  };

  /* ── Form helpers ───────────────────────────────────────────────────── */

  const patchForm = (partial: Partial<CampaignFormState>) => {
    setForm((prev) => ({ ...prev, ...partial }));
  };

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setFormError(null);
    setTargetPickerSearch('');
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    resetForm();
  };

  const openCreate = () => {
    resetForm();
    setFormOpen(true);
  };

  const startEdit = (campaign: Campaign) => {
    const campaignTargetIds =
      campaign.target_ids && campaign.target_ids.length
        ? campaign.target_ids
        : campaign.group_id
          ? [campaign.group_id]
          : [];
    const campaignCollectionIds =
      Array.isArray(campaign.collection_ids) && campaign.collection_ids.length
        ? campaign.collection_ids
        : Array.isArray(campaign.batch_ids)
          ? campaign.batch_ids
          : [];
    const campaignClientIds =
      campaign.client_ids && campaign.client_ids.length
        ? campaign.client_ids
        : campaign.client_id
          ? [campaign.client_id]
          : [];
    const savedScope: CampaignScope =
      campaign.target_scope === 'single'
        ? 'selected'
        : campaign.target_scope === 'batch'
          ? 'collection'
          : campaign.target_scope === 'selected' ||
              campaign.target_scope === 'collection' ||
              campaign.target_scope === 'all'
            ? campaign.target_scope
            : 'selected';
    setEditingId(campaign.id);
    setForm({
      name: campaign.name,
      type: (campaign.campaign_type as CampaignFormType) || 'product_group',
      productId: campaign.product_id,
      autoProduct: Boolean(campaign.auto_product),
      selectedTargetIds: campaignTargetIds,
      collectionIds: campaignCollectionIds,
      clientIds: campaignClientIds,
      scope: savedScope,
      batchSize: String(campaign.batch_size ?? 0),
      scheduledTime: (campaign.scheduled_time ?? '').replace(' ', 'T').slice(0, 16),
      duration: String(campaign.duration_minutes ?? 60),
      rePost: Boolean(campaign.rePost),
      repeatPost: Boolean(campaign.repeatPost),
      frequency: campaign.frequency || 'daily',
      repeatDay: String(campaign.repeat_day ?? 1),
      repeatTime: campaign.repeat_time ?? '',
      captureReplies: Boolean(campaign.capture_replies),
      captureDwellSeconds: String(campaign.capture_dwell_seconds ?? 30),
    });
    setTargetPickerSearch('');
    setFormError(null);
    setFormOpen(true);
  };

  const changeType = (value: CampaignFormType) => {
    setForm((prev) => ({
      ...prev,
      type: value,
      scope: value !== 'product_group' && prev.scope === 'collection' ? 'selected' : prev.scope,
    }));
  };

  const eligibleTargets = useMemo(
    () => targets.filter((target) => target.platform === platform),
    [targets, platform],
  );
  const myTargetsWithLinks = useMemo(
    () => eligibleTargets.filter((target) => target.is_my_group && target.link && target.link.trim()),
    [eligibleTargets],
  );
  const targetPickerTerm = targetPickerSearch.trim().toLowerCase();
  const targetPickerOptions = useMemo(() => {
    if (!targetPickerTerm) return eligibleTargets;
    return eligibleTargets.filter((target) =>
      [target.name, target.kind, target.category, target.location, target.link]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(targetPickerTerm),
    );
  }, [eligibleTargets, targetPickerTerm]);

  const selectedCollectionTargetCount = new Set(
    collections
      .filter((collection) => form.collectionIds.includes(collection.id))
      .flatMap((collection) => collection.target_ids ?? []),
  ).size;

  const toggleTarget = (id: number) => {
    setForm((prev) => ({
      ...prev,
      selectedTargetIds: prev.selectedTargetIds.includes(id)
        ? prev.selectedTargetIds.filter((item) => item !== id)
        : [...prev.selectedTargetIds, id],
    }));
  };

  const toggleCollection = (id: number) => {
    setForm((prev) => ({
      ...prev,
      collectionIds: prev.collectionIds.includes(id)
        ? prev.collectionIds.filter((item) => item !== id)
        : [...prev.collectionIds, id],
    }));
  };

  const toggleClient = (id: number) => {
    setForm((prev) => ({
      ...prev,
      clientIds: prev.clientIds.includes(id)
        ? prev.clientIds.filter((item) => item !== id)
        : [...prev.clientIds, id],
    }));
  };

  const saveCampaign = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setError(null);
    if (!form.name.trim()) {
      setFormError('Give the campaign a name.');
      return;
    }
    if (form.type === 'product_group' && form.scope === 'selected' && form.selectedTargetIds.length === 0) {
      setFormError('Select at least one target, or choose “All targets”.');
      return;
    }
    if (form.type === 'product_group' && form.scope === 'collection' && form.collectionIds.length === 0) {
      setFormError('Select at least one target collection.');
      return;
    }
    if (form.type === 'product_client' && form.scope === 'selected' && form.clientIds.length === 0) {
      setFormError('Select at least one client, or choose “All clients”.');
      return;
    }
    if (form.type !== 'myGroupLink' && !form.autoProduct && !form.productId) {
      setFormError('Select a product, or choose “Auto by category”.');
      return;
    }
    if (form.repeatPost && !form.repeatTime && !form.scheduledTime) {
      setFormError('Repeat campaigns need a run time (or a start time).');
      return;
    }

    setSaving(true);
    const payload = {
      name: form.name,
      campaign_type: form.type,
      product_id: form.type === 'myGroupLink' || form.autoProduct ? null : form.productId,
      group_id:
        form.type === 'product_group' && form.scope === 'selected' && form.selectedTargetIds.length === 1
          ? form.selectedTargetIds[0]
          : null,
      target_ids: form.type === 'product_group' && form.scope === 'selected' ? form.selectedTargetIds : [],
      collection_ids: form.type === 'product_group' && form.scope === 'collection' ? form.collectionIds : [],
      batch_ids: form.type === 'product_group' && form.scope === 'collection' ? form.collectionIds : [],
      client_id:
        form.type === 'product_client' && form.scope === 'selected' && form.clientIds.length === 1
          ? form.clientIds[0]
          : null,
      client_ids: form.type === 'product_client' ? form.clientIds : [],
      my_group_link: null,
      scheduled_time: form.scheduledTime || null,
      rePost: form.rePost,
      repeatPost: form.repeatPost,
      frequency: form.repeatPost ? form.frequency : null,
      repeat_day: form.repeatPost ? parseInt(form.repeatDay, 10) || 1 : null,
      repeat_time: form.repeatPost
        ? form.repeatTime || (form.scheduledTime ? form.scheduledTime.slice(11, 16) : null)
        : null,
      target_scope: form.type === 'myGroupLink' ? 'all' : form.scope,
      auto_product: form.type === 'myGroupLink' ? false : form.autoProduct,
      batch_size: parseInt(form.batchSize, 10) || 0,
      duration_minutes: parseInt(form.duration, 10) || 60,
      capture_replies: form.captureReplies,
      capture_dwell_seconds: Math.min(600, Math.max(0, parseInt(form.captureDwellSeconds, 10) || 0)),
    };
    try {
      if (editingId) {
        await api.patch(`/campaigns/${editingId}`, payload);
      } else {
        await api.post('/campaigns', payload);
      }
      const wasEditing = Boolean(editingId);
      setFormOpen(false);
      resetForm();
      await load('silent');
      showNotice(
        wasEditing
          ? 'Campaign updated; its schedule was recalculated.'
          : 'Campaign created; its schedule was generated automatically.',
      );
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  /* ── Campaign actions ───────────────────────────────────────────────── */

  const runCampaign = async (campaign: Campaign) => {
    if (busyId !== null) return;
    setError(null);
    setInfo(null);
    setBusyId(campaign.id);
    try {
      const res = await api.post<{ status: string; message?: string }>(`/campaigns/${campaign.id}/start`);
      if (res.data?.status === 'isBusy') {
        setInfo(
          res.data.message ||
            'Another campaign is running; this one was moved to the next free slot.',
        );
      } else {
        showNotice('Campaign started.');
      }
      await load('silent');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const stopCampaign = async (campaign: Campaign) => {
    if (busyId !== null) return;
    setError(null);
    setBusyId(campaign.id);
    try {
      await api.post(`/campaigns/${campaign.id}/stop`);
      await load('silent');
      showNotice('Campaign stop requested.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setError(null);
    setConfirmLoading(true);
    setBusyId(cancelTarget.id);
    try {
      await api.post(`/campaigns/${cancelTarget.id}/cancel`);
      setCancelTarget(null);
      await load('silent');
      showNotice('Campaign cancelled; its schedule was removed.');
    } catch (err) {
      setError(getErrorMessage(err));
      setCancelTarget(null);
    } finally {
      setConfirmLoading(false);
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setError(null);
    setConfirmLoading(true);
    setBusyId(deleteTarget.id);
    try {
      await api.delete(`/campaigns/${deleteTarget.id}`);
      if (editingId === deleteTarget.id) {
        setFormOpen(false);
        resetForm();
      }
      setDeleteTarget(null);
      await load('silent');
      showNotice('Campaign deleted.');
    } catch (err) {
      setError(getErrorMessage(err));
      setDeleteTarget(null);
    } finally {
      setConfirmLoading(false);
      setBusyId(null);
    }
  };

  const confirmSkip = async () => {
    if (!liveRun) {
      setSkipOpen(false);
      return;
    }
    setError(null);
    setLiveBusy(true);
    try {
      const res = await api.post<{ message?: string }>(`/campaigns/${liveRun.campaign_id}/skip-current`);
      setSkipOpen(false);
      showNotice(res.data?.message ?? 'Skip requested; the runner will move to the next target.');
    } catch (err) {
      setError(getErrorMessage(err));
      setSkipOpen(false);
    } finally {
      setLiveBusy(false);
    }
  };

  const focusCounts = (next: StatusFilter) => {
    setStatusFilter(next);
    setPage(1);
  };

  /* ── Render ─────────────────────────────────────────────────────────── */

  const selectedTargetNames = form.selectedTargetIds.length
    ? `${form.selectedTargetIds.length} selected`
    : '0 selected';
  const liveTargetLabel = liveRun?.current_target?.name ?? 'the current target';
  const liveProgress =
    liveRun && liveRun.counts.total > 0
      ? Math.min(100, Math.max(0, (liveRun.counts.processed / liveRun.counts.total) * 100))
      : 0;

  return (
    <div className="space-y-5 pb-10">
      <CrmHero
        eyebrow="Automation workspace"
        title="Campaigns"
        description="Build publishing runs from products, targets and clients; schedule repeats and watch live execution from one command view."
        icon="megaphone"
        accent="purple"
        badges={
          <>
            <HeroPill
              icon={liveRun ? 'zap' : 'clock'}
              label="Live run"
              value={liveRun ? 'Active' : 'Idle'}
              accent={liveRun ? 'emerald' : 'slate'}
            />
            <HeroPill
              icon="send"
              label="Posts sent"
              value={loading ? '—' : formatNumber(counts.postsSent)}
              accent="amber"
            />
            <HeroPill
              icon="package"
              label="Products"
              value={loading ? '—' : products.length}
              accent="purple"
            />
          </>
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={loading || refreshing}
              className={SECONDARY_BTN}
            >
              {refreshing ? <Spinner /> : <Icon name="refresh" className="h-4 w-4" />}
              Refresh
            </button>
            <button type="button" onClick={openCreate} className={PRIMARY_BTN}>
              <Icon name="plus" className="h-4 w-4" />
              New campaign
            </button>
          </>
        }
      />

      {error && <InlineBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {info && <InlineBanner tone="info" message={info} onDismiss={() => setInfo(null)} />}

      {liveRun && (
        <section
          aria-live="polite"
          aria-label="Active live run"
          className={cx(
            SURFACE,
            'relative overflow-hidden border-emerald-200/80 p-4 dark:border-emerald-500/20',
          )}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-emerald-500/15 blur-3xl"
          />
          <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <span
                    aria-hidden
                    className="h-2 w-2 rounded-full bg-emerald-500 motion-safe:animate-pulse"
                  />
                  Live run
                </span>
                <h2 className={cx('truncate text-sm font-semibold', TEXT_PRIMARY)}>
                  {liveRun.campaign_name ?? `Campaign ${liveRun.campaign_id}`}
                </h2>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
                  {liveRun.status}
                </span>
                {liveRun.phase && (
                  <span className={cx('text-[11px]', TEXT_MUTED)}>Phase: {liveRun.phase}</span>
                )}
              </div>
              <p className={cx('mt-2 text-xs', TEXT_SECONDARY)}>
                {liveRun.current_target ? (
                  <>
                    Now processing{' '}
                    <span className={cx('font-semibold', TEXT_PRIMARY)}>{liveRun.current_target.name}</span>
                    {liveRun.current_target.attempts > 1 ? ` · attempt ${liveRun.current_target.attempts}` : ''}
                  </>
                ) : (
                  'Waiting for the next target…'
                )}
              </p>
              <div className="mt-2.5 h-2 w-full max-w-2xl overflow-hidden rounded-full bg-slate-100 dark:bg-surface-3">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-[width] duration-500"
                  style={{ width: `${liveProgress}%` }}
                />
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                <span className={cx('font-semibold tabular-nums', TEXT_SECONDARY)}>
                  {formatNumber(liveRun.counts.processed)}/{formatNumber(liveRun.counts.total)} processed
                </span>
                <span className="font-medium tabular-nums text-emerald-600 dark:text-emerald-300">
                  {formatNumber(liveRun.counts.sent)} sent
                </span>
                <span className="font-medium tabular-nums text-rose-600 dark:text-rose-300">
                  {formatNumber(liveRun.counts.failed)} missed
                </span>
                <span className="font-medium tabular-nums text-amber-600 dark:text-amber-300">
                  {formatNumber(liveRun.counts.skipped)} skipped
                </span>
                <span className="font-medium tabular-nums text-slate-500 dark:text-ink-secondary">
                  {formatNumber(liveRun.counts.remaining)} remaining
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 lg:shrink-0">
              {onOpenLive && (
                <button
                  type="button"
                  onClick={() => onOpenLive(liveRun.campaign_id)}
                  className={SECONDARY_BTN}
                >
                  <Icon name="eye" className="h-4 w-4" />
                  Open live view
                </button>
              )}
              <button
                type="button"
                onClick={() => setSkipOpen(true)}
                disabled={liveBusy || !liveRun.current_target}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-700 transition hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20"
              >
                {liveBusy ? <Spinner /> : <Icon name="arrowRight" className="h-4 w-4" />}
                {liveBusy ? 'Skipping…' : 'Skip current'}
              </button>
            </div>
          </div>
        </section>
      )}

      <section aria-label="Campaign summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total campaigns"
          value={counts.total}
          caption="All campaign definitions in this account"
          icon="megaphone"
          accent="purple"
          loading={loading}
          active={statusFilter === 'all'}
          onClick={() => focusCounts('all')}
        />
        <StatCard
          label="Active runs"
          value={counts.active}
          caption="Currently running or queued for the next slot"
          icon="play"
          accent="emerald"
          loading={loading}
          active={statusFilter === 'active'}
          onClick={() => focusCounts('active')}
        />
        <StatCard
          label="Scheduled"
          value={counts.scheduled}
          caption="Waiting for their next scheduled start"
          icon="clock"
          accent="blue"
          loading={loading}
          active={statusFilter === 'isScheduledFor'}
          onClick={() => focusCounts('isScheduledFor')}
        />
        <StatCard
          label="Posts sent"
          value={counts.postsSent}
          caption="Total posts recorded across all campaigns"
          icon="send"
          accent="amber"
          loading={loading}
        />
      </section>

      <FilterToolbar>
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Search campaigns, products, targets or clients"
          className="min-w-[220px] sm:min-w-[280px]"
        />
        <select
          value={typeFilter}
          onChange={(event) => setTypeFilter(event.target.value)}
          className={FILTER_SELECT}
          aria-label="Filter by campaign type"
        >
          <option value="all">All types</option>
          {CAMPAIGN_TYPES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
          className={FILTER_SELECT}
          aria-label="Filter by campaign status"
        >
          <option value="all">All statuses</option>
          <option value="active">Active (running or queued)</option>
          <option value="isScheduledFor">Scheduled</option>
          <option value="isRunning">Running</option>
          <option value="isBusy">Queued / busy</option>
          <option value="isPosted">Done</option>
        </select>
        <select
          value={sort}
          onChange={(event) => setSort(event.target.value)}
          className={FILTER_SELECT}
          aria-label="Sort campaigns"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="name-asc">Name A–Z</option>
          <option value="name-desc">Name Z–A</option>
          <option value="next-run">Next run soonest</option>
          <option value="posts">Most posts sent</option>
        </select>
        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-purple-600 transition hover:bg-purple-50 dark:text-accent-soft dark:hover:bg-accent/10"
          >
            <Icon name="close" className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
        <span className={cx('ml-auto hidden items-center gap-1.5 text-xs sm:inline-flex', TEXT_MUTED)}>
          <Icon name="filter" className="h-3.5 w-3.5" />
          {hasFilters
            ? `${filteredCampaigns.length.toLocaleString()} match${filteredCampaigns.length === 1 ? '' : 'es'}`
            : `${campaigns.length.toLocaleString()} total`}
        </span>
      </FilterToolbar>

      {loading ? (
        <CampaignsSkeleton />
      ) : error && campaigns.length === 0 ? (
        <div className={cx(SURFACE, 'p-6')}>
          <EmptyState
            icon="alert"
            title="Could not load campaigns"
            description={error}
            action={
              <button type="button" className={SECONDARY_BTN} onClick={() => void load('initial')}>
                <Icon name="refresh" className="h-4 w-4" />
                Try again
              </button>
            }
          />
        </div>
      ) : filteredCampaigns.length === 0 ? (
        <div className={cx(SURFACE, 'p-6')}>
          {campaigns.length === 0 ? (
            <EmptyState
              icon="megaphone"
              title="No campaigns yet"
              description="Create a campaign to publish products to targets or clients, then schedule or run it manually."
              action={
                <button type="button" className={PRIMARY_BTN} onClick={openCreate}>
                  <Icon name="plus" className="h-4 w-4" />
                  New campaign
                </button>
              }
            />
          ) : (
            <EmptyState
              icon="search"
              title="No campaigns match these filters"
              description="Try a different name, type, status or sort combination."
              action={
                <button type="button" className={SECONDARY_BTN} onClick={clearFilters}>
                  <Icon name="close" className="h-4 w-4" />
                  Clear filters
                </button>
              }
            />
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {visibleCampaigns.map((campaign) => (
              <CampaignCard
                key={campaign.id}
                campaign={campaign}
                productLine={productLineFor(campaign)}
                audience={audienceFor(campaign)}
                busy={busyId === campaign.id}
                onEdit={startEdit}
                onRun={(item) => void runCampaign(item)}
                onStop={(item) => void stopCampaign(item)}
                onCancel={setCancelTarget}
                onDelete={setDeleteTarget}
                onOpenLive={onOpenLive}
              />
            ))}
          </div>
          <Pagination
            page={safePage}
            pageSize={CAMPAIGN_PAGE_SIZE}
            total={filteredCampaigns.length}
            onPageChange={setPage}
          />
        </>
      )}

      {/* Campaign create / edit modal */}
      <Modal
        open={formOpen}
        onClose={closeForm}
        title={editingId ? 'Edit campaign' : 'New campaign'}
        description={
          editingId
            ? 'Update campaign details and audience. Saving recalculates its schedule.'
            : 'Configure what to publish, who receives it and when the campaign runs.'
        }
        size="xl"
        busy={saving}
        footer={
          <>
            <button type="button" className={SECONDARY_BTN} onClick={closeForm} disabled={saving}>
              Cancel
            </button>
            <button
              type="submit"
              form="campaign-form"
              className={PRIMARY_BTN}
              disabled={saving || !form.name.trim()}
            >
              {saving ? <Spinner /> : <Icon name={editingId ? 'check' : 'plus'} className="h-4 w-4" />}
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Create campaign'}
            </button>
          </>
        }
      >
        <form id="campaign-form" onSubmit={saveCampaign} className="space-y-4">
          {formError && <InlineBanner tone="error" message={formError} onDismiss={() => setFormError(null)} />}

          <FormSection
            title="Campaign basics"
            description="Name the campaign and choose what kind of publishing run it represents."
            icon="megaphone"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Campaign name" required>
                <input
                  className={INPUT}
                  data-autofocus
                  placeholder="e.g. Weekend product blast"
                  value={form.name}
                  onChange={(event) => patchForm({ name: event.target.value })}
                />
              </FormField>
              <FormField label="Campaign type" required>
                <select
                  className={INPUT}
                  value={form.type}
                  onChange={(event) => changeType(event.target.value as CampaignFormType)}
                >
                  {CAMPAIGN_TYPES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
            <p className={cx('mt-2 text-[11px] leading-relaxed', TEXT_MUTED)}>
              {campaignTypeMeta(form.type).caption}
            </p>

            {form.type === 'myGroupLink' ? (
              <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs dark:border-emerald-500/20 dark:bg-emerald-500/10">
                <Icon name="link" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                <p className={cx('leading-relaxed', TEXT_SECONDARY)}>
                  Uses only “My targets” that have a link{' '}
                  <span className={cx('font-bold tabular-nums', TEXT_PRIMARY)}>{myTargetsWithLinks.length}</span>{' '}
                  ready. Core targets are skipped as destinations.
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label
                    className={cx(
                      'flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm transition',
                      !form.autoProduct
                        ? 'border-accent/50 bg-accent/5 dark:bg-accent/10'
                        : 'border-slate-200 hover:border-slate-300 dark:border-line/[0.14] dark:hover:border-line/[0.26]',
                    )}
                  >
                    <input
                      type="radio"
                      name="product-mode"
                      checked={!form.autoProduct}
                      onChange={() => patchForm({ autoProduct: false })}
                      className="mt-0.5 h-4 w-4 accent-accent"
                    />
                    <span>
                      <span className={cx('block font-medium', TEXT_PRIMARY)}>Fixed product</span>
                      <span className={cx('mt-0.5 block text-[11px]', TEXT_MUTED)}>
                        Publish one selected product for every recipient.
                      </span>
                    </span>
                  </label>
                  <label
                    className={cx(
                      'flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm transition',
                      form.autoProduct
                        ? 'border-accent/50 bg-accent/5 dark:bg-accent/10'
                        : 'border-slate-200 hover:border-slate-300 dark:border-line/[0.14] dark:hover:border-line/[0.26]',
                    )}
                  >
                    <input
                      type="radio"
                      name="product-mode"
                      checked={form.autoProduct}
                      onChange={() => patchForm({ autoProduct: true })}
                      className="mt-0.5 h-4 w-4 accent-accent"
                    />
                    <span>
                      <span className={cx('block font-medium', TEXT_PRIMARY)}>Auto by category</span>
                      <span className={cx('mt-0.5 block text-[11px]', TEXT_MUTED)}>
                        Let the runner pick products equitably by category.
                      </span>
                    </span>
                  </label>
                </div>
                {!form.autoProduct && (
                  <FormField
                    label="Product"
                    required
                    hint={
                      products.length === 0
                        ? 'No products yet. Add products on the Products page or use Auto by category.'
                        : 'Products already posted are labelled so you can decide whether Re-post is needed.'
                    }
                  >
                    <select
                      className={INPUT}
                      value={form.productId ?? ''}
                      onChange={(event) =>
                        patchForm({ productId: event.target.value ? Number(event.target.value) : null })
                      }
                    >
                      <option value="">Select product</option>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                          {product.status === 'isPosted' ? ' (posted - needs Re-post)' : ''}
                        </option>
                      ))}
                    </select>
                  </FormField>
                )}
              </div>
            )}
          </FormSection>

          {form.type !== 'myGroupLink' && (
            <FormSection
              title="Audience"
              description="Choose specific recipients, reusable collections, or every available target/client."
              icon={form.type === 'product_client' ? 'users' : 'target'}
            >
              <FormField label={form.type === 'product_client' ? 'Client scope' : 'Target scope'} required>
                <select
                  className={INPUT}
                  value={form.scope}
                  onChange={(event) => patchForm({ scope: event.target.value as CampaignScope })}
                >
                  {form.type === 'product_group' ? (
                    <>
                      <option value="selected">Selected targets</option>
                      <option value="collection">Target collections</option>
                      <option value="all">All targets (batched, no repeats)</option>
                    </>
                  ) : (
                    <>
                      <option value="selected">Selected clients</option>
                      <option value="all">All clients (batched)</option>
                    </>
                  )}
                </select>
              </FormField>

              {form.type === 'product_group' && form.scope === 'selected' && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-line/[0.12] dark:bg-surface-1/60">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className={cx('font-medium', TEXT_SECONDARY)}>
                      Choose one or more targets ({selectedTargetNames})
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        className="font-semibold text-purple-600 hover:underline dark:text-accent-soft"
                        onClick={() =>
                          patchForm({ selectedTargetIds: eligibleTargets.map((target) => target.id) })
                        }
                      >
                        All
                      </button>
                      <button
                        type="button"
                        className="text-slate-500 hover:underline dark:text-ink-secondary"
                        onClick={() => patchForm({ selectedTargetIds: [] })}
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  {eligibleTargets.length > 8 && (
                    <div className="mt-2">
                      <SearchField
                        value={targetPickerSearch}
                        onChange={setTargetPickerSearch}
                        placeholder="Search targets by name, kind, category or location"
                      />
                    </div>
                  )}
                  <div className="mt-2 max-h-[220px] overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5 dark:border-line/[0.1] dark:bg-surface-2">
                    {eligibleTargets.length === 0 ? (
                      <div className={cx('px-2 py-4 text-center text-xs', TEXT_MUTED)}>
                        No {platform} targets yet. Add them on the Targets page.
                      </div>
                    ) : targetPickerOptions.length === 0 ? (
                      <div className={cx('px-2 py-4 text-center text-xs', TEXT_MUTED)}>
                        No targets match this search.
                      </div>
                    ) : (
                      <div className="space-y-0.5">
                        {targetPickerOptions.map((target) => {
                          const checked = form.selectedTargetIds.includes(target.id);
                          return (
                            <label
                              key={target.id}
                              className={cx(
                                'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm transition',
                                checked
                                  ? 'bg-purple-50 dark:bg-accent/10'
                                  : 'hover:bg-slate-50 dark:hover:bg-surface-3',
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleTarget(target.id)}
                                  className="h-4 w-4 shrink-0 accent-accent"
                                />
                                <span className={cx('truncate', TEXT_PRIMARY)}>{target.name}</span>
                              </span>
                              <span className="flex shrink-0 flex-wrap items-center justify-end gap-1 text-[10px]">
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 capitalize text-slate-600 dark:bg-surface-3 dark:text-ink-secondary">
                                  {target.kind}
                                </span>
                                {target.is_my_group && (
                                  <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
                                    Mine
                                  </span>
                                )}
                                {target.is_core && (
                                  <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
                                    Core
                                  </span>
                                )}
                                {target.is_silenced && (
                                  <span className="font-semibold text-rose-600 dark:text-rose-300">Silenced</span>
                                )}
                                {!target.is_active && (
                                  <span className="font-semibold text-rose-600 dark:text-rose-300">Disabled</span>
                                )}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  {targetPickerTerm && eligibleTargets.length > 0 && (
                    <p className={cx('mt-1.5 text-[11px]', TEXT_MUTED)}>
                      Showing {targetPickerOptions.length.toLocaleString()} of{' '}
                      {eligibleTargets.length.toLocaleString()} {platform} targets. “All” selects every eligible target.
                    </p>
                  )}
                  {form.selectedTargetIds.length > 1 && (
                    <FormField
                      label="Targets per batch"
                      hint="0 = all selected targets at once."
                      className="mt-3"
                    >
                      <input
                        className={INPUT}
                        type="number"
                        min="0"
                        value={form.batchSize}
                        onChange={(event) => patchForm({ batchSize: event.target.value })}
                      />
                    </FormField>
                  )}
                </div>
              )}

              {form.type === 'product_group' && form.scope === 'collection' && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-line/[0.12] dark:bg-surface-1/60">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className={cx('font-medium', TEXT_SECONDARY)}>
                      Select one or more collections ({form.collectionIds.length} selected)
                    </span>
                    <span className={cx('font-semibold tabular-nums', TEXT_PRIMARY)}>
                      {selectedCollectionTargetCount} unique target
                      {selectedCollectionTargetCount === 1 ? '' : 's'}
                    </span>
                  </div>
                  {collections.length === 0 ? (
                    <div className={cx('mt-2 rounded-lg border border-slate-200 bg-white px-3 py-4 text-center text-xs dark:border-line/[0.1] dark:bg-surface-2', TEXT_MUTED)}>
                      Create target collections on the Targets page to use this scope.
                    </div>
                  ) : (
                    <div className="mt-2 max-h-[200px] space-y-0.5 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5 dark:border-line/[0.1] dark:bg-surface-2">
                      {collections.map((collection) => {
                        const checked = form.collectionIds.includes(collection.id);
                        return (
                          <label
                            key={collection.id}
                            className={cx(
                              'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm transition',
                              checked
                                ? 'bg-purple-50 dark:bg-accent/10'
                                : 'hover:bg-slate-50 dark:hover:bg-surface-3',
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleCollection(collection.id)}
                                className="h-4 w-4 shrink-0 accent-accent"
                              />
                              <span className={cx('truncate', TEXT_PRIMARY)}>{collection.name}</span>
                            </span>
                            <span className={cx('shrink-0 text-[11px] tabular-nums', TEXT_MUTED)}>
                              {collection.target_count} target{collection.target_count === 1 ? '' : 's'}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                  <FormField
                    label="Targets per batch"
                    hint="0 = all targets in each collection batch at once."
                    className="mt-3"
                  >
                    <input
                      className={INPUT}
                      type="number"
                      min="0"
                      value={form.batchSize}
                      onChange={(event) => patchForm({ batchSize: event.target.value })}
                    />
                  </FormField>
                </div>
              )}

              {form.type === 'product_group' && form.scope === 'all' && (
                <FormField
                  label="Targets per batch"
                  hint="0 = all targets at once. All-targets campaigns batch without repeats."
                  className="mt-3"
                >
                  <input
                    className={INPUT}
                    type="number"
                    min="0"
                    value={form.batchSize}
                    onChange={(event) => patchForm({ batchSize: event.target.value })}
                  />
                </FormField>
              )}

              {form.type === 'product_client' && form.scope === 'selected' && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-line/[0.12] dark:bg-surface-1/60">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className={cx('font-medium', TEXT_SECONDARY)}>
                      Choose one or more clients ({form.clientIds.length} selected)
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        className="font-semibold text-purple-600 hover:underline dark:text-accent-soft"
                        onClick={() => patchForm({ clientIds: clients.map((client) => client.id) })}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        className="text-slate-500 hover:underline dark:text-ink-secondary"
                        onClick={() => patchForm({ clientIds: [] })}
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 max-h-[200px] overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5 dark:border-line/[0.1] dark:bg-surface-2">
                    {clients.length === 0 ? (
                      <div className={cx('px-2 py-4 text-center text-xs', TEXT_MUTED)}>
                        No clients yet. Add clients on the Clients page.
                      </div>
                    ) : (
                      <div className="space-y-0.5">
                        {clients.map((client) => {
                          const checked = form.clientIds.includes(client.id);
                          return (
                            <label
                              key={client.id}
                              className={cx(
                                'flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition',
                                checked
                                  ? 'bg-purple-50 dark:bg-accent/10'
                                  : 'hover:bg-slate-50 dark:hover:bg-surface-3',
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleClient(client.id)}
                                className="h-4 w-4 shrink-0 accent-accent"
                              />
                              <span className={cx('truncate', TEXT_PRIMARY)}>{client.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  {form.clientIds.length > 1 && (
                    <FormField label="Clients per batch" hint="0 = all selected clients at once." className="mt-3">
                      <input
                        className={INPUT}
                        type="number"
                        min="0"
                        value={form.batchSize}
                        onChange={(event) => patchForm({ batchSize: event.target.value })}
                      />
                    </FormField>
                  )}
                </div>
              )}

              {form.type === 'product_client' && form.scope === 'all' && (
                <FormField
                  label="Clients per batch"
                  hint="0 = all clients at once. All-clients campaigns batch without repeats."
                  className="mt-3"
                >
                  <input
                    className={INPUT}
                    type="number"
                    min="0"
                    value={form.batchSize}
                    onChange={(event) => patchForm({ batchSize: event.target.value })}
                  />
                </FormField>
              )}
            </FormSection>
          )}

          <FormSection
            title="Delivery & capture"
            description="Control repeat posting and reply capture after publishing."
            icon="sliders"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <CheckboxRow
                checked={form.rePost}
                onChange={(checked) => patchForm({ rePost: checked })}
                title="Re-post even if already posted"
                description="Publish to targets that already received this product."
              />
              <div className="space-y-2">
                <CheckboxRow
                  checked={form.captureReplies}
                  onChange={(checked) => patchForm({ captureReplies: checked })}
                  title="Capture replies after sending"
                  description="Wait after sending, then save the replies seen in this chat."
                />
                <div
                  className={cx(
                    'flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs transition dark:border-line/[0.12]',
                    !form.captureReplies && 'opacity-60',
                  )}
                >
                  <label htmlFor="capture-dwell" className={cx('font-medium', TEXT_SECONDARY)}>
                    Wait
                  </label>
                  <input
                    id="capture-dwell"
                    className={cx(INPUT, 'w-20 py-1 text-center')}
                    type="number"
                    min="0"
                    max="600"
                    value={form.captureDwellSeconds}
                    onChange={(event) => patchForm({ captureDwellSeconds: event.target.value })}
                    disabled={!form.captureReplies}
                  />
                  <span className={TEXT_MUTED}>seconds (0–600) before reading replies.</span>
                </div>
              </div>
            </div>
          </FormSection>

          <FormSection
            title="Schedule & repeat"
            description="Leave the start time empty for manual runs only."
            icon="calendar"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField
                label="Start time"
                hint="Optional. When set, the campaign is scheduled automatically and next run is calculated."
              >
                <input
                  className={INPUT}
                  type="datetime-local"
                  value={form.scheduledTime}
                  onChange={(event) => patchForm({ scheduledTime: event.target.value })}
                />
              </FormField>
              <FormField label="Run window (minutes)" required hint="Maximum duration for this campaign run.">
                <input
                  className={INPUT}
                  type="number"
                  min="5"
                  value={form.duration}
                  onChange={(event) => patchForm({ duration: event.target.value })}
                />
              </FormField>
            </div>

            <div className="mt-3 space-y-3">
              <CheckboxRow
                checked={form.repeatPost}
                onChange={(checked) => patchForm({ repeatPost: checked })}
                title="Repeat this campaign"
                description="Automatically schedule future runs after each completion."
              />
              {form.repeatPost && (
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-line/[0.12] dark:bg-surface-1/60 sm:grid-cols-3">
                  <FormField label="Frequency" required>
                    <select
                      className={INPUT}
                      value={form.frequency}
                      onChange={(event) => patchForm({ frequency: event.target.value })}
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </FormField>
                  {form.frequency === 'weekly' && (
                    <FormField label="Day of week" required>
                      <select
                        className={INPUT}
                        value={form.repeatDay}
                        onChange={(event) => patchForm({ repeatDay: event.target.value })}
                      >
                        {WEEKDAYS.map((day, index) => (
                          <option key={day} value={String(index)}>
                            {day}
                          </option>
                        ))}
                      </select>
                    </FormField>
                  )}
                  {form.frequency === 'monthly' && (
                    <FormField label="Day of month" required hint="1–31">
                      <input
                        className={INPUT}
                        type="number"
                        min="1"
                        max="31"
                        value={form.repeatDay}
                        onChange={(event) => patchForm({ repeatDay: event.target.value })}
                      />
                    </FormField>
                  )}
                  <FormField
                    label="Repeat at"
                    hint={form.scheduledTime ? 'Defaults to the start time hour if left blank.' : 'Required unless a start time is set.'}
                  >
                    <input
                      className={INPUT}
                      type="time"
                      value={form.repeatTime}
                      onChange={(event) => patchForm({ repeatTime: event.target.value })}
                    />
                  </FormField>
                </div>
              )}
            </div>
          </FormSection>
        </form>
      </Modal>

      <ConfirmDialog
        open={skipOpen}
        title="Skip current target?"
        description={`“${liveTargetLabel}” will not be counted as sent or missed. The runner will move to the next target.`}
        confirmLabel="Skip target"
        tone="primary"
        loading={liveBusy}
        onConfirm={() => void confirmSkip()}
        onClose={() => !liveBusy && setSkipOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel campaign?"
        description={
          cancelTarget
            ? `“${cancelTarget.name}” will stop being scheduled and its schedule will be removed. The campaign record stays available for edits or manual runs.`
            : undefined
        }
        confirmLabel="Cancel campaign"
        loading={confirmLoading}
        onConfirm={() => void confirmCancel()}
        onClose={() => !confirmLoading && setCancelTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete campaign?"
        description={
          deleteTarget
            ? `“${deleteTarget.name}” will be removed permanently. Historical run reports and logs are not changed. This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete campaign"
        loading={confirmLoading}
        onConfirm={() => void confirmDelete()}
        onClose={() => !confirmLoading && setDeleteTarget(null)}
      />

      <Toast notice={notice} onClose={dismissNotice} />
    </div>
  );
}

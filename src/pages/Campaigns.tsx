import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Eye,
  LayoutGrid,
  List,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { CAMPAIGN_STATUSES, CHANNELS } from '../../shared/constants';
import type { Campaign, PerformanceRecord } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { useData } from '../hooks/useData';
import { cx, currency, formatDate, percent } from '../lib/format';
import { CampaignFormModal } from '../components/EntityForms';
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingBlock,
  Modal,
  PageHeader,
  Segmented,
  StatusBadge,
} from '../components/ui';

function convRate(c: Campaign): number | null {
  return c.leads > 0 ? (c.conversions / c.leads) * 100 : null;
}

function roi(c: Campaign): number | null {
  return c.amountSpent > 0 ? ((c.revenue - c.amountSpent) / c.amountSpent) * 100 : null;
}

function BudgetBar({ spent, budget }: { spent: number; budget: number }) {
  const pct = budget > 0 ? (spent / budget) * 100 : spent > 0 ? 100 : 0;
  const over = spent > budget && spent > 0;
  const warn = !over && pct >= 85;
  return (
    <div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
        <div
          className={cx('h-full rounded-full transition-all', over ? 'bg-red-500' : warn ? 'bg-amber-500' : 'bg-royal')}
          style={{ width: `${Math.min(100, Math.max(spent > 0 ? 2 : 0, pct))}%` }}
        />
      </div>
    </div>
  );
}

/* ------------------------- Detail modal --------------------------- */

function CampaignDetailModal({
  campaignId,
  onClose,
  onEdit,
  onDelete,
}: {
  campaignId: number;
  onClose: () => void;
  onEdit: (c: Campaign) => void;
  onDelete: (c: Campaign) => void;
}) {
  const { data, loading, error, reload } = useData<{ campaign: Campaign; performance: PerformanceRecord[] }>(
    () => api(`/campaigns/${campaignId}`),
    [campaignId]
  );

  const c = data?.campaign;
  const over = c ? c.amountSpent > c.budget && c.amountSpent > 0 : false;

  return (
    <Modal
      open
      onClose={onClose}
      title={c ? c.name : 'Campaign details'}
      subtitle={c ? `${c.channel} · ${formatDate(c.startDate)} – ${formatDate(c.endDate)}` : undefined}
      size="lg"
      footer={
        c ? (
          <>
            <button
              type="button"
              className="btn btn-ghost mr-auto text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
              onClick={() => onDelete(c)}
            >
              <Trash2 className="h-4 w-4" /> Delete
            </button>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Close
            </button>
            <button type="button" className="btn btn-primary" onClick={() => onEdit(c)}>
              <Pencil className="h-4 w-4" /> Edit campaign
            </button>
          </>
        ) : undefined
      }
    >
      {loading && !data ? (
        <LoadingBlock label="Loading campaign…" />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : c ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={c.status} />
            <span className="badge bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300">{c.channel}</span>
            {over && (
              <span className="badge bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400">
                <AlertTriangle className="h-3 w-3" /> Over budget by {currency(c.amountSpent - c.budget)}
              </span>
            )}
          </div>

          {c.description && <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">{c.description}</p>}

          {c.goals && (
            <div className="rounded-xl bg-gray-50 p-4 dark:bg-gray-800/60">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Campaign goals</p>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-gray-700 dark:text-gray-200">{c.goals}</p>
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Budget</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Budget', value: currency(c.budget) },
                { label: 'Spent', value: currency(c.amountSpent) },
                { label: 'Remaining', value: currency(c.budget - c.amountSpent) },
                { label: 'Revenue attributed', value: currency(c.revenue) },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-gray-200 p-3 dark:border-gray-800">
                  <p className="text-xs muted">{item.label}</p>
                  <p className="mt-1 text-base font-bold text-ink dark:text-white">{item.value}</p>
                </div>
              ))}
            </div>
            <div className="mt-3">
              <BudgetBar spent={c.amountSpent} budget={c.budget} />
              <p className="mt-1.5 text-xs muted">
                {c.budget > 0 ? `${Math.round((c.amountSpent / c.budget) * 100)}% of budget used` : 'No budget set'} · Spend is
                manually entered.
              </p>
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Performance</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                { label: 'Leads', value: String(c.leads) },
                { label: 'Conversions', value: String(c.conversions) },
                { label: 'Conv. rate', value: percent(convRate(c)) },
                { label: 'Cost per lead', value: currency(c.leads > 0 ? c.amountSpent / c.leads : null, 2) },
                { label: 'ROI', value: percent(roi(c)) },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-gray-200 p-3 dark:border-gray-800">
                  <p className="text-xs muted">{item.label}</p>
                  <p className="mt-1 text-base font-bold text-ink dark:text-white">{item.value}</p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Monthly performance records</p>
            {data && data.performance.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
                <table className="w-full min-w-[460px]">
                  <thead className="bg-gray-50 dark:bg-gray-800/60">
                    <tr>
                      <th className="th">Month</th>
                      <th className="th text-right">Leads</th>
                      <th className="th text-right">Conversions</th>
                      <th className="th text-right">Spend</th>
                      <th className="th text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {data.performance.map((p) => (
                      <tr key={p.id}>
                        <td className="td font-medium">{formatDate(p.periodMonth).replace(/ \d+,/, ',')}</td>
                        <td className="td text-right">{p.leads}</td>
                        <td className="td text-right">{p.conversions}</td>
                        <td className="td text-right">{currency(p.spend)}</td>
                        <td className="td text-right">{currency(p.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-gray-200 px-4 py-5 text-center text-sm muted dark:border-gray-700">
                No performance records yet. They are created automatically when the campaign has leads, spend or revenue.
              </p>
            )}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

/* --------------------------- Main page ---------------------------- */

export default function Campaigns() {
  const { toast } = useToast();
  const { data, loading, error, reload } = useData<{ campaigns: Campaign[] }>(() => api('/campaigns'), []);
  const campaigns = data?.campaigns ?? [];

  const [params, setParams] = useSearchParams();
  const detailId = Number(params.get('view')) || null;

  const [view, setView] = useState<'table' | 'cards'>(() => {
    try {
      return localStorage.getItem('mp-campaign-view') === 'cards' ? 'cards' : 'table';
    } catch {
      return 'table';
    }
  });
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('All');
  const [channel, setChannel] = useState('All');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Campaign | null>(null);
  const [deleting, setDeleting] = useState(false);

  const changeView = (v: 'table' | 'cards') => {
    setView(v);
    try {
      localStorage.setItem('mp-campaign-view', v);
    } catch {
      /* ignore */
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (status !== 'All' && c.status !== status) return false;
      if (channel !== 'All' && c.channel !== channel) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [campaigns, query, status, channel]);

  const statusCounts = useMemo(() => {
    const map: Record<string, number> = { All: campaigns.length };
    for (const s of CAMPAIGN_STATUSES) map[s] = campaigns.filter((c) => c.status === s).length;
    return map;
  }, [campaigns]);

  const hasFilters = query.trim() !== '' || status !== 'All' || channel !== 'All';
  const clearFilters = () => {
    setQuery('');
    setStatus('All');
    setChannel('All');
  };

  const openDetail = (id: number) => setParams({ view: String(id) });
  const closeDetail = () => setParams({}, { replace: true });

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (c: Campaign) => {
    setEditing(c);
    setFormOpen(true);
  };

  const handleSaved = (c: Campaign) => {
    const wasEditing = Boolean(editing);
    setFormOpen(false);
    setEditing(null);
    toast(wasEditing ? 'Campaign updated.' : 'Campaign created.');
    void reload(true);
    if (detailId === c.id) {
      /* detail modal re-fetches on its own via remount key below */
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/campaigns/${deleteTarget.id}`, { method: 'DELETE' });
      toast('Campaign deleted.');
      if (detailId === deleteTarget.id) closeDetail();
      setDeleteTarget(null);
      void reload(true);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Campaigns"
        subtitle="Plan, track and compare every marketing campaign in one place."
        actions={
          <>
            <Segmented
              ariaLabel="Campaign view"
              value={view}
              onChange={changeView}
              options={[
                { value: 'table', label: 'Table', icon: List },
                { value: 'cards', label: 'Cards', icon: LayoutGrid },
              ]}
            />
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              <Plus className="h-4 w-4" /> New campaign
            </button>
          </>
        }
      />

      {/* Filters */}
      <div className="card mb-5 p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              className="input pl-9"
              placeholder="Search campaigns by name…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search campaigns by name"
            />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <select className="input sm:w-44" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
              <option value="All">All statuses</option>
              {CAMPAIGN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s} ({statusCounts[s] ?? 0})
                </option>
              ))}
            </select>
            <select className="input sm:w-48" value={channel} onChange={(e) => setChannel(e.target.value)} aria-label="Filter by channel">
              <option value="All">All channels</option>
              {CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {(['All', ...CAMPAIGN_STATUSES] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(s)}
              className={cx(
                'rounded-full px-3 py-1 text-xs font-semibold transition',
                status === s
                  ? 'bg-navy text-white dark:bg-royal'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
              )}
            >
              {s} <span className="opacity-70">{statusCounts[s] ?? 0}</span>
            </button>
          ))}
          {hasFilters && (
            <button type="button" onClick={clearFilters} className="ml-1 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-royal hover:bg-royal/10 dark:text-blue-400">
              <X className="h-3 w-3" /> Clear filters
            </button>
          )}
        </div>
      </div>

      {loading && !data ? (
        <div className="card">
          <LoadingBlock label="Loading campaigns…" />
        </div>
      ) : error && !data ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : campaigns.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Megaphone}
            title="No campaigns yet"
            message="Create your first campaign to plan a budget, track leads and measure results."
            action={
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                <Plus className="h-4 w-4" /> Create campaign
              </button>
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Search}
            title="No campaigns match your filters"
            message="Try a different search term, status or channel."
            action={
              <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
                Clear filters
              </button>
            }
          />
        </div>
      ) : view === 'table' ? (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">
              <thead className="bg-gray-50/80 dark:bg-gray-800/40">
                <tr>
                  <th className="th">Campaign</th>
                  <th className="th">Channel</th>
                  <th className="th">Status</th>
                  <th className="th text-right">Budget</th>
                  <th className="th text-right">Spent</th>
                  <th className="th text-right">Leads</th>
                  <th className="th text-right">Conv. rate</th>
                  <th className="th text-right">ROI</th>
                  <th className="th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {filtered.map((c) => {
                  const over = c.amountSpent > c.budget && c.amountSpent > 0;
                  return (
                    <tr key={c.id} className="transition hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                      <td className="td max-w-[260px] whitespace-normal">
                        <button type="button" onClick={() => openDetail(c.id)} className="text-left font-semibold text-ink hover:text-royal dark:text-white dark:hover:text-blue-400">
                          {c.name}
                        </button>
                        <p className="mt-0.5 text-xs muted">
                          {formatDate(c.startDate, 'short')} – {formatDate(c.endDate, 'short')}
                        </p>
                      </td>
                      <td className="td text-gray-600 dark:text-gray-300">{c.channel}</td>
                      <td className="td">
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="td text-right font-medium">{currency(c.budget)}</td>
                      <td className="td text-right">
                        <span className={cx('font-medium', over && 'text-red-600 dark:text-red-400')}>{currency(c.amountSpent)}</span>
                        {over && (
                          <span className="ml-1 inline-flex align-middle text-red-500" title="Over budget">
                            <AlertTriangle className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </td>
                      <td className="td text-right font-medium">{c.leads}</td>
                      <td className="td text-right">{percent(convRate(c))}</td>
                      <td className={cx('td text-right font-medium', roi(c) !== null && roi(c)! < 0 && 'text-red-600 dark:text-red-400')}>{percent(roi(c))}</td>
                      <td className="td">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" className="btn btn-ghost btn-icon" onClick={() => openDetail(c.id)} aria-label={`View ${c.name}`} title="View details">
                            <Eye className="h-4 w-4" />
                          </button>
                          <button type="button" className="btn btn-ghost btn-icon" onClick={() => openEdit(c)} aria-label={`Edit ${c.name}`} title="Edit campaign">
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-500/10"
                            onClick={() => setDeleteTarget(c)}
                            aria-label={`Delete ${c.name}`}
                            title="Delete campaign"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-gray-100 px-4 py-2.5 text-xs muted dark:border-gray-800">
            Showing {filtered.length} of {campaigns.length} campaign{campaigns.length === 1 ? '' : 's'}
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((c) => {
            const over = c.amountSpent > c.budget && c.amountSpent > 0;
            const rate = convRate(c);
            const r = roi(c);
            return (
              <article key={c.id} className="card flex min-w-0 flex-col p-5 transition hover:shadow-pop">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <button type="button" onClick={() => openDetail(c.id)} className="text-left text-[15px] font-bold leading-snug text-ink hover:text-royal dark:text-white dark:hover:text-blue-400">
                      {c.name}
                    </button>
                    <p className="mt-1 text-xs muted">
                      {c.channel} · {formatDate(c.startDate, 'short')} – {formatDate(c.endDate, 'short')}
                    </p>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
                {c.description && <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-gray-600 dark:text-gray-300">{c.description}</p>}
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="muted">
                      {currency(c.amountSpent)} of {currency(c.budget)}
                    </span>
                    {over ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400">
                        <AlertTriangle className="h-3 w-3" /> Over budget
                      </span>
                    ) : (
                      <span className="muted">{c.budget > 0 ? `${Math.round((c.amountSpent / c.budget) * 100)}% used` : 'No budget'}</span>
                    )}
                  </div>
                  <BudgetBar spent={c.amountSpent} budget={c.budget} />
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-gray-50 p-3 text-center dark:bg-gray-800/60">
                  <div>
                    <p className="text-xs muted">Leads</p>
                    <p className="mt-0.5 text-sm font-bold text-ink dark:text-white">{c.leads}</p>
                  </div>
                  <div>
                    <p className="text-xs muted">Conv. rate</p>
                    <p className="mt-0.5 text-sm font-bold text-ink dark:text-white">{percent(rate)}</p>
                  </div>
                  <div>
                    <p className="text-xs muted">ROI</p>
                    <p className={cx('mt-0.5 text-sm font-bold', r !== null && r < 0 ? 'text-red-600 dark:text-red-400' : 'text-ink dark:text-white')}>{percent(r)}</p>
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-1.5 border-t border-gray-100 pt-3 dark:border-gray-800">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => openDetail(c.id)}>
                    <Eye className="h-3.5 w-3.5" /> Details
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(c)}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm ml-auto text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                    onClick={() => setDeleteTarget(c)}
                    aria-label={`Delete ${c.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <CampaignFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        initial={editing}
        onSaved={handleSaved}
      />

      {detailId !== null && (
        <CampaignDetailModal
          key={detailId}
          campaignId={detailId}
          onClose={closeDetail}
          onEdit={(c) => {
            closeDetail();
            openEdit(c);
          }}
          onDelete={(c) => {
            closeDetail();
            setDeleteTarget(c);
          }}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete campaign?"
        message={
          deleteTarget
            ? `"${deleteTarget.name}" and its budget and performance records will be removed. Content, leads and tasks linked to it are kept, with no campaign.`
            : ''
        }
        confirmLabel="Delete campaign"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}

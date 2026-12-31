import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  DollarSign,
  Pencil,
  Plus,
  Search,
  Target,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { LEAD_STATUSES, STATUS_COLORS } from '../../shared/constants';
import type { Campaign, Lead } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { useData } from '../hooks/useData';
import { cx, currency, formatDate } from '../lib/format';
import { LeadFormModal } from '../components/EntityForms';
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingBlock,
  PageHeader,
  StatCard,
  StatusBadge,
} from '../components/ui';

type SortKey = 'fullName' | 'company' | 'source' | 'status' | 'estimatedValue' | 'campaignName' | 'dateAdded';

function SortHeader({
  label,
  sortKey,
  sort,
  onSort,
  align = 'left',
}: {
  label: string;
  sortKey: SortKey;
  sort: { key: SortKey; dir: 'asc' | 'desc' };
  onSort: (key: SortKey) => void;
  align?: 'left' | 'right';
}) {
  const active = sort.key === sortKey;
  return (
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      className={cx('inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider transition hover:text-royal dark:hover:text-blue-400', active ? 'text-royal dark:text-blue-400' : 'text-gray-500 dark:text-gray-400')}
      aria-label={`Sort by ${label}`}
    >
      {label}
      {active ? sort.dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" /> : <ChevronsUpDown className="h-3 w-3 opacity-50" />}
    </button>
  );
}

export default function Leads() {
  const { toast } = useToast();
  const { data, loading, error, reload } = useData<{ leads: Lead[] }>(() => api('/leads'), []);
  const { data: campaignsData } = useData<{ campaigns: Campaign[] }>(() => api('/campaigns'), []);
  const leads = data?.leads ?? [];
  const campaigns = campaignsData?.campaigns ?? [];

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('All');
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'dateAdded', dir: 'desc' });
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Lead | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Lead | null>(null);
  const [deleting, setDeleting] = useState(false);

  const pipeline = useMemo(() => {
    return LEAD_STATUSES.map((s) => {
      const list = leads.filter((l) => l.status === s);
      return { status: s, count: list.length, value: list.reduce((sum, l) => sum + l.estimatedValue, 0) };
    });
  }, [leads]);

  const stats = useMemo(() => {
    const open = leads.filter((l) => ['New', 'Contacted', 'Qualified'].includes(l.status));
    const converted = leads.filter((l) => l.status === 'Converted');
    return {
      total: leads.length,
      openValue: open.reduce((s, l) => s + l.estimatedValue, 0),
      convertedValue: converted.reduce((s, l) => s + l.estimatedValue, 0),
      conversionRate: leads.length > 0 ? (converted.length / leads.length) * 100 : null,
    };
  }, [leads]);

  const onSort = (key: SortKey) => {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'dateAdded' || key === 'estimatedValue' ? 'desc' : 'asc' }));
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = leads.filter((l) => {
      if (status !== 'All' && l.status !== status) return false;
      if (!q) return true;
      return (
        l.fullName.toLowerCase().includes(q) ||
        l.company.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        (l.campaignName ?? '').toLowerCase().includes(q)
      );
    });
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      const av = a[sort.key] ?? '';
      const bv = b[sort.key] ?? '';
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
      return String(av).localeCompare(String(bv), undefined, { sensitivity: 'base' }) * dir;
    });
  }, [leads, query, status, sort]);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (lead: Lead) => {
    setEditing(lead);
    setFormOpen(true);
  };

  const handleSaved = () => {
    const wasEditing = Boolean(editing);
    setFormOpen(false);
    setEditing(null);
    toast(wasEditing ? 'Lead updated.' : 'Lead added to your pipeline.');
    void reload(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/leads/${deleteTarget.id}`, { method: 'DELETE' });
      toast('Lead deleted.');
      setDeleteTarget(null);
      void reload(true);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const clearFilters = () => {
    setQuery('');
    setStatus('All');
  };

  return (
    <>
      <PageHeader
        title="Leads"
        subtitle="A lightweight CRM for the people interested in your marketing."
        actions={
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <UserPlus className="h-4 w-4" /> Add lead
          </button>
        }
      />

      {loading && !data ? (
        <div className="card">
          <LoadingBlock label="Loading leads…" />
        </div>
      ) : error && !data ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : (
        <div className="space-y-5">
          {/* Stats */}
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard index={0} label="Total leads" value={String(stats.total)} hint="All contacts in your CRM" icon={Users} tone="royal" />
            <StatCard index={1} label="Open pipeline value" value={currency(stats.openValue)} hint="Estimated value of open leads" icon={DollarSign} tone="teal" />
            <StatCard index={2} label="Converted value" value={currency(stats.convertedValue)} hint="Estimated value of converted leads" icon={Target} tone="emerald" />
            <StatCard index={3} label="Lead conversion rate" value={stats.conversionRate === null ? '—' : `${stats.conversionRate.toFixed(1)}%`} hint="Converted ÷ total leads" icon={TrendingUp} tone="amber" />
          </div>

          {/* Pipeline */}
          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-bold text-ink dark:text-white">Sales pipeline</h2>
                <p className="mt-0.5 text-xs muted">Estimated values are manually entered. Click a stage to filter the table.</p>
              </div>
              {status !== 'All' && (
                <button type="button" onClick={() => setStatus('All')} className="text-xs font-semibold text-royal hover:underline dark:text-blue-400">
                  Show all stages
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {pipeline.map((stage, i) => {
                const color = STATUS_COLORS[stage.status] ?? '#64748B';
                const active = status === stage.status;
                return (
                  <button
                    key={stage.status}
                    type="button"
                    onClick={() => setStatus(active ? 'All' : stage.status)}
                    className={cx(
                      'relative overflow-hidden rounded-xl border p-3.5 text-left transition hover:-translate-y-0.5 hover:shadow-card',
                      active ? 'border-royal bg-royal-50 ring-1 ring-royal dark:border-blue-500 dark:bg-blue-500/10 dark:ring-blue-500' : 'border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900'
                    )}
                    aria-pressed={active}
                  >
                    <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: color }} />
                    <span className="flex items-center gap-1.5 text-xs font-semibold" style={{ color }}>
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
                      {stage.status}
                    </span>
                    <span className="mt-1.5 block text-2xl font-extrabold text-ink dark:text-white">{stage.count}</span>
                    <span className="mt-0.5 block text-xs muted">{currency(stage.value)} est. value</span>
                    <span className="mt-1 block text-[10px] font-medium uppercase tracking-wider text-gray-400">Stage {i + 1} of 5</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Filters + table */}
          <div className="card overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-gray-100 p-4 dark:border-gray-800 sm:flex-row sm:items-center sm:p-5">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="search"
                  className="input pl-9"
                  placeholder="Search by name, company, email or campaign…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search leads"
                />
              </div>
              <select className="input sm:w-44" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by lead status">
                <option value="All">All statuses</option>
                {LEAD_STATUSES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>

            {leads.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No leads yet"
                message="Add your first lead to start building a pipeline."
                action={
                  <button type="button" className="btn btn-primary" onClick={openCreate}>
                    <UserPlus className="h-4 w-4" /> Add lead
                  </button>
                }
              />
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={Search}
                title="No leads match your filters"
                message="Try another search term or status."
                action={
                  <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
                    Clear filters
                  </button>
                }
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[980px]">
                    <thead className="bg-gray-50/80 dark:bg-gray-800/40">
                      <tr>
                        <th className="th">
                          <SortHeader label="Lead" sortKey="fullName" sort={sort} onSort={onSort} />
                        </th>
                        <th className="th">Contact</th>
                        <th className="th">
                          <SortHeader label="Source" sortKey="source" sort={sort} onSort={onSort} />
                        </th>
                        <th className="th">
                          <SortHeader label="Status" sortKey="status" sort={sort} onSort={onSort} />
                        </th>
                        <th className="th text-right">
                          <SortHeader label="Est. value" sortKey="estimatedValue" sort={sort} onSort={onSort} />
                        </th>
                        <th className="th">
                          <SortHeader label="Campaign" sortKey="campaignName" sort={sort} onSort={onSort} />
                        </th>
                        <th className="th">
                          <SortHeader label="Date added" sortKey="dateAdded" sort={sort} onSort={onSort} />
                        </th>
                        <th className="th text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {filtered.map((l) => (
                        <tr key={l.id} className="transition hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                          <td className="td max-w-[220px] whitespace-normal">
                            <p className="font-semibold text-ink dark:text-white">{l.fullName}</p>
                            <p className="mt-0.5 truncate text-xs muted">{l.company || 'No company'}</p>
                          </td>
                          <td className="td">
                            <a href={`mailto:${l.email}`} className="block max-w-[220px] truncate text-gray-700 hover:text-royal dark:text-gray-200 dark:hover:text-blue-400">
                              {l.email}
                            </a>
                            <p className="mt-0.5 text-xs muted">{l.phone || 'No phone'}</p>
                          </td>
                          <td className="td text-gray-600 dark:text-gray-300">{l.source}</td>
                          <td className="td">
                            <StatusBadge status={l.status} />
                          </td>
                          <td className="td text-right font-medium">{currency(l.estimatedValue)}</td>
                          <td className="td max-w-[200px]">
                            {l.campaignName ? <span className="block truncate text-gray-600 dark:text-gray-300">{l.campaignName}</span> : <span className="muted">—</span>}
                          </td>
                          <td className="td text-gray-600 dark:text-gray-300">{formatDate(l.dateAdded)}</td>
                          <td className="td">
                            <div className="flex items-center justify-end gap-1">
                              <button type="button" className="btn btn-ghost btn-icon" onClick={() => openEdit(l)} aria-label={`Edit ${l.fullName}`} title="Edit lead">
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-icon text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-500/10"
                                onClick={() => setDeleteTarget(l)}
                                aria-label={`Delete ${l.fullName}`}
                                title="Delete lead"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-2.5 text-xs muted dark:border-gray-800">
                  <span>
                    Showing {filtered.length} of {leads.length} lead{leads.length === 1 ? '' : 's'}
                  </span>
                  <span>Values are manual estimates, not guaranteed revenue.</span>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <LeadFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        initial={editing}
        campaigns={campaigns}
        onSaved={handleSaved}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete lead?"
        message={deleteTarget ? `"${deleteTarget.fullName}"${deleteTarget.company ? ` from ${deleteTarget.company}` : ''} will be permanently removed from your CRM.` : ''}
        confirmLabel="Delete lead"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}

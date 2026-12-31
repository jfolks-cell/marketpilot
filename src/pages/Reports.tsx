import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarRange,
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  Loader2,
  Megaphone,
  SquareCheckBig,
} from 'lucide-react';
import type { AnalyticsResponse, Campaign } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useData } from '../hooks/useData';
import { exportCampaignsCSV, exportReportPDF } from '../lib/reports';
import { addDays, cx, currency, formatDate, number, percent, todayISO } from '../lib/format';
import { EmptyState, ErrorState, LoadingBlock, PageHeader, StatusBadge } from '../components/ui';

const PRESETS = [
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: '6m', label: 'Last 6 months' },
  { value: 'month', label: 'This month' },
  { value: 'year', label: 'This year' },
  { value: 'all', label: 'All time' },
] as const;

type Preset = (typeof PRESETS)[number]['value'] | 'custom';

function firstOfMonth(offsetMonths = 0): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(1);
  d.setMonth(d.getMonth() + offsetMonths);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function rangeForPreset(preset: Preset): { from: string; to: string } {
  const today = todayISO();
  switch (preset) {
    case '30d':
      return { from: addDays(today, -29), to: today };
    case '90d':
      return { from: addDays(today, -89), to: today };
    case '6m':
      return { from: firstOfMonth(-5), to: today };
    case 'month':
      return { from: firstOfMonth(0), to: today };
    case 'year':
      return { from: `${new Date().getFullYear()}-01-01`, to: today };
    case 'all':
      return { from: '2000-01-01', to: today };
    default:
      return { from: firstOfMonth(-5), to: today };
  }
}

function MiniStat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-xl border border-gray-200 p-3.5 dark:border-gray-800">
      <p className="text-xs muted">{label}</p>
      <p className={cx('mt-1 text-lg font-extrabold tracking-tight', tone === 'bad' ? 'text-red-600 dark:text-red-400' : 'text-ink dark:text-white')}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] muted">{hint}</p>}
    </div>
  );
}

export default function Reports() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: campaignsData, loading: campLoading, error: campError, reload: reloadCampaigns } = useData<{ campaigns: Campaign[] }>(
    () => api('/campaigns'),
    []
  );
  const campaigns = campaignsData?.campaigns ?? [];

  const initial = rangeForPreset('6m');
  const [preset, setPreset] = useState<Preset>('6m');
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);

  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    if (campaignsData && !initialized) {
      setSelected(new Set(campaignsData.campaigns.map((c) => c.id)));
      setInitialized(true);
    }
  }, [campaignsData, initialized]);

  const applyPreset = (p: Preset) => {
    setPreset(p);
    const r = rangeForPreset(p);
    setFrom(r.from);
    setTo(r.to);
  };

  const selectedExisting = useMemo(() => campaigns.filter((c) => selected.has(c.id)), [campaigns, selected]);
  const idsKey = useMemo(
    () =>
      selectedExisting
        .map((c) => c.id)
        .sort((a, b) => a - b)
        .join(','),
    [selectedExisting]
  );

  const { data: analytics, loading, error, reload } = useData<AnalyticsResponse | null>(
    () => (idsKey ? api<AnalyticsResponse>(`/analytics?from=${from}&to=${to}&campaignIds=${idsKey}`) : Promise.resolve(null)),
    [from, to, idsKey]
  );

  const toggle = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const selectAll = () => setSelected(new Set(campaigns.map((c) => c.id)));
  const clearAll = () => setSelected(new Set());

  const [csvBusy, setCsvBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const payload = useMemo(() => {
    if (!analytics || selectedExisting.length === 0) return null;
    return {
      analytics,
      isDemo: Boolean(user?.isDemo),
      businessName: user?.isDemo ? 'Northstar Creative Studio (fictional demo business)' : `${user?.name ?? 'MarketPilot user'} — marketing workspace`,
    };
  }, [analytics, selectedExisting.length, user]);

  const handleCSV = () => {
    if (!payload) return;
    setCsvBusy(true);
    try {
      exportCampaignsCSV(payload);
      toast('CSV file downloaded.');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setCsvBusy(false);
    }
  };

  const handlePDF = async () => {
    if (!payload) return;
    setPdfBusy(true);
    try {
      await exportReportPDF(payload);
      toast('PDF report downloaded.');
    } catch (e) {
      toast(`Could not create the PDF: ${errorMessage(e)}`, 'error');
    } finally {
      setPdfBusy(false);
    }
  };

  const canExport = Boolean(payload) && !loading && !pdfBusy && !csvBusy;

  /* Budget summary for selected campaigns */
  const budget = useMemo(() => {
    if (!analytics) return null;
    const total = analytics.campaigns.reduce((s, c) => s + c.budget, 0);
    const over = analytics.campaigns.filter((c) => c.budget > 0 && c.spend > c.budget);
    return { total, remaining: total - analytics.metrics.totalSpend, over };
  }, [analytics]);

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Choose campaigns and a reporting period, preview the results, then export."
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={handleCSV} disabled={!canExport}>
              {csvBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
              Export CSV
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void handlePDF()} disabled={!canExport}>
              {pdfBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Download PDF
            </button>
          </>
        }
      />

      {campLoading && !campaignsData ? (
        <div className="card">
          <LoadingBlock label="Loading campaigns…" />
        </div>
      ) : campError && !campaignsData ? (
        <ErrorState message={campError} onRetry={() => reloadCampaigns()} />
      ) : campaigns.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={FileText}
            title="Nothing to report yet"
            message="Create at least one campaign with budget and results, then come back to build a report."
            action={
              <Link to="/campaigns" className="btn btn-primary">
                Go to campaigns
              </Link>
            }
          />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Builder */}
          <section className="card p-5 sm:p-6">
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Period */}
              <div>
                <h2 className="flex items-center gap-2 text-[15px] font-bold text-ink dark:text-white">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-royal/10 text-xs font-bold text-royal">1</span>
                  <CalendarRange className="h-4 w-4 text-royal" /> Reporting period
                </h2>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {PRESETS.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => applyPreset(p.value)}
                      className={cx(
                        'rounded-full px-3 py-1.5 text-xs font-semibold transition',
                        preset === p.value
                          ? 'bg-navy text-white dark:bg-royal'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
                      )}
                      aria-pressed={preset === p.value}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <div className="min-w-0 flex-1">
                    <label htmlFor="report-from" className="label">
                      From
                    </label>
                    <input
                      id="report-from"
                      type="date"
                      className="input"
                      value={from}
                      max={to}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (!v) return;
                        setPreset('custom');
                        setFrom(v);
                        if (v > to) setTo(v);
                      }}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <label htmlFor="report-to" className="label">
                      To
                    </label>
                    <input
                      id="report-to"
                      type="date"
                      className="input"
                      value={to}
                      min={from}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (!v) return;
                        setPreset('custom');
                        setTo(v);
                        if (v < from) setFrom(v);
                      }}
                    />
                  </div>
                </div>
                <p className="mt-2 text-xs muted">
                  {formatDate(from, 'long')} – {formatDate(to, 'long')}. Performance records are monthly, so the period selects whole months.
                </p>
              </div>

              {/* Campaigns */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-[15px] font-bold text-ink dark:text-white">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-royal/10 text-xs font-bold text-royal">2</span>
                    <Megaphone className="h-4 w-4 text-royal" /> Campaigns
                    <span className="text-xs font-medium muted">
                      ({selectedExisting.length} of {campaigns.length} selected)
                    </span>
                  </h2>
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <button type="button" onClick={selectAll} className="inline-flex items-center gap-1 text-royal hover:underline dark:text-blue-400">
                      <SquareCheckBig className="h-3.5 w-3.5" /> Select all
                    </button>
                    <span className="text-gray-300 dark:text-gray-700">·</span>
                    <button type="button" onClick={clearAll} className="text-gray-500 hover:underline dark:text-gray-400">
                      Clear
                    </button>
                  </div>
                </div>
                <ul className="mt-3 grid max-h-56 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {campaigns.map((c) => {
                    const checked = selected.has(c.id);
                    return (
                      <li key={c.id}>
                        <label
                          className={cx(
                            'flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 transition',
                            checked ? 'border-royal/50 bg-royal-50/60 dark:border-blue-500/40 dark:bg-blue-500/10' : 'border-gray-200 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800/60'
                          )}
                        >
                          <span
                            className={cx(
                              'mt-0.5 flex h-4.5 w-4.5 h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border transition',
                              checked ? 'border-royal bg-royal text-white' : 'border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-900'
                            )}
                            aria-hidden="true"
                          >
                            {checked && <Check className="h-3 w-3" />}
                          </span>
                          <input type="checkbox" className="sr-only" checked={checked} onChange={() => toggle(c.id)} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-ink dark:text-white">{c.name}</span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs muted">
                              {c.channel} · <StatusBadge status={c.status} dot={false} />
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-gray-50 px-4 py-3 text-xs leading-relaxed muted dark:bg-gray-800/60">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-royal" />
              <p>
                Reports always match your stored data. Spend, revenue and results are manually entered or estimated values.{' '}
                {user?.isDemo && 'The demo report is labelled as fictional sample data.'}
              </p>
            </div>
          </section>

          {/* Preview */}
          {selectedExisting.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={FileText}
                title="Select at least one campaign"
                message="Choose one or more campaigns above to preview and export a report."
                action={
                  <button type="button" className="btn btn-secondary btn-sm" onClick={selectAll}>
                    Select all campaigns
                  </button>
                }
              />
            </div>
          ) : loading && !analytics ? (
            <div className="card">
              <LoadingBlock label="Building report preview…" />
            </div>
          ) : error && !analytics ? (
            <ErrorState message={error} onRetry={() => reload()} />
          ) : analytics && budget ? (
            <section className={cx('card min-w-0 overflow-hidden transition-opacity', loading && 'opacity-60')}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-4 dark:border-gray-800 sm:px-6">
                <div>
                  <h2 className="text-[15px] font-bold text-ink dark:text-white">Report preview</h2>
                  <p className="mt-0.5 text-xs muted">
                    {user?.isDemo ? 'Northstar Creative Studio (fictional demo business)' : `${user?.name ?? 'Your'} workspace`} ·{' '}
                    {formatDate(analytics.from)} – {formatDate(analytics.to)}
                  </p>
                </div>
                {user?.isDemo && (
                  <span className="badge bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">Fictional sample data</span>
                )}
              </div>

              <div className="space-y-6 p-5 sm:p-6">
                {/* Summary metrics */}
                <div>
                  <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Performance summary</h3>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <MiniStat label="Campaign spend" value={currency(analytics.metrics.totalSpend)} />
                    <MiniStat label="Leads" value={number(analytics.metrics.totalLeads)} />
                    <MiniStat label="Conversions" value={number(analytics.metrics.totalConversions)} />
                    <MiniStat label="Conversion rate" value={percent(analytics.metrics.conversionRate)} />
                    <MiniStat label="Attributed revenue" value={currency(analytics.metrics.totalRevenue)} />
                    <MiniStat label="ROI" value={percent(analytics.metrics.roi)} tone={analytics.metrics.roi !== null && analytics.metrics.roi < 0 ? 'bad' : undefined} />
                    <MiniStat label="Cost per lead" value={currency(analytics.metrics.costPerLead, 2)} />
                    <MiniStat label="Customer acquisition cost" value={currency(analytics.metrics.cac, 2)} hint={analytics.metrics.cac === null ? 'No conversions in period' : 'Spend ÷ conversions'} />
                  </div>
                </div>

                {/* Budget summary */}
                <div>
                  <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Budget summary</h3>
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <MiniStat label="Allocated budget" value={currency(budget.total)} hint="Selected campaigns" />
                    <MiniStat label="Spend in period" value={currency(analytics.metrics.totalSpend)} />
                    <MiniStat label="Remaining" value={currency(budget.remaining)} hint="Allocation minus period spend" tone={budget.remaining < 0 ? 'bad' : undefined} />
                    <MiniStat
                      label="Over-budget campaigns"
                      value={String(budget.over.length)}
                      hint={budget.over.length > 0 ? budget.over.map((c) => c.name).join(', ') : 'All within budget'}
                      tone={budget.over.length > 0 ? 'bad' : undefined}
                    />
                  </div>
                </div>

                {/* Campaign table */}
                <div>
                  <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Campaign performance</h3>
                  <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
                    <table className="w-full min-w-[980px]">
                      <thead className="bg-gray-50/80 dark:bg-gray-800/40">
                        <tr>
                          <th className="th">Campaign</th>
                          <th className="th">Channel</th>
                          <th className="th">Status</th>
                          <th className="th text-right">Budget</th>
                          <th className="th text-right">Spend</th>
                          <th className="th text-right">Leads</th>
                          <th className="th text-right">Conv.</th>
                          <th className="th text-right">Conv. rate</th>
                          <th className="th text-right">CPL</th>
                          <th className="th text-right">Revenue</th>
                          <th className="th text-right">ROI</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                        {analytics.campaigns.map((c) => (
                          <tr key={c.campaignId}>
                            <td className="td max-w-[220px] whitespace-normal font-semibold text-ink dark:text-white">{c.name}</td>
                            <td className="td text-gray-600 dark:text-gray-300">{c.channel}</td>
                            <td className="td">
                              <StatusBadge status={c.status} />
                            </td>
                            <td className="td text-right">{currency(c.budget)}</td>
                            <td className="td text-right font-medium">{currency(c.spend)}</td>
                            <td className="td text-right">{c.leads}</td>
                            <td className="td text-right">{c.conversions}</td>
                            <td className="td text-right">{percent(c.conversionRate)}</td>
                            <td className="td text-right">{currency(c.costPerLead, 2)}</td>
                            <td className="td text-right">{currency(c.revenue)}</td>
                            <td className={cx('td text-right font-medium', c.roi !== null && c.roi < 0 && 'text-red-600 dark:text-red-400')}>{percent(c.roi)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Channel comparison */}
                <div>
                  <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Channel comparison</h3>
                  {analytics.channels.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-gray-200 px-4 py-5 text-center text-sm muted dark:border-gray-700">
                      No channel data for this period.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
                      <table className="w-full min-w-[820px]">
                        <thead className="bg-gray-50/80 dark:bg-gray-800/40">
                          <tr>
                            <th className="th">Channel</th>
                            <th className="th text-right">Campaigns</th>
                            <th className="th text-right">Spend</th>
                            <th className="th text-right">Share of spend</th>
                            <th className="th text-right">Leads</th>
                            <th className="th text-right">Conversions</th>
                            <th className="th text-right">Conv. rate</th>
                            <th className="th text-right">Revenue</th>
                            <th className="th text-right">ROI</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                          {analytics.channels.map((c) => (
                            <tr key={c.name}>
                              <td className="td font-semibold text-ink dark:text-white">{c.name}</td>
                              <td className="td text-right">{c.campaignCount}</td>
                              <td className="td text-right font-medium">{currency(c.spend)}</td>
                              <td className="td text-right">{percent(c.shareOfSpend)}</td>
                              <td className="td text-right">{c.leads}</td>
                              <td className="td text-right">{c.conversions}</td>
                              <td className="td text-right">{percent(c.conversionRate)}</td>
                              <td className="td text-right">{currency(c.revenue)}</td>
                              <td className={cx('td text-right font-medium', c.roi !== null && c.roi < 0 && 'text-red-600 dark:text-red-400')}>{percent(c.roi)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4 text-xs muted dark:border-gray-800">
                  <FileText className="h-4 w-4" />
                  The PDF includes this summary plus charts for leads, revenue and spend. The CSV contains the campaign table above.
                </div>
              </div>
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}

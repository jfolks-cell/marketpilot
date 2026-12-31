import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  CalendarRange,
  DollarSign,
  Info,
  Percent,
  Receipt,
  Target,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import type { AnalyticsResponse, SeriesPoint } from '../../shared/types';
import { api } from '../lib/api';
import { useData } from '../hooks/useData';
import { addDays, cx, currency, formatDate, percent, todayISO } from '../lib/format';
import {
  ChannelSpendCompareChart,
  ConversionRateChart,
  LeadsConversionsChart,
  RevenueSpendChart,
} from '../components/Charts';
import { EmptyState, ErrorState, LoadingBlock, PageHeader, StatCard, StatusBadge } from '../components/ui';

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

function ChartCard({
  title,
  subtitle,
  legend,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  legend?: { label: string; color: string }[];
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx('card min-w-0 p-5 sm:p-6', className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-ink dark:text-white">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs muted">{subtitle}</p>}
        </div>
        {legend && (
          <div className="flex flex-wrap items-center gap-3 text-xs muted">
            {legend.map((l) => (
              <span key={l.label} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: l.color }} />
                {l.label}
              </span>
            ))}
          </div>
        )}
      </div>
      {children}
    </section>
  );
}

function ChartOrEmpty({ empty, children }: { empty: boolean; children: ReactNode }) {
  if (empty) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
        <BarChart3 className="h-7 w-7 text-gray-300 dark:text-gray-700" />
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400">No performance records in this period</p>
        <p className="max-w-xs text-xs muted">Choose a wider date range, or add results to a campaign to see it here.</p>
      </div>
    );
  }
  return <>{children}</>;
}

export default function Analytics() {
  const initial = rangeForPreset('6m');
  const [preset, setPreset] = useState<Preset>('6m');
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);

  const { data, loading, error, reload } = useData<AnalyticsResponse>(
    () => api(`/analytics?from=${from}&to=${to}`),
    [from, to]
  );

  const applyPreset = (p: Preset) => {
    setPreset(p);
    const r = rangeForPreset(p);
    setFrom(r.from);
    setTo(r.to);
  };

  const campaignsSorted = useMemo(
    () => (data ? [...data.campaigns].sort((a, b) => b.spend - a.spend || b.leads - a.leads) : []),
    [data]
  );

  const hasSeries = Boolean(data && data.series.length > 0);
  const metrics = data?.metrics;

  return (
    <>
      <PageHeader
        title="Analytics"
        subtitle="Measure what works. Every number below is calculated from your stored campaign and performance data."
      />

      {/* Date range */}
      <div className="card mb-5 p-4 sm:p-5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              <CalendarRange className="h-3.5 w-3.5" /> Reporting period
            </p>
            <div className="flex flex-wrap gap-1.5">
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
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div>
              <label htmlFor="analytics-from" className="label">
                From
              </label>
              <input
                id="analytics-from"
                type="date"
                className="input sm:w-40"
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
            <div>
              <label htmlFor="analytics-to" className="label">
                To
              </label>
              <input
                id="analytics-to"
                type="date"
                className="input sm:w-40"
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
        </div>
        <p className="mt-3 border-t border-gray-100 pt-3 text-xs muted dark:border-gray-800">
          Showing {formatDate(from, 'long')} – {formatDate(to, 'long')}
          {preset === 'custom' ? ' (custom range)' : ''}. Performance records are stored per month, so the range selects whole months.
        </p>
      </div>

      {loading && !data ? (
        <div className="card">
          <LoadingBlock label="Calculating analytics…" />
        </div>
      ) : error && !data ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : data && metrics ? (
        <div className={cx('space-y-5 transition-opacity', loading && 'opacity-60')}>
          {/* Metric cards */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            <StatCard index={0} label="Total campaign spend" value={currency(metrics.totalSpend)} hint="Recorded spend in period" icon={Receipt} tone="royal" />
            <StatCard index={1} label="Total leads" value={String(metrics.totalLeads)} hint="Leads in period" icon={Users} tone="teal" />
            <StatCard index={2} label="Total conversions" value={String(metrics.totalConversions)} hint="Conversions in period" icon={Target} tone="violet" />
            <StatCard
              index={3}
              label="Conversion rate"
              value={percent(metrics.conversionRate)}
              hint={metrics.conversionRate === null ? 'Needs at least one lead' : 'Conversions ÷ leads × 100'}
              icon={Percent}
              tone="emerald"
            />
            <StatCard
              index={4}
              label="Cost per lead"
              value={currency(metrics.costPerLead, 2)}
              hint={metrics.costPerLead === null ? 'Needs leads and spend' : 'Spend ÷ total leads'}
              icon={DollarSign}
              tone="amber"
            />
            <StatCard
              index={5}
              label="Customer acquisition cost"
              value={currency(metrics.cac, 2)}
              hint={metrics.cac === null ? 'Not calculated: no conversions' : 'Spend ÷ acquired customers (conversions)'}
              icon={UserCheck}
              tone="royal"
            />
            <StatCard
              index={6}
              label="Return on investment"
              value={percent(metrics.roi)}
              hint={metrics.roi === null ? 'Needs spend to calculate' : `Attributed revenue ${currency(metrics.totalRevenue)}`}
              icon={TrendingUp}
              tone={metrics.roi !== null && metrics.roi < 0 ? 'amber' : 'emerald'}
            />
            <div className="card flex flex-col justify-center gap-1.5 p-5 text-xs leading-relaxed muted">
              <p className="flex items-center gap-1.5 font-semibold text-ink dark:text-white">
                <Info className="h-3.5 w-3.5 text-royal" /> How metrics are calculated
              </p>
              <p>Conversion rate = conversions ÷ leads × 100</p>
              <p>Cost per lead = total spend ÷ total leads</p>
              <p>ROI = (attributed revenue − spend) ÷ spend × 100</p>
              <p>“—” means the metric cannot be calculated safely (for example, dividing by zero).</p>
            </div>
          </div>

          {/* Charts */}
          <div className="grid gap-5 xl:grid-cols-3">
            <ChartCard
              className="xl:col-span-2"
              title="Spend vs. attributed revenue"
              subtitle="Monthly totals within the selected period"
              legend={[
                { label: 'Attributed revenue', color: '#2563EB' },
                { label: 'Marketing spend', color: '#14B8A6' },
              ]}
            >
              <ChartOrEmpty empty={!hasSeries}>
                <RevenueSpendChart data={data.series} />
              </ChartOrEmpty>
            </ChartCard>
            <ChartCard title="Conversion rate trend" subtitle="Conversions ÷ leads per month (%)">
              <ChartOrEmpty empty={!hasSeries}>
                <ConversionRateChart data={data.series} />
              </ChartOrEmpty>
            </ChartCard>
            <ChartCard
              title="Leads & conversions"
              subtitle="Monthly totals"
              legend={[
                { label: 'Leads', color: '#2563EB' },
                { label: 'Conversions', color: '#14B8A6' },
              ]}
            >
              <ChartOrEmpty empty={!hasSeries}>
                <LeadsConversionsChart data={data.series as SeriesPoint[]} />
              </ChartOrEmpty>
            </ChartCard>
            <ChartCard
              className="xl:col-span-2"
              title="Channel performance: spend vs. revenue"
              subtitle="Attributed revenue and spend by marketing channel"
              legend={[
                { label: 'Attributed revenue', color: '#14B8A6' },
                { label: 'Spend', color: '#2563EB' },
              ]}
            >
              <ChartOrEmpty empty={!hasSeries}>
                <ChannelSpendCompareChart data={data.channels.map((c) => ({ channel: c.name, spend: c.spend, revenue: c.revenue }))} />
              </ChartOrEmpty>
            </ChartCard>
          </div>

          {/* Channel breakdown table */}
          <section className="card overflow-hidden">
            <div className="border-b border-gray-100 px-5 py-4 dark:border-gray-800 sm:px-6">
              <h2 className="text-[15px] font-bold text-ink dark:text-white">Channel performance breakdown</h2>
              <p className="mt-0.5 text-xs muted">Channel totals for the selected period</p>
            </div>
            {data.channels.length === 0 ? (
              <EmptyState icon={BarChart3} title="No channel data in this period" compact />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px]">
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
                    {data.channels.map((c) => (
                      <tr key={c.name} className="transition hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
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
          </section>

          {/* Campaign comparison table */}
          <section className="card overflow-hidden">
            <div className="border-b border-gray-100 px-5 py-4 dark:border-gray-800 sm:px-6">
              <h2 className="text-[15px] font-bold text-ink dark:text-white">Campaign performance comparison</h2>
              <p className="mt-0.5 text-xs muted">All campaigns with performance records inside the selected period. Sorted by spend.</p>
            </div>
            {data.campaigns.length === 0 ? (
              <EmptyState
                icon={BarChart3}
                title="No campaigns to analyse yet"
                message="Create a campaign and add results to see performance analytics."
                action={
                  <Link to="/campaigns" className="btn btn-primary btn-sm">
                    Go to campaigns
                  </Link>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1080px]">
                  <thead className="bg-gray-50/80 dark:bg-gray-800/40">
                    <tr>
                      <th className="th">Campaign</th>
                      <th className="th">Channel</th>
                      <th className="th">Status</th>
                      <th className="th text-right">Spend</th>
                      <th className="th text-right">Leads</th>
                      <th className="th text-right">Conversions</th>
                      <th className="th text-right">Conv. rate</th>
                      <th className="th text-right">Cost / lead</th>
                      <th className="th text-right">CAC</th>
                      <th className="th text-right">Revenue</th>
                      <th className="th text-right">ROI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {campaignsSorted.map((c) => (
                      <tr key={c.campaignId} className="transition hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                        <td className="td max-w-[220px] whitespace-normal">
                          <Link to={`/campaigns?view=${c.campaignId}`} className="font-semibold text-ink hover:text-royal dark:text-white dark:hover:text-blue-400">
                            {c.name}
                          </Link>
                        </td>
                        <td className="td text-gray-600 dark:text-gray-300">{c.channel}</td>
                        <td className="td">
                          <StatusBadge status={c.status} />
                        </td>
                        <td className="td text-right font-medium">{currency(c.spend)}</td>
                        <td className="td text-right">{c.leads}</td>
                        <td className="td text-right">{c.conversions}</td>
                        <td className="td text-right">{percent(c.conversionRate)}</td>
                        <td className="td text-right">{currency(c.costPerLead, 2)}</td>
                        <td className="td text-right">{currency(c.cac, 2)}</td>
                        <td className="td text-right">{currency(c.revenue)}</td>
                        <td className={cx('td text-right font-medium', c.roi !== null && c.roi < 0 && 'text-red-600 dark:text-red-400')}>
                          {percent(c.roi)}
                          {c.spend > c.budget && c.budget > 0 && (
                            <span className="ml-1 text-[10px] font-semibold uppercase text-amber-600 dark:text-amber-400" title="Spend exceeds allocated campaign budget">
                              over budget
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="border-t border-gray-100 px-5 py-3 text-xs muted dark:border-gray-800 sm:px-6">
              Spend, conversions and attributed revenue are manually entered or imported values. CAC uses conversions as the count of acquired customers
              and is shown as “—” when there are no conversions.
            </p>
          </section>
        </div>
      ) : null}
    </>
  );
}

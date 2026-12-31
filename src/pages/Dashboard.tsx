import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ListChecks,
  ListPlus,
  Megaphone,
  Plus,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { useData } from '../hooks/useData';
import { currency, formatDate, percent, relativeDue, cx } from '../lib/format';
import type { Campaign, DashboardResponse } from '../../shared/types';
import { ChannelDonut, ConversionRateChart, LeadsByCampaignChart, LeadsConversionsChart, RevenueSpendChart } from '../components/Charts';
import { CampaignFormModal, ContentFormModal, LeadFormModal, TaskFormModal } from '../components/EntityForms';
import { EmptyState, ErrorState, LoadingBlock, PageHeader, StatCard, StatusBadge } from '../components/ui';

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

export default function Dashboard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { data, loading, error, reload } = useData<DashboardResponse>(() => api('/dashboard'), []);
  const { data: campaignsData, reload: reloadCampaigns } = useData<{ campaigns: Campaign[] }>(() => api('/campaigns'), []);
  const campaigns = campaignsData?.campaigns ?? [];

  const [campaignOpen, setCampaignOpen] = useState(false);
  const [leadOpen, setLeadOpen] = useState(false);
  const [contentOpen, setContentOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);

  const refresh = () => {
    void reload(true);
    void reloadCampaigns(true);
  };

  const firstName = user?.name?.split(' ')[0] || 'there';

  const quickActions = [
    {
      label: 'Create Campaign',
      description: 'Plan budget and goals',
      icon: Megaphone,
      color: 'text-royal bg-royal/10 dark:bg-blue-500/15 dark:text-blue-400',
      onClick: () => setCampaignOpen(true),
    },
    {
      label: 'Add Lead',
      description: 'Grow your pipeline',
      icon: UserPlus,
      color: 'text-teal-600 bg-teal/10 dark:text-teal-400 dark:bg-teal-500/15',
      onClick: () => setLeadOpen(true),
    },
    {
      label: 'Schedule Content',
      description: 'Plan a calendar entry',
      icon: CalendarPlus,
      color: 'text-violet-600 bg-violet-100 dark:text-violet-400 dark:bg-violet-500/15',
      onClick: () => setContentOpen(true),
    },
    {
      label: 'Create Task',
      description: 'Track the next step',
      icon: ListPlus,
      color: 'text-amber-600 bg-amber-100 dark:text-amber-400 dark:bg-amber-500/15',
      onClick: () => setTaskOpen(true),
    },
  ];

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`Welcome back, ${firstName}. Here is how ${user?.isDemo ? 'Northstar Creative Studio' : 'your marketing'} is performing.`}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setCampaignOpen(true)}>
            <Plus className="h-4 w-4" /> New campaign
          </button>
        }
      />

      {loading && !data ? (
        <div className="card">
          <LoadingBlock label="Loading your dashboard…" />
        </div>
      ) : error && !data ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : data ? (
        <div className="space-y-5">
          {/* Metric cards */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-6">
            <StatCard
              index={0}
              label="Active campaigns"
              value={String(data.metrics.activeCampaigns)}
              hint={`of ${data.metrics.totalCampaigns} total campaign${data.metrics.totalCampaigns === 1 ? '' : 's'}`}
              icon={Megaphone}
              tone="royal"
            />
            <StatCard
              index={1}
              label="Marketing spend"
              value={currency(data.metrics.totalSpend)}
              hint="Manually recorded spend"
              icon={Wallet}
              tone="teal"
            />
            <StatCard
              index={2}
              label="Leads generated"
              value={String(data.metrics.totalLeads)}
              hint="From campaign results"
              icon={Users}
              tone="violet"
            />
            <StatCard
              index={3}
              label="Avg. conversion rate"
              value={percent(data.metrics.avgConversionRate)}
              hint={data.metrics.avgConversionRate === null ? 'No leads recorded yet' : 'Conversions ÷ leads, all campaigns'}
              icon={TrendingUp}
              tone="emerald"
            />
            <StatCard
              index={4}
              label="Campaign ROI"
              value={percent(data.metrics.campaignRoi)}
              hint={data.metrics.campaignRoi === null ? 'Add spend to calculate ROI' : 'Attributed revenue vs spend'}
              icon={BarChart3}
              tone="amber"
            />
            <StatCard
              index={5}
              label="Upcoming tasks"
              value={String(data.metrics.upcomingTasks)}
              hint={
                data.metrics.overdueTasks > 0 ? (
                  <span className="font-medium text-red-600 dark:text-red-400">{data.metrics.overdueTasks} overdue</span>
                ) : (
                  'No overdue tasks'
                )
              }
              icon={ListChecks}
              tone={data.metrics.overdueTasks > 0 ? 'amber' : 'slate'}
            />
          </div>

          {/* Charts */}
          <div className="grid gap-5 xl:grid-cols-3">
            <ChartCard
              className="xl:col-span-2"
              title="Campaign performance over time"
              subtitle="Attributed revenue and marketing spend, last 6 months"
              legend={[
                { label: 'Attributed revenue', color: '#2563EB' },
                { label: 'Marketing spend', color: '#14B8A6' },
              ]}
            >
              <RevenueSpendChart data={data.series} />
            </ChartCard>
            <ChartCard title="Marketing spend by channel" subtitle="All recorded performance records">
              <ChannelDonut data={data.spendByChannel} />
            </ChartCard>
            <ChartCard
              title="Leads & conversions"
              subtitle="Monthly totals, last 6 months"
              legend={[
                { label: 'Leads', color: '#2563EB' },
                { label: 'Conversions', color: '#14B8A6' },
              ]}
            >
              <LeadsConversionsChart data={data.series} />
            </ChartCard>
            <ChartCard title="Conversion rate trend" subtitle="Conversions ÷ leads per month (%)">
              <ConversionRateChart data={data.series} />
            </ChartCard>
            <ChartCard title="Leads generated by campaign" subtitle="Top campaigns by total leads">
              <LeadsByCampaignChart data={data.leadsByCampaign} />
            </ChartCard>
          </div>

          {/* Recent campaigns + quick actions */}
          <div className="grid gap-5 lg:grid-cols-3">
            <section className="card min-w-0 lg:col-span-2">
              <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800 sm:px-6">
                <div>
                  <h2 className="text-[15px] font-bold text-ink dark:text-white">Recent campaigns</h2>
                  <p className="mt-0.5 text-xs muted">Latest activity in your workspace</p>
                </div>
                <Link to="/campaigns" className="inline-flex items-center gap-1 text-sm link">
                  View all <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {data.recentCampaigns.length === 0 ? (
                <EmptyState
                  icon={Megaphone}
                  title="No campaigns yet"
                  message="Create your first campaign to start tracking budget, leads and conversions."
                  action={
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => setCampaignOpen(true)}>
                      <Plus className="h-3.5 w-3.5" /> Create campaign
                    </button>
                  }
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px]">
                    <thead>
                      <tr className="border-b border-gray-100 dark:border-gray-800">
                        <th className="th">Campaign</th>
                        <th className="th">Channel</th>
                        <th className="th">Status</th>
                        <th className="th text-right">Budget</th>
                        <th className="th text-right">Leads</th>
                        <th className="th text-right">Conv. rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {data.recentCampaigns.map((c) => (
                        <tr key={c.id} className="transition hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                          <td className="td max-w-[230px] whitespace-normal">
                            <Link to={`/campaigns?view=${c.id}`} className="font-semibold text-ink hover:text-royal dark:text-white dark:hover:text-blue-400">
                              {c.name}
                            </Link>
                            <p className="mt-0.5 text-xs muted">
                              {formatDate(c.startDate, 'short')} – {formatDate(c.endDate, 'short')}
                            </p>
                          </td>
                          <td className="td text-gray-600 dark:text-gray-300">{c.channel}</td>
                          <td className="td">
                            <StatusBadge status={c.status} />
                          </td>
                          <td className="td text-right font-medium">{currency(c.budget)}</td>
                          <td className="td text-right font-medium">{c.leads}</td>
                          <td className="td text-right font-medium">
                            {c.leads > 0 ? percent((c.conversions / c.leads) * 100) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="card min-w-0 p-5 sm:p-6">
              <h2 className="text-[15px] font-bold text-ink dark:text-white">Quick actions</h2>
              <p className="mt-0.5 text-xs muted">Jump straight into common tasks</p>
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
                {quickActions.map((a) => (
                  <button
                    key={a.label}
                    type="button"
                    onClick={a.onClick}
                    className="group flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-3 text-left transition hover:-translate-y-0.5 hover:border-royal/40 hover:shadow-card dark:border-gray-700 dark:bg-gray-900 dark:hover:border-blue-500/50"
                  >
                    <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', a.color)}>
                      <a.icon className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-ink dark:text-white">{a.label}</span>
                      <span className="block truncate text-xs muted">{a.description}</span>
                    </span>
                  </button>
                ))}
              </div>
              <div className="mt-4 rounded-xl bg-gray-50 px-3.5 py-3 text-xs leading-relaxed muted dark:bg-gray-800/60">
                <CheckCircle2 className="mr-1.5 inline h-3.5 w-3.5 text-emerald-500" />
                Dashboard metrics update automatically when you add or edit campaigns, tasks, leads or content.
              </div>
            </section>
          </div>

          {/* Upcoming activities */}
          <section className="card min-w-0">
            <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800 sm:px-6">
              <div>
                <h2 className="text-[15px] font-bold text-ink dark:text-white">Upcoming activities</h2>
                <p className="mt-0.5 text-xs muted">Open tasks and scheduled content, soonest first</p>
              </div>
              <div className="flex items-center gap-3">
                <Link to="/tasks" className="hidden items-center gap-1 text-sm link sm:inline-flex">
                  Tasks <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link to="/calendar" className="inline-flex items-center gap-1 text-sm link">
                  Calendar <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
            {data.activities.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="Nothing scheduled"
                message="Create a task or schedule content to see it here."
                compact
                action={
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTaskOpen(true)}>
                    <Plus className="h-3.5 w-3.5" /> Create task
                  </button>
                }
              />
            ) : (
              <ul className="grid gap-x-6 divide-y divide-gray-100 px-5 dark:divide-gray-800 sm:grid-cols-2 sm:px-6 sm:[&>li:nth-child(2)]:border-t-0 lg:grid-cols-2">
                {data.activities.map((a) => {
                  const due = a.kind === 'task' ? relativeDue(a.date || null) : null;
                  return (
                    <li key={a.id} className="min-w-0 py-3.5">
                      <Link to={a.kind === 'task' ? '/tasks' : '/calendar'} className="group flex min-w-0 items-start gap-3">
                        <span
                          className={cx(
                            'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                            a.kind === 'task'
                              ? 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400'
                              : 'bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400'
                          )}
                        >
                          {a.kind === 'task' ? <ListChecks className="h-[18px] w-[18px]" /> : <CalendarDays className="h-[18px] w-[18px]" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-ink group-hover:text-royal dark:text-white dark:group-hover:text-blue-400">{a.title}</span>
                            {a.overdue && (
                              <span className="badge bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400">
                                <AlertTriangle className="h-3 w-3" /> Overdue
                              </span>
                            )}
                          </span>
                          <span className="mt-0.5 block truncate text-xs muted">{a.meta}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className={cx('block text-xs font-semibold', a.overdue ? 'text-red-600 dark:text-red-400' : 'text-gray-600 dark:text-gray-300')}>
                            {a.kind === 'task' ? due?.label : formatDate(a.date, 'short')}
                          </span>
                          <span className="mt-1 inline-block">
                            <StatusBadge status={a.status} dot={false} />
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      ) : null}

      <CampaignFormModal
        open={campaignOpen}
        onClose={() => setCampaignOpen(false)}
        initial={null}
        onSaved={() => {
          setCampaignOpen(false);
          toast('Campaign created.');
          refresh();
        }}
      />
      <LeadFormModal
        open={leadOpen}
        onClose={() => setLeadOpen(false)}
        initial={null}
        campaigns={campaigns}
        onSaved={() => {
          setLeadOpen(false);
          toast('Lead added.');
          refresh();
        }}
      />
      <ContentFormModal
        open={contentOpen}
        onClose={() => setContentOpen(false)}
        initial={null}
        campaigns={campaigns}
        onSaved={() => {
          setContentOpen(false);
          toast('Content entry added to the calendar.');
          refresh();
        }}
      />
      <TaskFormModal
        open={taskOpen}
        onClose={() => setTaskOpen(false)}
        initial={null}
        campaigns={campaigns}
        onSaved={() => {
          setTaskOpen(false);
          toast('Task created.');
          refresh();
        }}
      />
    </>
  );
}

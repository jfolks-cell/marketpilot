import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Pencil,
  PiggyBank,
  Save,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { BudgetRow, BudgetSummary } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { useData } from '../hooks/useData';
import { cx, currency, percent } from '../lib/format';
import { BudgetVsActualChart, ChannelBudgetChart } from '../components/Charts';
import { EmptyState, ErrorState, Field, LoadingBlock, Modal, PageHeader, StatCard, StatusBadge } from '../components/ui';

const PALETTE = ['#2563EB', '#14B8A6', '#8B5CF6', '#F59E0B', '#EC4899', '#10B981', '#6366F1', '#64748B'];

function UtilizationBar({ spent, budget }: { spent: number; budget: number }) {
  const pct = budget > 0 ? (spent / budget) * 100 : spent > 0 ? 100 : 0;
  const over = spent > budget && spent > 0;
  const warn = !over && pct >= 85;
  return (
    <div className="h-1.5 w-full min-w-[70px] overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
      <div
        className={cx('h-full rounded-full transition-all', over ? 'bg-red-500' : warn ? 'bg-amber-500' : 'bg-royal')}
        style={{ width: `${Math.min(100, Math.max(spent > 0 ? 2 : 0, pct))}%` }}
      />
    </div>
  );
}

function SpendModal({
  row,
  onClose,
  onSaved,
}: {
  row: BudgetRow;
  onClose: () => void;
  onSaved: (budget: BudgetSummary, spent: number) => void;
}) {
  const [value, setValue] = useState(String(row.spent));
  const [err, setErr] = useState('');
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);

  const amount = Number(value);
  const valid = value.trim() !== '' && Number.isFinite(amount) && amount >= 0;
  const over = valid && amount > row.budget;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) {
      setErr('Enter an amount of 0 or more.');
      return;
    }
    setErr('');
    setBusy(true);
    setServerError('');
    try {
      const res = await api<{ ok: boolean; budget: BudgetSummary }>(`/campaigns/${row.campaignId}/spend`, {
        method: 'PATCH',
        body: { amountSpent: Math.round(amount * 100) / 100 },
      });
      onSaved(res.budget, amount);
    } catch (e2) {
      setServerError(errorMessage(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Update campaign spending"
      subtitle={row.campaignName}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            <X className="h-4 w-4" /> Cancel
          </button>
          <button type="submit" form="spend-form" className="btn btn-primary" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save spending
          </button>
        </>
      }
    >
      <form id="spend-form" onSubmit={submit} className="space-y-4" noValidate>
        {serverError && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            {serverError}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-gray-50 p-3 dark:bg-gray-800/60">
            <p className="text-xs muted">Allocated budget</p>
            <p className="mt-1 text-lg font-bold text-ink dark:text-white">{currency(row.budget)}</p>
          </div>
          <div className="rounded-xl bg-gray-50 p-3 dark:bg-gray-800/60">
            <p className="text-xs muted">Currently spent</p>
            <p className="mt-1 text-lg font-bold text-ink dark:text-white">{currency(row.spent)}</p>
          </div>
        </div>
        <Field label="Total amount spent (USD)" htmlFor="spend-amount" error={err} hint="Manual value. The latest monthly performance record is adjusted to keep analytics in sync.">
          <input
            id="spend-amount"
            type="number"
            min="0"
            step="0.01"
            className="input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoFocus
          />
        </Field>
        {valid && (
          <div
            className={cx(
              'flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-sm',
              over
                ? 'border border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300'
                : 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300'
            )}
          >
            {over ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
            <p className="leading-relaxed">
              {over
                ? `This is ${currency(amount - row.budget)} over the allocated budget. You can still save it; the budget page will show a warning.`
                : `${currency(Math.max(0, row.budget - amount))} will remain in this campaign's allocation.`}
            </p>
          </div>
        )}
      </form>
    </Modal>
  );
}

export default function Budget() {
  const { toast } = useToast();
  const { data, setData, loading, error, reload } = useData<BudgetSummary>(() => api('/budget'), []);
  const [editRow, setEditRow] = useState<BudgetRow | null>(null);

  const overRows = data ? data.byCampaign.filter((r) => r.overBudget) : [];
  const totalBudget = data?.totalBudget ?? 0;
  const distribution = data
    ? [...data.byCampaign].filter((r) => r.budget > 0).sort((a, b) => b.budget - a.budget).map((r, i) => ({ ...r, color: PALETTE[i % PALETTE.length], share: totalBudget > 0 ? (r.budget / totalBudget) * 100 : 0 }))
    : [];

  const handleSaved = (budget: BudgetSummary, spent: number) => {
    if (!editRow) return;
    setData(budget);
    const over = spent > editRow.budget;
    toast(over ? `Spending saved. ${editRow.campaignName} is now over budget.` : 'Campaign spending updated.', over ? 'info' : 'success');
    setEditRow(null);
  };

  return (
    <>
      <PageHeader
        title="Budget"
        subtitle="Track your marketing budget, see where the money goes and catch overspending early."
        actions={
          data && data.byCampaign.length > 0 ? (
            <button type="button" className="btn btn-secondary" onClick={() => setEditRow(overRows[0] ?? data.byCampaign[0])}>
              <Pencil className="h-4 w-4" /> Update spending
            </button>
          ) : undefined
        }
      />

      {loading && !data ? (
        <div className="card">
          <LoadingBlock label="Loading budget…" />
        </div>
      ) : error && !data ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : data && data.byCampaign.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Wallet}
            title="No budget to track yet"
            message="Budgets come from your campaigns. Create a campaign with a budget to see allocations and spending here."
            action={
              <Link to="/campaigns" className="btn btn-primary">
                Go to campaigns
              </Link>
            }
          />
        </div>
      ) : data ? (
        <div className="space-y-5">
          {/* Summary */}
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard index={0} label="Total marketing budget" value={currency(data.totalBudget)} hint={`Allocated across ${data.byCampaign.length} campaign${data.byCampaign.length === 1 ? '' : 's'}`} icon={Wallet} tone="royal" />
            <StatCard index={1} label="Total spent" value={currency(data.totalSpent)} hint="Manually recorded campaign spend" icon={TrendingUp} tone="teal" />
            <StatCard
              index={2}
              label="Remaining budget"
              value={currency(data.remaining)}
              hint={data.remaining < 0 ? <span className="font-medium text-red-600 dark:text-red-400">Over total budget</span> : 'Budget minus spend'}
              icon={PiggyBank}
              tone={data.remaining < 0 ? 'amber' : 'emerald'}
            />
            <StatCard
              index={3}
              label="Budget utilization"
              value={percent(data.utilization)}
              hint={
                data.overBudgetCount > 0 ? (
                  <span className="font-medium text-red-600 dark:text-red-400">{data.overBudgetCount} campaign{data.overBudgetCount === 1 ? '' : 's'} over budget</span>
                ) : (
                  'All campaigns within budget'
                )
              }
              icon={CheckCircle2}
              tone={data.overBudgetCount > 0 ? 'amber' : 'violet'}
            />
          </div>

          {/* Over budget warnings */}
          {overRows.length > 0 && (
            <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 dark:border-red-500/25 dark:bg-red-500/10 sm:p-5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-400">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-red-800 dark:text-red-300">
                  {overRows.length === 1 ? '1 campaign is over budget' : `${overRows.length} campaigns are over budget`}
                </p>
                <ul className="mt-1.5 space-y-1 text-sm text-red-700 dark:text-red-300/90">
                  {overRows.map((r) => (
                    <li key={r.campaignId} className="flex flex-wrap items-center gap-x-2">
                      <span className="font-medium">{r.campaignName}</span>
                      <span>
                        spent {currency(r.spent)} of {currency(r.budget)} ({currency(r.spent - r.budget)} over)
                      </span>
                      <button type="button" onClick={() => setEditRow(r)} className="font-semibold underline underline-offset-2 hover:text-red-900 dark:hover:text-red-200">
                        Update spending
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Charts */}
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="card min-w-0 p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-bold text-ink dark:text-white">Budget vs. actual spending</h2>
                  <p className="mt-0.5 text-xs muted">Allocated budget and recorded spend per campaign</p>
                </div>
                <div className="flex items-center gap-3 text-xs muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-slate-400" /> Budget
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-royal" /> Spent
                  </span>
                </div>
              </div>
              <BudgetVsActualChart data={data.byCampaign.map((r) => ({ name: r.campaignName, budget: r.budget, spent: r.spent }))} />
            </section>

            <section className="card min-w-0 p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-bold text-ink dark:text-white">Spending by channel</h2>
                  <p className="mt-0.5 text-xs muted">Recorded spend by marketing channel</p>
                </div>
                <div className="flex items-center gap-3 text-xs muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-slate-400" /> Channel budget
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-teal" /> Spent
                  </span>
                </div>
              </div>
              <ChannelBudgetChart data={data.byChannel.map((c) => ({ channel: c.channel, budget: c.budget, spent: c.spent }))} />
            </section>
          </div>

          {/* Budget allocation by campaign (distribution) */}
          <section className="card min-w-0 p-5 sm:p-6">
            <h2 className="text-[15px] font-bold text-ink dark:text-white">Campaign budget distribution</h2>
            <p className="mt-0.5 text-xs muted">How the total marketing budget is shared between campaigns</p>
            {distribution.length === 0 ? (
              <p className="py-8 text-center text-sm muted">No campaign budgets have been set yet.</p>
            ) : (
              <>
                <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                  {distribution.map((r) => (
                    <div key={r.campaignId} className="h-full transition-all" style={{ width: `${r.share}%`, backgroundColor: r.color }} title={`${r.campaignName}: ${currency(r.budget)}`} />
                  ))}
                </div>
                <ul className="mt-4 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                  {distribution.map((r) => (
                    <li key={r.campaignId} className="flex min-w-0 items-center gap-2.5 text-sm">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: r.color }} />
                      <span className="min-w-0 flex-1 truncate text-gray-600 dark:text-gray-300">{r.campaignName}</span>
                      <span className="font-semibold text-ink dark:text-white">{currency(r.budget)}</span>
                      <span className="w-12 text-right text-xs muted">{r.share.toFixed(1)}%</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          {/* Allocation table */}
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-4 dark:border-gray-800 sm:px-6">
              <div>
                <h2 className="text-[15px] font-bold text-ink dark:text-white">Budget allocation by campaign</h2>
                <p className="mt-0.5 text-xs muted">Click “Update spend” to record what a campaign has spent so far.</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px]">
                <thead className="bg-gray-50/80 dark:bg-gray-800/40">
                  <tr>
                    <th className="th">Campaign</th>
                    <th className="th">Channel</th>
                    <th className="th">Status</th>
                    <th className="th text-right">Budget</th>
                    <th className="th text-right">Spent</th>
                    <th className="th text-right">Remaining</th>
                    <th className="th w-40">Utilization</th>
                    <th className="th text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {data.byCampaign.map((r) => (
                    <tr key={r.campaignId} className={cx('transition hover:bg-gray-50/70 dark:hover:bg-gray-800/40', r.overBudget && 'bg-red-50/40 dark:bg-red-500/5')}>
                      <td className="td max-w-[230px] whitespace-normal">
                        <Link to={`/campaigns?view=${r.campaignId}`} className="font-semibold text-ink hover:text-royal dark:text-white dark:hover:text-blue-400">
                          {r.campaignName}
                        </Link>
                        {r.overBudget && (
                          <span className="badge mt-1 flex w-fit bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400">
                            <AlertTriangle className="h-3 w-3" /> Over budget
                          </span>
                        )}
                      </td>
                      <td className="td text-gray-600 dark:text-gray-300">{r.channel}</td>
                      <td className="td">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="td text-right font-medium">{currency(r.budget)}</td>
                      <td className={cx('td text-right font-medium', r.overBudget && 'text-red-600 dark:text-red-400')}>{currency(r.spent)}</td>
                      <td className={cx('td text-right font-medium', r.remaining < 0 && 'text-red-600 dark:text-red-400')}>{currency(r.remaining)}</td>
                      <td className="td">
                        <UtilizationBar spent={r.spent} budget={r.budget} />
                        <span className="mt-1 block text-xs muted">{r.budget > 0 ? `${Math.round((r.spent / r.budget) * 100)}%` : r.spent > 0 ? 'No budget' : '—'}</span>
                      </td>
                      <td className="td text-right">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditRow(r)}>
                          <Pencil className="h-3.5 w-3.5" /> Update spend
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-gray-200 bg-gray-50/70 font-semibold dark:border-gray-700 dark:bg-gray-800/50">
                    <td className="td" colSpan={3}>
                      Total
                    </td>
                    <td className="td text-right">{currency(data.totalBudget)}</td>
                    <td className="td text-right">{currency(data.totalSpent)}</td>
                    <td className={cx('td text-right', data.remaining < 0 && 'text-red-600 dark:text-red-400')}>{currency(data.remaining)}</td>
                    <td className="td text-xs font-medium muted">{percent(data.utilization)} used</td>
                    <td className="td" />
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="border-t border-gray-100 px-5 py-3 text-xs muted dark:border-gray-800 sm:px-6">
              Budgets and spending are manual values you enter per campaign. Updates immediately flow into the dashboard, analytics and reports.
            </p>
          </section>
        </div>
      ) : null}

      {editRow && <SpendModal key={editRow.campaignId} row={editRow} onClose={() => setEditRow(null)} onSaved={handleSaved} />}
    </>
  );
}

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../context/ThemeContext';
import { CHANNEL_COLORS } from '../../shared/constants';
import type { SeriesPoint } from '../../shared/types';
import { compactCurrency, currency, percent } from '../lib/format';

function useChartTheme() {
  const { dark } = useTheme();
  return {
    dark,
    grid: dark ? '#1F2937' : '#EEF0F4',
    tick: dark ? '#9CA3AF' : '#6B7280',
    tooltip: {
      contentStyle: {
        backgroundColor: dark ? '#111827' : '#FFFFFF',
        border: `1px solid ${dark ? '#374151' : '#E5E7EB'}`,
        borderRadius: 12,
        fontSize: 12,
        boxShadow: '0 8px 24px rgba(17,24,39,0.12)',
        color: dark ? '#F3F4F6' : '#1F2937',
      },
      labelStyle: { color: dark ? '#F3F4F6' : '#111827', fontWeight: 600, marginBottom: 4 },
      itemStyle: { padding: 0 },
      cursor: { fill: dark ? 'rgba(148,163,184,0.08)' : 'rgba(17,24,39,0.04)' },
    },
  };
}

const AXIS_PROPS = { tickLine: false, axisLine: false } as const;

/* --------------------- Revenue vs spend trend --------------------- */

export function RevenueSpendChart({ data }: { data: SeriesPoint[] }) {
  const t = useChartTheme();
  return (
    <div className="h-64 w-full sm:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="gradRevenue" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563EB" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#2563EB" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="gradSpend" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#14B8A6" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#14B8A6" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={t.grid} vertical={false} />
          <XAxis dataKey="label" {...AXIS_PROPS} tick={{ fill: t.tick, fontSize: 11 }} />
          <YAxis {...AXIS_PROPS} tick={{ fill: t.tick, fontSize: 11 }} tickFormatter={(v) => compactCurrency(Number(v))} width={56} />
          <Tooltip {...t.tooltip} formatter={(value: any, name: any) => [currency(Number(value)), name === 'revenue' ? 'Attributed revenue' : 'Marketing spend']} />
          <Area type="monotone" dataKey="revenue" stroke="#2563EB" strokeWidth={2.5} fill="url(#gradRevenue)" />
          <Area type="monotone" dataKey="spend" stroke="#14B8A6" strokeWidth={2.5} fill="url(#gradSpend)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ------------------------ Leads & conversions --------------------- */

export function LeadsConversionsChart({ data }: { data: SeriesPoint[] }) {
  const t = useChartTheme();
  return (
    <div className="h-64 w-full sm:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barGap={4}>
          <CartesianGrid strokeDasharray="3 3" stroke={t.grid} vertical={false} />
          <XAxis dataKey="label" {...AXIS_PROPS} tick={{ fill: t.tick, fontSize: 11 }} />
          <YAxis {...AXIS_PROPS} tick={{ fill: t.tick, fontSize: 11 }} width={44} allowDecimals={false} />
          <Tooltip {...t.tooltip} formatter={(value: any, name: any) => [Number(value), name === 'leads' ? 'Leads' : 'Conversions']} />
          <Bar dataKey="leads" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={34} />
          <Bar dataKey="conversions" fill="#14B8A6" radius={[6, 6, 0, 0]} maxBarSize={34} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ------------------------- Conversion trend ----------------------- */

export function ConversionRateChart({ data }: { data: SeriesPoint[] }) {
  const t = useChartTheme();
  return (
    <div className="h-64 w-full sm:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={t.grid} vertical={false} />
          <XAxis dataKey="label" {...AXIS_PROPS} tick={{ fill: t.tick, fontSize: 11 }} />
          <YAxis {...AXIS_PROPS} tick={{ fill: t.tick, fontSize: 11 }} tickFormatter={(v) => `${v}%`} width={48} />
          <Tooltip {...t.tooltip} formatter={(value: any) => [percent(Number(value)), 'Conversion rate']} />
          <Line type="monotone" dataKey="conversionRate" stroke="#8B5CF6" strokeWidth={2.5} dot={{ r: 3, fill: '#8B5CF6', strokeWidth: 0 }} activeDot={{ r: 5 }} connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ------------------------ Spending by channel --------------------- */

export function ChannelDonut({ data }: { data: { channel: string; spend: number }[] }) {
  const total = data.reduce((s, d) => s + d.spend, 0);
  if (data.length === 0 || total <= 0) {
    return <p className="py-16 text-center text-sm muted">No spending recorded yet.</p>;
  }
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="h-52 w-full min-w-0 sm:h-56 sm:w-1/2">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="spend" nameKey="channel" innerRadius="62%" outerRadius="90%" paddingAngle={2} stroke="none">
              {data.map((d) => (
                <Cell key={d.channel} fill={CHANNEL_COLORS[d.channel] ?? '#64748B'} />
              ))}
            </Pie>
            <Tooltip formatter={(value: any, name: any) => [currency(Number(value)), name]} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-2.5">
        {data.map((d) => (
          <li key={d.channel} className="flex items-center gap-2.5 text-sm">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: CHANNEL_COLORS[d.channel] ?? '#64748B' }} />
            <span className="min-w-0 flex-1 truncate text-gray-600 dark:text-gray-300">{d.channel}</span>
            <span className="font-semibold text-ink dark:text-white">{currency(d.spend)}</span>
            <span className="w-11 text-right text-xs muted">{total > 0 ? `${Math.round((d.spend / total) * 100)}%` : '—'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* --------------------- Leads by campaign (bars) ------------------- */

export function LeadsByCampaignChart({ data }: { data: { name: string; leads: number }[] }) {
  const t = useChartTheme();
  if (data.length === 0) return <p className="py-16 text-center text-sm muted">No leads recorded yet.</p>;
  return (
    <div style={{ height: Math.max(180, data.length * 46 + 24) }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 24, left: 0, bottom: 0 }} barSize={18}>
          <CartesianGrid strokeDasharray="3 3" stroke={t.grid} horizontal={false} />
          <XAxis type="number" {...AXIS_PROPS} tick={{ fill: t.tick, fontSize: 11 }} allowDecimals={false} />
          <YAxis
            type="category"
            dataKey="name"
            {...AXIS_PROPS}
            tick={{ fill: t.tick, fontSize: 11 }}
            width={132}
            tickFormatter={(v: string) => (v.length > 20 ? `${v.slice(0, 19)}…` : v)}
          />
          <Tooltip {...t.tooltip} formatter={(value: any) => [Number(value), 'Leads']} cursor={{ fill: t.dark ? 'rgba(148,163,184,0.08)' : 'rgba(17,24,39,0.04)' }} />
          <Bar dataKey="leads" fill="#14B8A6" radius={[0, 6, 6, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ---------------------- Budget vs actual spending ----------------- */

export function BudgetVsActualChart({ data }: { data: { name: string; budget: number; spent: number }[] }) {
  const t = useChartTheme();
  if (data.length === 0) return <p className="py-16 text-center text-sm muted">No campaigns yet.</p>;
  const height = Math.max(200, data.length * 56 + 32);
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }} barGap={2} barSize={12}>
          <CartesianGrid strokeDasharray="3 3" stroke={t.grid} horizontal={false} />
          <XAxis type="number" {...AXIS_PROPS} tick={{ fill: t.tick, fontSize: 11 }} tickFormatter={(v) => compactCurrency(Number(v))} />
          <YAxis
            type="category"
            dataKey="name"
            {...AXIS_PROPS}
            tick={{ fill: t.tick, fontSize: 11 }}
            width={124}
            tickFormatter={(v: string) => (v.length > 18 ? `${v.slice(0, 17)}…` : v)}
          />
          <Tooltip
            {...t.tooltip}
            formatter={(value: any, name: any) => [currency(Number(value)), name === 'budget' ? 'Allocated budget' : 'Amount spent']}
            cursor={{ fill: t.dark ? 'rgba(148,163,184,0.08)' : 'rgba(17,24,39,0.04)' }}
          />
          <Bar dataKey="budget" fill={t.dark ? '#475569' : '#CBD5E1'} radius={[0, 5, 5, 0]} />
          <Bar dataKey="spent" fill="#2563EB" radius={[0, 5, 5, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* --------------------- Channel allocation (budget) ---------------- */

export function ChannelBudgetChart({ data }: { data: { channel: string; budget: number; spent: number }[] }) {
  const t = useChartTheme();
  if (data.length === 0) return <p className="py-16 text-center text-sm muted">No budget data yet.</p>;
  return (
    <div className="h-64 w-full sm:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }} barGap={4}>
          <CartesianGrid strokeDasharray="3 3" stroke={t.grid} vertical={false} />
          <XAxis
            dataKey="channel"
            {...AXIS_PROPS}
            tick={{ fill: t.tick, fontSize: 10 }}
            interval={0}
            tickFormatter={(v: string) => v.split(' ')[0]}
          />
          <YAxis {...AXIS_PROPS} tick={{ fill: t.tick, fontSize: 11 }} tickFormatter={(v) => compactCurrency(Number(v))} width={54} />
          <Tooltip
            {...t.tooltip}
            formatter={(value: any, name: any) => [currency(Number(value)), name === 'budget' ? 'Budget' : 'Spent']}
            labelFormatter={(label: any) => String(label)}
          />
          <Bar dataKey="budget" fill={t.dark ? '#475569' : '#CBD5E1'} radius={[6, 6, 0, 0]} maxBarSize={30} />
          <Bar dataKey="spent" fill="#14B8A6" radius={[6, 6, 0, 0]} maxBarSize={30} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ----------------------- Channel ROI / spend bars ----------------- */

export function ChannelSpendCompareChart({ data }: { data: { channel: string; spend: number; revenue: number }[] }) {
  const t = useChartTheme();
  if (data.length === 0) return <p className="py-16 text-center text-sm muted">No recorded spending for this period.</p>;
  return (
    <div style={{ height: Math.max(200, data.length * 56 + 32) }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }} barGap={2} barSize={12}>
          <CartesianGrid strokeDasharray="3 3" stroke={t.grid} horizontal={false} />
          <XAxis type="number" {...AXIS_PROPS} tick={{ fill: t.tick, fontSize: 11 }} tickFormatter={(v) => compactCurrency(Number(v))} />
          <YAxis
            type="category"
            dataKey="channel"
            {...AXIS_PROPS}
            tick={{ fill: t.tick, fontSize: 11 }}
            width={120}
            tickFormatter={(v: string) => (v.length > 17 ? `${v.slice(0, 16)}…` : v)}
          />
          <Tooltip
            {...t.tooltip}
            formatter={(value: any, name: any) => [currency(Number(value)), name === 'spend' ? 'Spend' : 'Attributed revenue']}
            cursor={{ fill: t.dark ? 'rgba(148,163,184,0.08)' : 'rgba(17,24,39,0.04)' }}
          />
          <Bar dataKey="revenue" fill="#14B8A6" radius={[0, 5, 5, 0]} />
          <Bar dataKey="spend" fill="#2563EB" radius={[0, 5, 5, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

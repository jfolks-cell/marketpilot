import { db } from './db';
import type {
  AnalyticsResponse,
  Campaign,
  CampaignPerformanceRow,
  DashboardResponse,
  Metrics,
  SeriesPoint,
} from '../shared/types';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function monthStartOf(dateStr: string): string {
  return `${dateStr.slice(0, 7)}-01`;
}

export function monthOffset(offset: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(1);
  d.setMonth(d.getMonth() + offset);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`;
}

export function monthLabel(periodMonth: string): string {
  const [y, m] = periodMonth.split('-');
  const idx = Number(m) - 1;
  return `${MONTH_NAMES[idx] ?? m} ${y}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function ratio(num: number, den: number): number | null {
  if (!den || den <= 0) return null;
  return num / den;
}

export function computeMetrics(spend: number, leads: number, conversions: number, revenue: number): Metrics {
  return {
    totalSpend: round2(spend),
    totalLeads: leads,
    totalConversions: conversions,
    totalRevenue: round2(revenue),
    conversionRate: leads > 0 ? round2((conversions / leads) * 100) : null,
    costPerLead: leads > 0 ? round2(spend / leads) : null,
    // Conversions are the only available "acquired customer" count.
    cac: conversions > 0 ? round2(spend / conversions) : null,
    roi: spend > 0 ? round2(((revenue - spend) / spend) * 100) : null,
  };
}

export function mapCampaign(r: any): Campaign {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    channel: r.channel,
    startDate: r.start_date,
    endDate: r.end_date,
    budget: r.budget,
    amountSpent: r.amount_spent,
    status: r.status,
    goals: r.goals,
    leads: r.leads,
    conversions: r.conversions,
    revenue: r.revenue,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function perfRow(camp: any, spend: number, leads: number, conversions: number, revenue: number): CampaignPerformanceRow {
  return {
    campaignId: camp.id,
    name: camp.name,
    channel: camp.channel,
    status: camp.status,
    budget: camp.budget,
    spend: round2(spend),
    leads,
    conversions,
    revenue: round2(revenue),
    conversionRate: leads > 0 ? round2((conversions / leads) * 100) : null,
    costPerLead: leads > 0 ? round2(spend / leads) : null,
    cac: conversions > 0 ? round2(spend / conversions) : null,
    roi: spend > 0 ? round2(((revenue - spend) / spend) * 100) : null,
  };
}

export function buildAnalytics(userId: number, from: string, to: string, campaignIds?: number[]): AnalyticsResponse {
  const campaigns = db
    .query('SELECT * FROM campaigns WHERE user_id = ? ORDER BY created_at DESC, id DESC')
    .all(userId) as any[];
  const selected = campaignIds && campaignIds.length > 0 ? campaigns.filter((c) => campaignIds.includes(c.id)) : campaigns;
  const selectedIds = new Set(selected.map((c) => c.id));

  const fromM = monthStartOf(from);
  const toM = monthStartOf(to);
  const records = db
    .query(
      `SELECT campaign_id, period_month, SUM(leads) AS leads, SUM(conversions) AS conversions,
              SUM(revenue) AS revenue, SUM(spend) AS spend
       FROM campaign_performance
       WHERE user_id = ? AND period_month >= ? AND period_month <= ?
       GROUP BY campaign_id, period_month`
    )
    .all(userId, fromM, toM) as any[];

  const perCampaign = new Map<number, { spend: number; leads: number; conversions: number; revenue: number }>();
  const perMonth = new Map<string, { spend: number; leads: number; conversions: number; revenue: number }>();
  for (const r of records) {
    if (!selectedIds.has(r.campaign_id)) continue;
    const c = perCampaign.get(r.campaign_id) ?? { spend: 0, leads: 0, conversions: 0, revenue: 0 };
    c.spend += r.spend;
    c.leads += r.leads;
    c.conversions += r.conversions;
    c.revenue += r.revenue;
    perCampaign.set(r.campaign_id, c);

    const m = perMonth.get(r.period_month) ?? { spend: 0, leads: 0, conversions: 0, revenue: 0 };
    m.spend += r.spend;
    m.leads += r.leads;
    m.conversions += r.conversions;
    m.revenue += r.revenue;
    perMonth.set(r.period_month, m);
  }

  const rows: CampaignPerformanceRow[] = selected.map((camp) => {
    const p = perCampaign.get(camp.id) ?? { spend: 0, leads: 0, conversions: 0, revenue: 0 };
    return perfRow(camp, p.spend, p.leads, p.conversions, p.revenue);
  });

  const series: SeriesPoint[] = Array.from(perMonth.keys())
    .sort()
    .map((month) => {
      const p = perMonth.get(month)!;
      return {
        month,
        label: monthLabel(month),
        spend: round2(p.spend),
        leads: p.leads,
        conversions: p.conversions,
        revenue: round2(p.revenue),
        conversionRate: p.leads > 0 ? round2((p.conversions / p.leads) * 100) : null,
      };
    });

  const totalSpend = rows.reduce((s, r) => s + r.spend, 0);
  const totalLeads = rows.reduce((s, r) => s + r.leads, 0);
  const totalConversions = rows.reduce((s, r) => s + r.conversions, 0);
  const totalRevenue = rows.reduce((s, r) => s + r.revenue, 0);

  const channelMap = new Map<string, { rows: CampaignPerformanceRow[] }>();
  for (const row of rows) {
    const entry = channelMap.get(row.channel) ?? { rows: [] };
    entry.rows.push(row);
    channelMap.set(row.channel, entry);
  }
  const channels = Array.from(channelMap.entries())
    .map(([channel, entry]) => {
      const spend = entry.rows.reduce((s, r) => s + r.spend, 0);
      const leads = entry.rows.reduce((s, r) => s + r.leads, 0);
      const conversions = entry.rows.reduce((s, r) => s + r.conversions, 0);
      const revenue = entry.rows.reduce((s, r) => s + r.revenue, 0);
      const first = entry.rows[0];
      return {
        ...perfRow({ id: 0, name: channel, channel, status: '', budget: 0 }, spend, leads, conversions, revenue),
        campaignCount: entry.rows.length,
        shareOfSpend: totalSpend > 0 ? round2((spend / totalSpend) * 100) : 0,
        budget: entry.rows.reduce((s, r) => s + r.budget, 0),
        name: channel,
        campaignId: first.campaignId,
      };
    })
    .sort((a, b) => b.spend - a.spend);

  return {
    from,
    to,
    metrics: computeMetrics(totalSpend, totalLeads, totalConversions, totalRevenue),
    series,
    channels,
    campaigns: rows,
  };
}

export function buildDashboard(userId: number): DashboardResponse {
  const campaigns = db.query('SELECT * FROM campaigns WHERE user_id = ?').all(userId) as any[];
  const today = todayISO();

  const totalSpend = campaigns.reduce((s, c) => s + c.amount_spent, 0);
  const totalLeads = campaigns.reduce((s, c) => s + c.leads, 0);
  const totalConversions = campaigns.reduce((s, c) => s + c.conversions, 0);
  const totalRevenue = campaigns.reduce((s, c) => s + c.revenue, 0);

  const activeCampaigns = campaigns.filter((c) => c.status === 'Active').length;

  const openTaskRows = db
    .query(
      `SELECT t.*, c.name AS campaign_name FROM tasks t LEFT JOIN campaigns c ON c.id = t.campaign_id
       WHERE t.user_id = ? AND t.status != 'Completed' ORDER BY (t.due_date IS NULL), t.due_date ASC, t.id ASC`
    )
    .all(userId) as any[];
  const overdueTasks = openTaskRows.filter((t) => t.due_date && t.due_date < today).length;

  // Monthly series for the last six months (including months without records).
  const months: string[] = [];
  for (let i = -5; i <= 0; i++) months.push(monthOffset(i));
  const perfRows = db
    .query(
      `SELECT period_month, SUM(leads) AS leads, SUM(conversions) AS conversions, SUM(revenue) AS revenue, SUM(spend) AS spend
       FROM campaign_performance WHERE user_id = ? GROUP BY period_month`
    )
    .all(userId) as any[];
  const byMonth = new Map<string, any>();
  for (const r of perfRows) byMonth.set(r.period_month, r);
  const series: SeriesPoint[] = months.map((month) => {
    const p = byMonth.get(month) ?? { leads: 0, conversions: 0, revenue: 0, spend: 0 };
    return {
      month,
      label: monthLabel(month),
      spend: round2(p.spend),
      leads: p.leads,
      conversions: p.conversions,
      revenue: round2(p.revenue),
      conversionRate: p.leads > 0 ? round2((p.conversions / p.leads) * 100) : null,
    };
  });

  const spendByChannel = (
    db
      .query(
        `SELECT c.channel AS channel, SUM(p.spend) AS spend
         FROM campaign_performance p JOIN campaigns c ON c.id = p.campaign_id
         WHERE p.user_id = ? GROUP BY c.channel ORDER BY spend DESC`
      )
      .all(userId) as any[]
  ).map((r) => ({ channel: r.channel, spend: round2(r.spend) }));

  const leadsByCampaign = campaigns
    .filter((c) => c.leads > 0)
    .map((c) => ({ name: c.name, leads: c.leads as number }))
    .sort((a, b) => b.leads - a.leads)
    .slice(0, 6);

  const recentCampaigns = [...campaigns]
    .sort((a, b) => (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : b.id - a.id))
    .slice(0, 5)
    .map(mapCampaign);

  const activities: DashboardResponse['activities'] = [];
  for (const t of openTaskRows.slice(0, 6)) {
    activities.push({
      id: `task-${t.id}`,
      kind: 'task',
      title: t.title,
      date: t.due_date ?? '',
      meta: [t.priority + ' priority', t.campaign_name ?? 'No campaign'].join(' · '),
      status: t.status,
      overdue: Boolean(t.due_date && t.due_date < today),
    });
  }
  const upcomingContent = db
    .query(
      `SELECT ce.*, c.name AS campaign_name FROM content_entries ce LEFT JOIN campaigns c ON c.id = ce.campaign_id
       WHERE ce.user_id = ? AND ce.scheduled_date >= ? AND ce.status != 'Published'
       ORDER BY ce.scheduled_date ASC, ce.id ASC LIMIT 6`
    )
    .all(userId, today) as any[];
  for (const ce of upcomingContent) {
    activities.push({
      id: `content-${ce.id}`,
      kind: 'content',
      title: ce.title,
      date: ce.scheduled_date,
      meta: `${ce.platform} · ${ce.content_type}${ce.campaign_name ? ' · ' + ce.campaign_name : ''}`,
      status: ce.status,
      overdue: false,
    });
  }
  activities.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));

  return {
    metrics: {
      activeCampaigns,
      totalCampaigns: campaigns.length,
      totalSpend: round2(totalSpend),
      totalLeads,
      avgConversionRate: totalLeads > 0 ? round2((totalConversions / totalLeads) * 100) : null,
      campaignRoi: totalSpend > 0 ? round2(((totalRevenue - totalSpend) / totalSpend) * 100) : null,
      upcomingTasks: openTaskRows.length,
      overdueTasks,
    },
    series,
    spendByChannel,
    leadsByCampaign,
    recentCampaigns,
    activities: activities.slice(0, 8),
  };
}

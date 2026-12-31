export interface User {
  id: number;
  name: string;
  email: string;
  isDemo: boolean;
  createdAt: string;
}

export interface Campaign {
  id: number;
  name: string;
  description: string;
  channel: string;
  startDate: string;
  endDate: string;
  budget: number;
  amountSpent: number;
  status: string;
  goals: string;
  leads: number;
  conversions: number;
  revenue: number;
  createdAt: string;
  updatedAt: string;
}

export interface PerformanceRecord {
  id: number;
  campaignId: number;
  periodMonth: string;
  leads: number;
  conversions: number;
  revenue: number;
  spend: number;
}

export interface ContentEntry {
  id: number;
  title: string;
  platform: string;
  contentType: string;
  caption: string;
  scheduledDate: string;
  campaignId: number | null;
  campaignName: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface Lead {
  id: number;
  fullName: string;
  company: string;
  email: string;
  phone: string;
  source: string;
  status: string;
  estimatedValue: number;
  notes: string;
  dateAdded: string;
  campaignId: number | null;
  campaignName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: number;
  title: string;
  description: string;
  dueDate: string | null;
  priority: string;
  status: string;
  campaignId: number | null;
  campaignName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetRow {
  campaignId: number;
  campaignName: string;
  channel: string;
  status: string;
  budget: number;
  spent: number;
  remaining: number;
  overBudget: boolean;
}

export interface BudgetSummary {
  totalBudget: number;
  totalSpent: number;
  remaining: number;
  utilization: number;
  overBudgetCount: number;
  byCampaign: BudgetRow[];
  byChannel: {
    channel: string;
    budget: number;
    spent: number;
    remaining: number;
    utilization: number;
  }[];
}

export interface Metrics {
  totalSpend: number;
  totalLeads: number;
  totalConversions: number;
  totalRevenue: number;
  conversionRate: number | null;
  costPerLead: number | null;
  cac: number | null;
  roi: number | null;
}

export interface SeriesPoint {
  month: string;
  label: string;
  spend: number;
  leads: number;
  conversions: number;
  revenue: number;
  conversionRate: number | null;
}

export interface CampaignPerformanceRow {
  campaignId: number;
  name: string;
  channel: string;
  status: string;
  budget: number;
  spend: number;
  leads: number;
  conversions: number;
  revenue: number;
  conversionRate: number | null;
  costPerLead: number | null;
  cac: number | null;
  roi: number | null;
}

export interface AnalyticsResponse {
  from: string;
  to: string;
  metrics: Metrics;
  series: SeriesPoint[];
  channels: (CampaignPerformanceRow & { campaignCount: number; shareOfSpend: number })[];
  campaigns: CampaignPerformanceRow[];
}

export interface DashboardActivity {
  id: string;
  kind: 'task' | 'content';
  title: string;
  date: string;
  meta: string;
  status: string;
  overdue: boolean;
}

export interface DashboardResponse {
  metrics: {
    activeCampaigns: number;
    totalCampaigns: number;
    totalSpend: number;
    totalLeads: number;
    avgConversionRate: number | null;
    campaignRoi: number | null;
    upcomingTasks: number;
    overdueTasks: number;
  };
  series: SeriesPoint[];
  spendByChannel: { channel: string; spend: number }[];
  leadsByCampaign: { name: string; leads: number }[];
  recentCampaigns: Campaign[];
  activities: DashboardActivity[];
}

export interface ApiError {
  error: string;
}

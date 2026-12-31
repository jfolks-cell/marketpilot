import { describe, expect, test } from 'bun:test';

// Use an in-memory database for tests. Set the env var before importing the app.
process.env.MP_DB_PATH = ':memory:';
const { app } = await import('./index');
const { db } = await import('./db');

interface ReqOptions {
  method?: string;
  body?: unknown;
  cookie?: string;
}

async function req(path: string, opts: ReqOptions = {}) {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.cookie) headers['Cookie'] = opts.cookie;
  const res = await app.request(`/api${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  const cookie = setCookie ? setCookie.split(';')[0] : undefined;
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json, cookie };
}

const uniq = () => Math.random().toString(36).slice(2, 10);

async function registerUser() {
  const email = `user-${uniq()}@example.test`;
  const r = await req('/auth/register', { method: 'POST', body: { name: 'Test User', email, password: 'password123' } });
  expect(r.status).toBe(201);
  return { cookie: r.cookie as string, email, user: r.json.user };
}

function campaignPayload(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Test Campaign',
    description: 'A campaign created in tests.',
    channel: 'Email Marketing',
    status: 'Active',
    startDate: '2026-01-01',
    endDate: '2026-03-31',
    budget: 1000,
    amountSpent: 400,
    goals: 'Generate leads',
    leads: 100,
    conversions: 10,
    revenue: 1200,
    ...overrides,
  };
}

describe('authentication and security', () => {
  test('passwords are hashed, never stored as plaintext', async () => {
    const { email } = await registerUser();
    const row = db.query('SELECT password_hash FROM users WHERE email = ?').get(email) as { password_hash: string };
    expect(row.password_hash).not.toContain('password123');
    expect(row.password_hash.startsWith('$argon2')).toBe(true);
  });

  test('unauthenticated requests are rejected', async () => {
    const r = await req('/campaigns');
    expect(r.status).toBe(401);
  });

  test('login, me and logout use a session cookie', async () => {
    const { email, cookie } = await registerUser();
    const me = await req('/auth/me', { cookie });
    expect(me.json.user.email).toBe(email);

    const out = await req('/auth/logout', { method: 'POST', cookie });
    expect(out.status).toBe(200);

    const bad = await req('/auth/login', { method: 'POST', body: { email, password: 'wrong-password' } });
    expect(bad.status).toBe(401);

    const good = await req('/auth/login', { method: 'POST', body: { email, password: 'password123' } });
    expect(good.status).toBe(200);
    expect(good.cookie).toBeTruthy();
  });

  test('users only see and change their own data', async () => {
    const a = await registerUser();
    const b = await registerUser();
    const created = await req('/campaigns', { method: 'POST', cookie: a.cookie, body: campaignPayload({ name: 'Private A' }) });
    expect(created.status).toBe(201);
    const id = created.json.campaign.id;

    const listB = await req('/campaigns', { cookie: b.cookie });
    expect(listB.json.campaigns).toHaveLength(0);
    expect((await req(`/campaigns/${id}`, { cookie: b.cookie })).status).toBe(404);
    expect((await req(`/campaigns/${id}`, { method: 'PUT', cookie: b.cookie, body: campaignPayload() })).status).toBe(404);
    expect((await req(`/campaigns/${id}`, { method: 'DELETE', cookie: b.cookie })).status).toBe(404);
    expect((await req(`/campaigns/${id}/spend`, { method: 'PATCH', cookie: b.cookie, body: { amountSpent: 1 } })).status).toBe(404);

    // Linking a lead to another user's campaign is rejected.
    const badLead = await req('/leads', {
      method: 'POST',
      cookie: b.cookie,
      body: { fullName: 'X Y', email: 'x@example.test', source: 'Website', status: 'New', campaignId: id },
    });
    expect(badLead.status).toBe(400);
  });

  test('password reset flow works and invalidates old sessions', async () => {
    const { email, cookie } = await registerUser();
    const forgot = await req('/auth/forgot-password', { method: 'POST', body: { email } });
    expect(forgot.status).toBe(200);
    expect(forgot.json.resetPath).toContain('token=');
    const token = String(forgot.json.resetPath).split('token=')[1];

    const reset = await req('/auth/reset-password', { method: 'POST', body: { token, password: 'newpassword456' } });
    expect(reset.status).toBe(200);

    // Old session no longer works.
    expect((await req('/campaigns', { cookie })).status).toBe(401);

    // The same token cannot be used twice.
    const again = await req('/auth/reset-password', { method: 'POST', body: { token, password: 'anotherpass789' } });
    expect(again.status).toBe(400);

    const login = await req('/auth/login', { method: 'POST', body: { email, password: 'newpassword456' } });
    expect(login.status).toBe(200);
  });
});

describe('demo workspace', () => {
  test('demo login returns the seeded Northstar workspace', async () => {
    const login = await req('/auth/demo', { method: 'POST' });
    expect(login.status).toBe(200);
    expect(login.json.user.isDemo).toBe(true);
    const cookie = login.cookie as string;

    const campaigns = await req('/campaigns', { cookie });
    const leads = await req('/leads', { cookie });
    const content = await req('/content', { cookie });
    const tasks = await req('/tasks', { cookie });
    expect(campaigns.json.campaigns).toHaveLength(5);
    expect(leads.json.leads).toHaveLength(15);
    expect(content.json.content).toHaveLength(12);
    expect(tasks.json.tasks).toHaveLength(10);

    // Dashboard metrics match the underlying campaign records.
    const dash = await req('/dashboard', { cookie });
    const list = campaigns.json.campaigns as any[];
    const sum = (fn: (c: any) => number) => list.reduce((s, c) => s + fn(c), 0);
    expect(dash.json.metrics.activeCampaigns).toBe(list.filter((c) => c.status === 'Active').length);
    expect(dash.json.metrics.totalSpend).toBeCloseTo(sum((c) => c.amountSpent), 2);
    expect(dash.json.metrics.totalLeads).toBe(sum((c) => c.leads));
    expect(dash.json.metrics.avgConversionRate).toBeCloseTo((sum((c) => c.conversions) / sum((c) => c.leads)) * 100, 1);

    // Budget summary matches campaigns and flags the overspent campaign.
    const budget = await req('/budget', { cookie });
    expect(budget.json.totalBudget).toBeCloseTo(sum((c) => c.budget), 2);
    expect(budget.json.totalSpent).toBeCloseTo(sum((c) => c.amountSpent), 2);
    expect(budget.json.overBudgetCount).toBe(1);
    expect(budget.json.byCampaign.find((r: any) => r.campaignName === 'Q4 Paid Search Push').overBudget).toBe(true);
  });

  test('analytics uses the documented formulas', async () => {
    const login = await req('/auth/demo', { method: 'POST' });
    const cookie = login.cookie as string;
    const campaigns = await req('/campaigns', { cookie });
    const list = campaigns.json.campaigns as any[];
    const spend = list.reduce((s, c) => s + c.amountSpent, 0);
    const leads = list.reduce((s, c) => s + c.leads, 0);
    const conversions = list.reduce((s, c) => s + c.conversions, 0);
    const revenue = list.reduce((s, c) => s + c.revenue, 0);

    const analytics = await req('/analytics?from=2000-01-01&to=2099-12-31', { cookie });
    const m = analytics.json.metrics;
    expect(m.totalSpend).toBeCloseTo(spend, 1);
    expect(m.totalLeads).toBe(leads);
    expect(m.totalConversions).toBe(conversions);
    expect(m.conversionRate).toBeCloseTo((conversions / leads) * 100, 1);
    expect(m.costPerLead).toBeCloseTo(spend / leads, 1);
    expect(m.cac).toBeCloseTo(spend / conversions, 1);
    expect(m.roi).toBeCloseTo(((revenue - spend) / spend) * 100, 1);
  });

  test('demo reset restores the sample data and is blocked for normal users', async () => {
    const login = await req('/auth/demo', { method: 'POST' });
    const cookie = login.cookie as string;
    await req('/campaigns', { method: 'POST', cookie, body: campaignPayload({ name: 'Temporary demo campaign' }) });
    expect((await req('/campaigns', { cookie })).json.campaigns).toHaveLength(6);

    const reset = await req('/demo/reset', { method: 'POST', cookie });
    expect(reset.status).toBe(200);
    expect((await req('/campaigns', { cookie })).json.campaigns).toHaveLength(5);

    const normal = await registerUser();
    expect((await req('/demo/reset', { method: 'POST', cookie: normal.cookie })).status).toBe(403);
  });
});

describe('CRUD, validation and metrics', () => {
  test('campaign validation rejects bad input', async () => {
    const { cookie } = await registerUser();
    expect((await req('/campaigns', { method: 'POST', cookie, body: campaignPayload({ name: '' }) })).status).toBe(400);
    expect((await req('/campaigns', { method: 'POST', cookie, body: campaignPayload({ channel: 'Carrier Pigeon' }) })).status).toBe(400);
    expect((await req('/campaigns', { method: 'POST', cookie, body: campaignPayload({ startDate: '2026-05-01', endDate: '2026-04-01' }) })).status).toBe(400);
    expect((await req('/campaigns', { method: 'POST', cookie, body: campaignPayload({ leads: 5, conversions: 9 }) })).status).toBe(400);
    expect((await req('/campaigns', { method: 'POST', cookie, body: campaignPayload({ budget: -10 }) })).status).toBe(400);
    expect((await req('/campaigns', { method: 'POST', cookie, body: campaignPayload({ startDate: 'not-a-date' }) })).status).toBe(400);
  });

  test('empty workspaces show no division errors', async () => {
    const { cookie } = await registerUser();
    const dash = await req('/dashboard', { cookie });
    expect(dash.json.metrics.totalSpend).toBe(0);
    expect(dash.json.metrics.avgConversionRate).toBeNull();
    expect(dash.json.metrics.campaignRoi).toBeNull();

    const analytics = await req('/analytics', { cookie });
    expect(analytics.status).toBe(200);
    expect(analytics.json.metrics.conversionRate).toBeNull();
    expect(analytics.json.metrics.costPerLead).toBeNull();
    expect(analytics.json.metrics.cac).toBeNull();
    expect(analytics.json.metrics.roi).toBeNull();

    // A campaign with spend but no leads or conversions still avoids division by zero.
    await req('/campaigns', {
      method: 'POST',
      cookie,
      body: campaignPayload({ name: 'Spend only', startDate: '2026-01-01', endDate: '2026-02-01', leads: 0, conversions: 0, revenue: 0, amountSpent: 500 }),
    });
    const a2 = await req('/analytics', { cookie });
    expect(a2.json.metrics.costPerLead).toBeNull();
    expect(a2.json.metrics.cac).toBeNull();
    expect(a2.json.metrics.conversionRate).toBeNull();
    expect(a2.json.metrics.roi).toBeCloseTo(-100, 1);
  });

  test('campaign create, update, spend sync and delete', async () => {
    const { cookie } = await registerUser();
    const created = await req('/campaigns', { method: 'POST', cookie, body: campaignPayload() });
    expect(created.status).toBe(201);
    const id = created.json.campaign.id;

    // Performance records exist and match totals.
    let detail = await req(`/campaigns/${id}`, { cookie });
    const sumField = (field: string) => detail.json.performance.reduce((s: number, p: any) => s + p[field], 0);
    expect(sumField('leads')).toBe(100);
    expect(sumField('conversions')).toBe(10);
    expect(sumField('revenue')).toBe(1200);
    expect(sumField('spend')).toBe(400);

    // Updating results changes the records so analytics stays in sync.
    const updated = await req(`/campaigns/${id}`, { method: 'PUT', cookie, body: campaignPayload({ leads: 150, conversions: 20, revenue: 3000, amountSpent: 900 }) });
    expect(updated.status).toBe(200);
    detail = await req(`/campaigns/${id}`, { cookie });
    expect(detail.json.performance.reduce((s: number, p: any) => s + p.leads, 0)).toBe(150);
    expect(detail.json.performance.reduce((s: number, p: any) => s + p.spend, 0)).toBe(900);

    // Updating spending over budget flags the campaign.
    const spend = await req(`/campaigns/${id}/spend`, { method: 'PATCH', cookie, body: { amountSpent: 1250 } });
    expect(spend.status).toBe(200);
    expect(spend.json.budget.overBudgetCount).toBe(1);
    const overRow = spend.json.budget.byCampaign[0];
    expect(overRow.overBudget).toBe(true);
    expect(overRow.remaining).toBe(-250);

    const analytics = await req('/analytics?from=2000-01-01&to=2099-12-31', { cookie });
    expect(analytics.json.metrics.totalSpend).toBeCloseTo(1250, 2);
    expect(analytics.json.metrics.roi).toBeCloseTo(((3000 -1250) / 1250) * 100, 1);

    // Delete removes the campaign and its budget rows.
    expect((await req(`/campaigns/${id}`, { method: 'DELETE', cookie })).status).toBe(200);
    expect((await req(`/campaigns/${id}`, { cookie })).status).toBe(404);
    const budget = await req('/budget', { cookie });
    expect(budget.json.byCampaign).toHaveLength(0);
  });

  test('content, lead and task CRUD with validation', async () => {
    const { cookie } = await registerUser();
    const camp = await req('/campaigns', { method: 'POST', cookie, body: campaignPayload() });
    const campaignId = camp.json.campaign.id;

    // Content
    expect((await req('/content', { method: 'POST', cookie, body: { title: 'Bad', platform: 'MySpace', contentType: 'Email', scheduledDate: '2026-02-01', status: 'Idea' } })).status).toBe(400);
    const entry = await req('/content', {
      method: 'POST',
      cookie,
      body: { title: 'Launch post', platform: 'Instagram', contentType: 'Reel', caption: 'Hello', scheduledDate: '2026-02-01', campaignId, status: 'Scheduled' },
    });
    expect(entry.status).toBe(201);
    expect(entry.json.entry.campaignName).toBe('Test Campaign');
    const entryEdit = await req(`/content/${entry.json.entry.id}`, {
      method: 'PUT',
      cookie,
      body: { title: 'Launch post (edited)', platform: 'LinkedIn', contentType: 'Image Post', caption: '', scheduledDate: '2026-02-02', campaignId: null, status: 'Published' },
    });
    expect(entryEdit.status).toBe(200);
    expect(entryEdit.json.entry.status).toBe('Published');
    expect(entryEdit.json.entry.campaignId).toBeNull();
    expect((await req(`/content/${entry.json.entry.id}`, { method: 'DELETE', cookie })).status).toBe(200);

    // Leads
    expect((await req('/leads', { method: 'POST', cookie, body: { fullName: 'Bad Email', email: 'nope', source: 'Website', status: 'New' } })).status).toBe(400);
    expect((await req('/leads', { method: 'POST', cookie, body: { fullName: '', email: 'a@b.co', source: 'Website', status: 'New' } })).status).toBe(400);
    const lead = await req('/leads', {
      method: 'POST',
      cookie,
      body: { fullName: 'Jordan Blake', company: 'Blake Co', email: 'jordan@blake.example', phone: '(555) 010-1111', source: 'Referral', status: 'New', estimatedValue: 2500, notes: '', campaignId },
    });
    expect(lead.status).toBe(201);
    const leadEdit = await req(`/leads/${lead.json.lead.id}`, {
      method: 'PUT',
      cookie,
      body: { fullName: 'Jordan Blake', company: 'Blake Co', email: 'jordan@blake.example', phone: '', source: 'Referral', status: 'Qualified', estimatedValue: 3000, notes: 'Updated', campaignId },
    });
    expect(leadEdit.status).toBe(200);
    expect(leadEdit.json.lead.status).toBe('Qualified');
    expect((await req(`/leads/${lead.json.lead.id}`, { method: 'DELETE', cookie })).status).toBe(200);
    expect((await req('/leads', { cookie })).json.leads).toHaveLength(0);

    // Tasks
    expect((await req('/tasks', { method: 'POST', cookie, body: { title: '', priority: 'High', status: 'To Do' } })).status).toBe(400);
    const task = await req('/tasks', { method: 'POST', cookie, body: { title: 'Write brief', description: 'Details', dueDate: '2026-02-10', priority: 'High', status: 'To Do', campaignId } });
    expect(task.status).toBe(201);
    const moved = await req(`/tasks/${task.json.task.id}/status`, { method: 'PATCH', cookie, body: { status: 'Completed' } });
    expect(moved.status).toBe(200);
    expect(moved.json.task.status).toBe('Completed');
    expect((await req(`/tasks/${task.json.task.id}/status`, { method: 'PATCH', cookie, body: { status: 'Nope' } })).status).toBe(400);
    expect((await req(`/tasks/${task.json.task.id}`, { method: 'DELETE', cookie })).status).toBe(200);
    expect((await req('/tasks', { cookie })).json.tasks).toHaveLength(0);
  });

  test('profile update requires the current password to change the password', async () => {
    const { cookie } = await registerUser();
    const noCurrent = await req('/auth/profile', { method: 'PATCH', cookie, body: { name: 'New Name', email: 'whatever@example.test' } });
    expect(noCurrent.status).toBe(200);
    expect(noCurrent.json.user.name).toBe('New Name');

    const bad = await req('/auth/profile', { method: 'PATCH', cookie, body: { name: 'New Name', email: 'whatever@example.test', currentPassword: 'wrong', newPassword: 'brandnewpass1' } });
    expect(bad.status).toBe(400);
    const good = await req('/auth/profile', { method: 'PATCH', cookie, body: { name: 'New Name', email: 'whatever@example.test', currentPassword: 'password123', newPassword: 'brandnewpass1' } });
    expect(good.status).toBe(200);
  });
});

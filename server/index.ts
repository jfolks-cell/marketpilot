import { Hono, type Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { serveStatic } from 'hono/bun';
import { existsSync } from 'node:fs';
import { db, nowISO } from './db';
import { seedDemoData } from './demo';
import { buildAnalytics, buildDashboard, mapCampaign, monthStartOf, todayISO } from './insights';
import {
  CAMPAIGN_STATUSES,
  CHANNELS,
  CONTENT_STATUSES,
  CONTENT_TYPES,
  DEMO_EMAIL,
  DEMO_PASSWORD,
  LEAD_SOURCES,
  LEAD_STATUSES,
  PLATFORMS,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from '../shared/constants';
import type {
  BudgetRow,
  BudgetSummary,
  ContentEntry,
  Lead,
  Task,
  User,
} from '../shared/types';

/* ------------------------------------------------------------------ */
/* Errors and validation helpers                                       */
/* ------------------------------------------------------------------ */

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const fail = (message: string, status = 400): never => {
  throw new HttpError(status, message);
};

async function readBody(c: Context): Promise<Record<string, any>> {
  try {
    const parsed = await c.req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) fail('Invalid request body.');
    return parsed as Record<string, any>;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    return fail('Invalid request body.');
  }
}

function str(v: unknown, label: string, opts: { required?: boolean; max?: number; min?: number } = {}): string {
  const s = v === null || v === undefined ? '' : String(v).trim();
  if (opts.required && !s) fail(`${label} is required.`);
  if (s.length > (opts.max ?? 200)) fail(`${label} must be ${opts.max} characters or less.`);
  if (opts.min && s.length < opts.min) fail(`${label} must be at least ${opts.min} characters.`);
  return s;
}

function num(v: unknown, label: string, opts: { min?: number; max?: number } = {}): number {
  if (v === null || v === undefined || v === '') return 0;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) fail(`${label} must be a number.`);
  const min = opts.min ?? 0;
  const max = opts.max ?? 1_000_000_000_000;
  if (n < min) fail(`${label} must be at least ${min}.`);
  if (n > max) fail(`${label} is too large.`);
  return Math.round(n * 100) / 100;
}

function int(v: unknown, label: string, opts: { min?: number; max?: number } = {}): number {
  if (v === null || v === undefined || v === '') return 0;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || !Number.isInteger(n)) fail(`${label} must be a whole number.`);
  const min = opts.min ?? 0;
  const max = opts.max ?? 1_000_000_000;
  if (n < min) fail(`${label} must be at least ${min}.`);
  if (n > max) fail(`${label} is too large.`);
  return n;
}

function oneOf<T extends string>(v: unknown, list: readonly T[], label: string): T {
  const s = String(v ?? '');
  if (!(list as readonly string[]).includes(s)) fail(`${label} is not valid.`);
  return s as T;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function dateField(v: unknown, label: string, required: boolean): string | null {
  if (v === null || v === undefined || v === '') {
    if (required) fail(`${label} is required.`);
    return null;
  }
  const s = String(v).trim();
  if (!validDate(s)) fail(`${label} must be a valid date (YYYY-MM-DD).`);
  return s;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function emailField(v: unknown, label = 'Email address'): string {
  const s = str(v, label, { required: true, max: 254 }).toLowerCase();
  if (!EMAIL_RE.test(s)) fail(`${label} must be a valid email address.`);
  return s;
}

function idParam(c: Context): number {
  const raw = c.req.param('id');
  const n = Number(raw);
  if (!raw || !Number.isInteger(n) || n <= 0) fail('Record not found.', 404);
  return n;
}

function optionalCampaignId(v: unknown, userId: number): number | null {
  if (v === null || v === undefined || v === '' || v === 0 || v === '0') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) fail('Selected campaign is not valid.');
  const row = db.query('SELECT id FROM campaigns WHERE id = ? AND user_id = ?').get(n, userId);
  if (!row) fail('Selected campaign was not found.');
  return n;
}

/* ------------------------------------------------------------------ */
/* Auth helpers                                                        */
/* ------------------------------------------------------------------ */

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  is_demo: number;
  created_at: string;
}

const SESSION_COOKIE = 'mp_session';
const SESSION_DAYS = 30;

function mapUser(r: UserRow): User {
  return { id: r.id, name: r.name, email: r.email, isDemo: Boolean(r.is_demo), createdAt: r.created_at };
}

function randomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function isHttps(c: Context): boolean {
  // Hosting platforms terminate HTTPS at their proxy and forward the original protocol.
  return c.req.url.startsWith('https://') || c.req.header('x-forwarded-proto') === 'https';
}

function createSession(c: Context, userId: number): void {
  const token = randomToken();
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  db.query('INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    token,
    userId,
    expires.toISOString(),
    now.toISOString()
  );
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    secure: isHttps(c),
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

function destroySession(c: Context): void {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) db.query('DELETE FROM sessions WHERE token = ?').run(token);
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

function sessionUser(c: Context): UserRow | null {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;
  const row = db
    .query(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?`
    )
    .get(token, nowISO()) as UserRow | null;
  return row ?? null;
}

let demoUserPromise: Promise<UserRow> | null = null;

function ensureDemoUser(): Promise<UserRow> {
  if (!demoUserPromise) {
    demoUserPromise = createOrLoadDemoUser().catch((err) => {
      demoUserPromise = null;
      throw err;
    });
  }
  return demoUserPromise;
}

async function createOrLoadDemoUser(): Promise<UserRow> {
  let row = db.query('SELECT * FROM users WHERE email = ?').get(DEMO_EMAIL) as UserRow | null;
  if (!row) {
    const hash = await Bun.password.hash(DEMO_PASSWORD, { algorithm: 'argon2id' });
    const res = db
      .query('INSERT INTO users (name, email, password_hash, is_demo, created_at) VALUES (?, ?, ?, 1, ?)')
      .run('Northstar Creative Studio', DEMO_EMAIL, hash, nowISO());
    row = db.query('SELECT * FROM users WHERE id = ?').get(Number(res.lastInsertRowid)) as UserRow;
  }
  if (row.is_demo) {
    const count = (db.query('SELECT COUNT(*) AS n FROM campaigns WHERE user_id = ?').get(row.id) as { n: number }).n;
    if (count === 0) seedDemoData(row.id);
  }
  return row;
}

/* ------------------------------------------------------------------ */
/* Row mappers                                                         */
/* ------------------------------------------------------------------ */

function mapContent(r: any): ContentEntry {
  return {
    id: r.id,
    title: r.title,
    platform: r.platform,
    contentType: r.content_type,
    caption: r.caption,
    scheduledDate: r.scheduled_date,
    campaignId: r.campaign_id,
    campaignName: r.campaign_name ?? null,
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapLead(r: any): Lead {
  return {
    id: r.id,
    fullName: r.full_name,
    company: r.company,
    email: r.email,
    phone: r.phone,
    source: r.source,
    status: r.status,
    estimatedValue: r.estimated_value,
    notes: r.notes,
    dateAdded: r.date_added,
    campaignId: r.campaign_id,
    campaignName: r.campaign_name ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapTask(r: any): Task {
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    dueDate: r.due_date,
    priority: r.priority,
    status: r.status,
    campaignId: r.campaign_id,
    campaignName: r.campaign_name ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/* ------------------------------------------------------------------ */
/* Campaign performance sync                                           */
/* ------------------------------------------------------------------ */

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Keeps campaign_performance rows consistent with the campaign totals.
 * The sum of all monthly records always equals the campaign's totals.
 */
function syncPerformance(userId: number, campaignId: number): void {
  const camp = db.query('SELECT * FROM campaigns WHERE id = ? AND user_id = ?').get(campaignId, userId) as any;
  if (!camp) return;
  const records = db
    .query('SELECT * FROM campaign_performance WHERE campaign_id = ? AND user_id = ? ORDER BY period_month ASC, id ASC')
    .all(campaignId, userId) as any[];
  if (records.length === 0) {
    const hasActivity = camp.leads > 0 || camp.conversions > 0 || camp.revenue > 0 || camp.amount_spent > 0;
    if (!hasActivity) return;
    db.query(
      'INSERT INTO campaign_performance (user_id, campaign_id, period_month, leads, conversions, revenue, spend) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      userId,
      campaignId,
      monthStartOf(camp.start_date),
      camp.leads,
      camp.conversions,
      camp.revenue,
      camp.amount_spent
    );
    return;
  }

  const fields: { rec: string; camp: string; isInt: boolean }[] = [
    { rec: 'leads', camp: 'leads', isInt: true },
    { rec: 'conversions', camp: 'conversions', isInt: true },
    { rec: 'revenue', camp: 'revenue', isInt: false },
    { rec: 'spend', camp: 'amount_spent', isInt: false },
  ];

  for (const f of fields) {
    const target = Number(camp[f.camp]);
    const sum = records.reduce((s, r) => s + Number(r[f.rec]), 0);
    let diff = round2(target - sum);
    if (Math.abs(diff) < 0.005) continue;
    for (let i = records.length - 1; i >= 0 && Math.abs(diff) >= 0.005; i--) {
      const cur = Number(records[i][f.rec]);
      let next = cur + diff;
      if (next < 0) {
        diff = round2(next);
        next = 0;
      } else {
        diff = 0;
      }
      if (f.isInt) next = Math.round(next);
      else next = round2(next);
      records[i][f.rec] = next;
      db.query(`UPDATE campaign_performance SET ${f.rec} = ? WHERE id = ?`).run(next, records[i].id);
    }
  }
}

function buildBudgetSummary(userId: number): BudgetSummary {
  const camps = db.query('SELECT * FROM campaigns WHERE user_id = ? ORDER BY budget DESC, name ASC').all(userId) as any[];
  const byCampaign: BudgetRow[] = camps.map((c) => ({
    campaignId: c.id,
    campaignName: c.name,
    channel: c.channel,
    status: c.status,
    budget: c.budget,
    spent: c.amount_spent,
    remaining: round2(c.budget - c.amount_spent),
    overBudget: c.amount_spent > c.budget && c.budget >= 0 && c.amount_spent > 0,
  }));
  const totalBudget = round2(camps.reduce((s, c) => s + c.budget, 0));
  const totalSpent = round2(camps.reduce((s, c) => s + c.amount_spent, 0));

  const channelMap = new Map<string, { budget: number; spent: number }>();
  for (const c of camps) {
    const e = channelMap.get(c.channel) ?? { budget: 0, spent: 0 };
    e.budget += c.budget;
    e.spent += c.amount_spent;
    channelMap.set(c.channel, e);
  }
  const byChannel = Array.from(channelMap.entries())
    .map(([channel, e]) => ({
      channel,
      budget: round2(e.budget),
      spent: round2(e.spent),
      remaining: round2(e.budget - e.spent),
      utilization: e.budget > 0 ? round2((e.spent / e.budget) * 100) : 0,
    }))
    .sort((a, b) => b.budget - a.budget);

  return {
    totalBudget,
    totalSpent,
    remaining: round2(totalBudget - totalSpent),
    utilization: totalBudget > 0 ? round2((totalSpent / totalBudget) * 100) : 0,
    overBudgetCount: byCampaign.filter((r) => r.overBudget).length,
    byCampaign,
    byChannel,
  };
}

/* ------------------------------------------------------------------ */
/* App and public auth routes                                          */
/* ------------------------------------------------------------------ */

const app = new Hono();

app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message }, err.status as any);
  console.error('[MarketPilot] Unhandled error:', err);
  return c.json({ error: 'Something went wrong. Please try again.' }, 500);
});

app.notFound((c) => {
  if (c.req.path.startsWith('/api/')) return c.json({ error: 'Not found.' }, 404);
  return c.text('Not found', 404);
});

const authRoutes = new Hono();

authRoutes.post('/register', async (c) => {
  const b = await readBody(c);
  const name = str(b.name, 'Full name', { required: true, max: 80 });
  const email = emailField(b.email);
  const password = String(b.password ?? '');
  if (password.length < 8) fail('Password must be at least 8 characters.');
  if (password.length > 200) fail('Password is too long.');
  const existing = db.query('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) fail('An account with this email already exists.', 409);
  const hash = await Bun.password.hash(password, { algorithm: 'argon2id' });
  const res = db
    .query('INSERT INTO users (name, email, password_hash, is_demo, created_at) VALUES (?, ?, ?, 0, ?)')
    .run(name, email, hash, nowISO());
  const user = db.query('SELECT * FROM users WHERE id = ?').get(Number(res.lastInsertRowid)) as UserRow;
  createSession(c, user.id);
  return c.json({ user: mapUser(user) }, 201);
});

authRoutes.post('/login', async (c) => {
  const b = await readBody(c);
  const email = str(b.email, 'Email address', { required: true, max: 254 }).toLowerCase();
  const password = String(b.password ?? '');
  if (!email || !password) fail('Enter your email and password.');
  const user = db.query('SELECT * FROM users WHERE email = ?').get(email) as UserRow | null;
  const ok = user ? await Bun.password.verify(password, user.password_hash) : false;
  if (!user || !ok) fail('Email or password is incorrect.', 401);
  createSession(c, user!.id);
  return c.json({ user: mapUser(user!) });
});

authRoutes.post('/logout', (c) => {
  destroySession(c);
  return c.json({ ok: true });
});

authRoutes.get('/me', (c) => {
  const user = sessionUser(c);
  if (!user) return c.json({ user: null });
  return c.json({ user: mapUser(user) });
});

authRoutes.post('/demo', async (c) => {
  const user = await ensureDemoUser();
  createSession(c, user.id);
  return c.json({ user: mapUser(user) });
});

authRoutes.post('/forgot-password', async (c) => {
  const b = await readBody(c);
  const email = str(b.email, 'Email address', { required: true, max: 254 }).toLowerCase();
  const user = db.query('SELECT * FROM users WHERE email = ?').get(email) as UserRow | null;
  const message = 'If an account exists for that email, a password reset link has been created.';
  if (!user) return c.json({ message });
  const token = randomToken();
  const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  db.query('INSERT INTO password_resets (token, user_id, expires_at, used) VALUES (?, ?, ?, 0)').run(token, user.id, expires);
  // Email delivery is not configured in this local build, so the link is returned directly.
  return c.json({
    message,
    resetPath: `/reset-password?token=${token}`,
    emailDelivery: false,
    note: 'Email delivery is not configured in this local build. Use the link below to reset your password.',
  });
});

authRoutes.post('/reset-password', async (c) => {
  const b = await readBody(c);
  const token = str(b.token, 'Reset token', { required: true, max: 200 });
  const password = String(b.password ?? '');
  if (password.length < 8) fail('Password must be at least 8 characters.');
  if (password.length > 200) fail('Password is too long.');
  const row = db.query('SELECT * FROM password_resets WHERE token = ?').get(token) as any;
  if (!row || row.used || row.expires_at <= nowISO()) fail('This reset link is invalid or has expired.', 400);
  const hash = await Bun.password.hash(password, { algorithm: 'argon2id' });
  db.query('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, row.user_id);
  db.query('UPDATE password_resets SET used = 1 WHERE token = ?').run(token);
  db.query('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
  return c.json({ ok: true });
});

app.route('/api/auth', authRoutes);

// Public health check (used by hosting platforms such as Render).
app.get('/api/health', (c) => c.json({ ok: true, name: 'MarketPilot' }));

/* ------------------------------------------------------------------ */
/* Protected API                                                       */
/* ------------------------------------------------------------------ */

const api = new Hono<{ Variables: { user: UserRow } }>();

api.use('*', async (c, next) => {
  const user = sessionUser(c);
  if (!user) return c.json({ error: 'You must be signed in.' }, 401);
  c.set('user', user);
  await next();
});

api.get('/me', (c) => c.json({ user: mapUser(c.get('user')) }));

api.patch('/auth/profile', async (c) => {
  const user = c.get('user');
  const b = await readBody(c);
  const name = str(b.name, 'Full name', { required: true, max: 80 });
  const email = emailField(b.email);
  const other = db.query('SELECT id FROM users WHERE email = ? AND id != ?').get(email, user.id);
  if (other) fail('That email is already used by another account.', 409);

  let newHash: string | null = null;
  if (b.newPassword) {
    const current = String(b.currentPassword ?? '');
    if (!current) fail('Enter your current password to set a new one.');
    const ok = await Bun.password.verify(current, user.password_hash);
    if (!ok) fail('Current password is incorrect.', 400);
    const next = String(b.newPassword);
    if (next.length < 8) fail('New password must be at least 8 characters.');
    if (next.length > 200) fail('New password is too long.');
    newHash = await Bun.password.hash(next, { algorithm: 'argon2id' });
  }

  if (newHash) {
    db.query('UPDATE users SET name = ?, email = ?, password_hash = ? WHERE id = ?').run(name, email, newHash, user.id);
  } else {
    db.query('UPDATE users SET name = ?, email = ? WHERE id = ?').run(name, email, user.id);
  }
  const updated = db.query('SELECT * FROM users WHERE id = ?').get(user.id) as UserRow;
  return c.json({ user: mapUser(updated) });
});

api.post('/demo/reset', (c) => {
  const user = c.get('user');
  if (!user.is_demo) fail('Demo data reset is only available for the demo workspace.', 403);
  seedDemoData(user.id);
  return c.json({ ok: true });
});

/* ---------------------------- Dashboard --------------------------- */

api.get('/dashboard', (c) => {
  return c.json(buildDashboard(c.get('user').id));
});

/* ---------------------------- Campaigns --------------------------- */

function parseCampaign(b: Record<string, any>) {
  const name = str(b.name, 'Campaign name', { required: true, max: 120 });
  const description = str(b.description, 'Description', { max: 2000 });
  const channel = oneOf(b.channel, CHANNELS, 'Marketing channel');
  const startDate = dateField(b.startDate, 'Start date', true)!;
  const endDate = dateField(b.endDate, 'End date', true)!;
  if (endDate < startDate) fail('End date must be on or after the start date.');
  const budget = num(b.budget, 'Budget', { min: 0, max: 1_000_000_000 });
  const amountSpent = num(b.amountSpent, 'Amount spent', { min: 0, max: 1_000_000_000 });
  const status = oneOf(b.status, CAMPAIGN_STATUSES, 'Campaign status');
  const goals = str(b.goals, 'Campaign goals', { max: 2000 });
  const leads = int(b.leads, 'Leads generated', { min: 0, max: 100_000_000 });
  const conversions = int(b.conversions, 'Conversions', { min: 0, max: 100_000_000 });
  if (conversions > leads) fail('Conversions cannot be more than leads generated.');
  const revenue = num(b.revenue, 'Revenue attributed', { min: 0, max: 1_000_000_000_000 });
  return { name, description, channel, startDate, endDate, budget, amountSpent, status, goals, leads, conversions, revenue };
}

api.get('/campaigns', (c) => {
  const rows = db
    .query('SELECT * FROM campaigns WHERE user_id = ? ORDER BY (status = \'Active\') DESC, updated_at DESC, id DESC')
    .all(c.get('user').id) as any[];
  return c.json({ campaigns: rows.map(mapCampaign) });
});

api.get('/campaigns/:id', (c) => {
  const user = c.get('user');
  const id = idParam(c);
  const row = db.query('SELECT * FROM campaigns WHERE id = ? AND user_id = ?').get(id, user.id) as any;
  if (!row) fail('Campaign not found.', 404);
  const performance = db
    .query('SELECT * FROM campaign_performance WHERE campaign_id = ? AND user_id = ? ORDER BY period_month ASC')
    .all(id, user.id) as any[];
  return c.json({
    campaign: mapCampaign(row),
    performance: performance.map((p) => ({
      id: p.id,
      campaignId: p.campaign_id,
      periodMonth: p.period_month,
      leads: p.leads,
      conversions: p.conversions,
      revenue: p.revenue,
      spend: p.spend,
    })),
  });
});

api.post('/campaigns', (c) => {
  const user = c.get('user');
  return (async () => {
    const data = parseCampaign(await readBody(c));
    const now = nowISO();
    let id = 0;
    const tx = db.transaction(() => {
      const res = db
        .query(
          `INSERT INTO campaigns (user_id, name, description, channel, start_date, end_date, budget, amount_spent, status, goals, leads, conversions, revenue, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          user.id,
          data.name,
          data.description,
          data.channel,
          data.startDate,
          data.endDate,
          data.budget,
          data.amountSpent,
          data.status,
          data.goals,
          data.leads,
          data.conversions,
          data.revenue,
          now,
          now
        );
      id = Number(res.lastInsertRowid);
      db.query('INSERT INTO budgets (user_id, campaign_id, channel, amount, updated_at) VALUES (?, ?, ?, ?, ?)').run(
        user.id,
        id,
        data.channel,
        data.budget,
        now
      );
      syncPerformance(user.id, id);
    });
    tx();
    const row = db.query('SELECT * FROM campaigns WHERE id = ?').get(id) as any;
    return c.json({ campaign: mapCampaign(row) }, 201);
  })();
});

api.put('/campaigns/:id', async (c) => {
  const user = c.get('user');
  const id = idParam(c);
  const existing = db.query('SELECT id FROM campaigns WHERE id = ? AND user_id = ?').get(id, user.id);
  if (!existing) fail('Campaign not found.', 404);
  const data = parseCampaign(await readBody(c));
  const now = nowISO();
  const tx = db.transaction(() => {
    db.query(
      `UPDATE campaigns SET name = ?, description = ?, channel = ?, start_date = ?, end_date = ?, budget = ?, amount_spent = ?,
        status = ?, goals = ?, leads = ?, conversions = ?, revenue = ?, updated_at = ? WHERE id = ? AND user_id = ?`
    ).run(
      data.name,
      data.description,
      data.channel,
      data.startDate,
      data.endDate,
      data.budget,
      data.amountSpent,
      data.status,
      data.goals,
      data.leads,
      data.conversions,
      data.revenue,
      now,
      id,
      user.id
    );
    db.query(
      `INSERT INTO budgets (user_id, campaign_id, channel, amount, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, campaign_id) DO UPDATE SET channel = excluded.channel, amount = excluded.amount, updated_at = excluded.updated_at`
    ).run(user.id, id, data.channel, data.budget, now);
    syncPerformance(user.id, id);
  });
  tx();
  const row = db.query('SELECT * FROM campaigns WHERE id = ?').get(id) as any;
  return c.json({ campaign: mapCampaign(row) });
});

api.delete('/campaigns/:id', (c) => {
  const user = c.get('user');
  const id = idParam(c);
  const res = db.query('DELETE FROM campaigns WHERE id = ? AND user_id = ?').run(id, user.id);
  if (res.changes === 0) fail('Campaign not found.', 404);
  return c.json({ ok: true });
});

api.patch('/campaigns/:id/spend', async (c) => {
  const user = c.get('user');
  const id = idParam(c);
  const existing = db.query('SELECT id FROM campaigns WHERE id = ? AND user_id = ?').get(id, user.id);
  if (!existing) fail('Campaign not found.', 404);
  const b = await readBody(c);
  const amountSpent = num(b.amountSpent, 'Amount spent', { min: 0, max: 1_000_000_000 });
  const tx = db.transaction(() => {
    db.query('UPDATE campaigns SET amount_spent = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
      amountSpent,
      nowISO(),
      id,
      user.id
    );
    syncPerformance(user.id, id);
  });
  tx();
  return c.json({ ok: true, budget: buildBudgetSummary(user.id) });
});

/* ---------------------------- Content ----------------------------- */

function parseContent(b: Record<string, any>, userId: number) {
  return {
    title: str(b.title, 'Content title', { required: true, max: 160 }),
    platform: oneOf(b.platform, PLATFORMS, 'Platform'),
    contentType: oneOf(b.contentType, CONTENT_TYPES, 'Content type'),
    caption: str(b.caption, 'Caption or description', { max: 3000 }),
    scheduledDate: dateField(b.scheduledDate, 'Scheduled date', true)!,
    campaignId: optionalCampaignId(b.campaignId, userId),
    status: oneOf(b.status, CONTENT_STATUSES, 'Content status'),
  };
}

const CONTENT_SELECT = `SELECT ce.*, c.name AS campaign_name FROM content_entries ce LEFT JOIN campaigns c ON c.id = ce.campaign_id`;

api.get('/content', (c) => {
  const rows = db
    .query(`${CONTENT_SELECT} WHERE ce.user_id = ? ORDER BY ce.scheduled_date ASC, ce.id ASC`)
    .all(c.get('user').id) as any[];
  return c.json({ content: rows.map(mapContent) });
});

api.post('/content', async (c) => {
  const user = c.get('user');
  const data = parseContent(await readBody(c), user.id);
  const now = nowISO();
  const res = db
    .query(
      `INSERT INTO content_entries (user_id, title, platform, content_type, caption, scheduled_date, campaign_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(user.id, data.title, data.platform, data.contentType, data.caption, data.scheduledDate, data.campaignId, data.status, now, now);
  const id = Number(res.lastInsertRowid);
  const row = db.query(`${CONTENT_SELECT} WHERE ce.id = ? AND ce.user_id = ?`).get(id, user.id) as any;
  return c.json({ entry: mapContent(row) }, 201);
});

api.put('/content/:id', async (c) => {
  const user = c.get('user');
  const id = idParam(c);
  const existing = db.query('SELECT id FROM content_entries WHERE id = ? AND user_id = ?').get(id, user.id);
  if (!existing) fail('Content entry not found.', 404);
  const data = parseContent(await readBody(c), user.id);
  db.query(
    `UPDATE content_entries SET title = ?, platform = ?, content_type = ?, caption = ?, scheduled_date = ?, campaign_id = ?, status = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`
  ).run(data.title, data.platform, data.contentType, data.caption, data.scheduledDate, data.campaignId, data.status, nowISO(), id, user.id);
  const row = db.query(`${CONTENT_SELECT} WHERE ce.id = ? AND ce.user_id = ?`).get(id, user.id) as any;
  return c.json({ entry: mapContent(row) });
});

api.delete('/content/:id', (c) => {
  const user = c.get('user');
  const id = idParam(c);
  const res = db.query('DELETE FROM content_entries WHERE id = ? AND user_id = ?').run(id, user.id);
  if (res.changes === 0) fail('Content entry not found.', 404);
  return c.json({ ok: true });
});

/* ----------------------------- Leads ------------------------------ */

function parseLead(b: Record<string, any>, userId: number) {
  return {
    fullName: str(b.fullName, 'Full name', { required: true, max: 120 }),
    company: str(b.company, 'Company', { max: 120 }),
    email: emailField(b.email),
    phone: str(b.phone, 'Phone number', { max: 40 }),
    source: oneOf(b.source, LEAD_SOURCES, 'Lead source'),
    status: oneOf(b.status, LEAD_STATUSES, 'Lead status'),
    estimatedValue: num(b.estimatedValue, 'Estimated value', { min: 0, max: 1_000_000_000 }),
    notes: str(b.notes, 'Notes', { max: 3000 }),
    dateAdded: dateField(b.dateAdded, 'Date added', false) ?? todayISO(),
    campaignId: optionalCampaignId(b.campaignId, userId),
  };
}

const LEAD_SELECT = `SELECT l.*, c.name AS campaign_name FROM leads l LEFT JOIN campaigns c ON c.id = l.campaign_id`;

api.get('/leads', (c) => {
  const rows = db
    .query(`${LEAD_SELECT} WHERE l.user_id = ? ORDER BY l.date_added DESC, l.id DESC`)
    .all(c.get('user').id) as any[];
  return c.json({ leads: rows.map(mapLead) });
});

api.post('/leads', async (c) => {
  const user = c.get('user');
  const data = parseLead(await readBody(c), user.id);
  const now = nowISO();
  const res = db
    .query(
      `INSERT INTO leads (user_id, full_name, company, email, phone, source, status, estimated_value, notes, date_added, campaign_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(user.id, data.fullName, data.company, data.email, data.phone, data.source, data.status, data.estimatedValue, data.notes, data.dateAdded, data.campaignId, now, now);
  const id = Number(res.lastInsertRowid);
  const row = db.query(`${LEAD_SELECT} WHERE l.id = ? AND l.user_id = ?`).get(id, user.id) as any;
  return c.json({ lead: mapLead(row) }, 201);
});

api.put('/leads/:id', async (c) => {
  const user = c.get('user');
  const id = idParam(c);
  const existing = db.query('SELECT id FROM leads WHERE id = ? AND user_id = ?').get(id, user.id);
  if (!existing) fail('Lead not found.', 404);
  const data = parseLead(await readBody(c), user.id);
  db.query(
    `UPDATE leads SET full_name = ?, company = ?, email = ?, phone = ?, source = ?, status = ?, estimated_value = ?, notes = ?, date_added = ?, campaign_id = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`
  ).run(data.fullName, data.company, data.email, data.phone, data.source, data.status, data.estimatedValue, data.notes, data.dateAdded, data.campaignId, nowISO(), id, user.id);
  const row = db.query(`${LEAD_SELECT} WHERE l.id = ? AND l.user_id = ?`).get(id, user.id) as any;
  return c.json({ lead: mapLead(row) });
});

api.delete('/leads/:id', (c) => {
  const user = c.get('user');
  const id = idParam(c);
  const res = db.query('DELETE FROM leads WHERE id = ? AND user_id = ?').run(id, user.id);
  if (res.changes === 0) fail('Lead not found.', 404);
  return c.json({ ok: true });
});

/* ----------------------------- Tasks ------------------------------ */

function parseTask(b: Record<string, any>, userId: number) {
  return {
    title: str(b.title, 'Task title', { required: true, max: 160 }),
    description: str(b.description, 'Description', { max: 3000 }),
    dueDate: dateField(b.dueDate, 'Due date', false),
    priority: oneOf(b.priority, TASK_PRIORITIES, 'Priority'),
    status: oneOf(b.status, TASK_STATUSES, 'Task status'),
    campaignId: optionalCampaignId(b.campaignId, userId),
  };
}

const TASK_SELECT = `SELECT t.*, c.name AS campaign_name FROM tasks t LEFT JOIN campaigns c ON c.id = t.campaign_id`;

api.get('/tasks', (c) => {
  const rows = db
    .query(`${TASK_SELECT} WHERE t.user_id = ? ORDER BY (t.status = 'Completed'), (t.due_date IS NULL), t.due_date ASC, t.id ASC`)
    .all(c.get('user').id) as any[];
  return c.json({ tasks: rows.map(mapTask) });
});

api.post('/tasks', async (c) => {
  const user = c.get('user');
  const data = parseTask(await readBody(c), user.id);
  const now = nowISO();
  const res = db
    .query(
      `INSERT INTO tasks (user_id, title, description, due_date, priority, status, campaign_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(user.id, data.title, data.description, data.dueDate, data.priority, data.status, data.campaignId, now, now);
  const id = Number(res.lastInsertRowid);
  const row = db.query(`${TASK_SELECT} WHERE t.id = ? AND t.user_id = ?`).get(id, user.id) as any;
  return c.json({ task: mapTask(row) }, 201);
});

api.put('/tasks/:id', async (c) => {
  const user = c.get('user');
  const id = idParam(c);
  const existing = db.query('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(id, user.id);
  if (!existing) fail('Task not found.', 404);
  const data = parseTask(await readBody(c), user.id);
  db.query(
    `UPDATE tasks SET title = ?, description = ?, due_date = ?, priority = ?, status = ?, campaign_id = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`
  ).run(data.title, data.description, data.dueDate, data.priority, data.status, data.campaignId, nowISO(), id, user.id);
  const row = db.query(`${TASK_SELECT} WHERE t.id = ? AND t.user_id = ?`).get(id, user.id) as any;
  return c.json({ task: mapTask(row) });
});

api.patch('/tasks/:id/status', async (c) => {
  const user = c.get('user');
  const id = idParam(c);
  const existing = db.query('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(id, user.id);
  if (!existing) fail('Task not found.', 404);
  const b = await readBody(c);
  const status = oneOf(b.status, TASK_STATUSES, 'Task status');
  db.query('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(status, nowISO(), id, user.id);
  const row = db.query(`${TASK_SELECT} WHERE t.id = ? AND t.user_id = ?`).get(id, user.id) as any;
  return c.json({ task: mapTask(row) });
});

api.delete('/tasks/:id', (c) => {
  const user = c.get('user');
  const id = idParam(c);
  const res = db.query('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(id, user.id);
  if (res.changes === 0) fail('Task not found.', 404);
  return c.json({ ok: true });
});

/* ----------------------------- Budget ----------------------------- */

api.get('/budget', (c) => c.json(buildBudgetSummary(c.get('user').id)));

/* ---------------------------- Analytics --------------------------- */

function parseRange(c: Context): { from: string; to: string } {
  const today = todayISO();
  let from = c.req.query('from') || '';
  let to = c.req.query('to') || today;
  if (!from) from = `${today.slice(0, 4)}-01-01`;
  if (!validDate(from)) fail('Start of range is not a valid date.');
  if (!validDate(to)) fail('End of range is not a valid date.');
  if (from > to) fail('The start of the range must be before the end.');
  return { from, to };
}

api.get('/analytics', (c) => {
  const user = c.get('user');
  const { from, to } = parseRange(c);
  const idsRaw = c.req.query('campaignIds') || '';
  const ids = idsRaw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
  return c.json(buildAnalytics(user.id, from, to, ids.length ? ids : undefined));
});

app.route('/api', api);

/* ------------------------------------------------------------------ */
/* Static files (production build)                                     */
/* ------------------------------------------------------------------ */

const distDir = './dist';
if (existsSync(distDir)) {
  app.use('/assets/*', serveStatic({ root: distDir }));
  app.get('/favicon.svg', serveStatic({ path: `${distDir}/favicon.svg` }));
  app.get('*', serveStatic({ path: `${distDir}/index.html` }));
} else {
  app.get('/', (c) => c.json({ name: 'MarketPilot API', status: 'running', hint: 'Run the Vite dev server or build the frontend.' }));
}

// Start the demo workspace on first run.
ensureDemoUser().catch((err) => console.error('[MarketPilot] Could not prepare demo workspace:', err));

export { app };

export default {
  port: Number(process.env.PORT || 3001),
  // Listen on all interfaces so the app also works inside containers and on hosting platforms.
  hostname: '0.0.0.0',
  fetch: app.fetch,
};

# MarketPilot

**Smarter Marketing. Clearer Results.**

MarketPilot is a full-stack SaaS marketing management dashboard for freelancers, small business owners, marketing professionals and startups. It brings campaigns, a content planning calendar, leads (a light CRM), budgets, tasks, analytics and reports together in one clean workspace.

It ships with a **demo workspace** for a fictional business, **Northstar Creative Studio**, so you can try every feature without signing up.

---

## Demo mode

- On the sign-in page, click **Explore demo workspace**.
- Demo account: `demo@marketpilot.app` / `demo1234`.
- The demo contains **5 campaigns, 15 leads, 12 content entries, 10 tasks**, campaign budgets and **6 months of monthly performance records** for Northstar Creative Studio.
- All demo names, companies, emails and phone numbers are **fictional**. The UI labels demo data as fictional sample data.
- **Reset demo data** is available in the demo banner, the sidebar and Settings. It restores the original sample data.
- Demo reset is blocked for normal accounts, and every user only sees their own data.

---

## Features

### Design and branding
- Modern SaaS interface with the MarketPilot palette (navy `#111827`, royal blue `#2563EB`, teal `#14B8A6`, light gray `#F9FAFB`).
- Rounded cards, subtle shadows, consistent icons (Lucide), Inter typography.
- Collapsible sidebar on desktop, slide-in drawer on mobile.
- Light and dark mode (saved in the browser, follows the system preference first).
- Loading, empty and error states on every page.
- Responsive layouts for desktop, laptop, tablet and phone; tables scroll inside their cards so the page never overflows horizontally.

### Authentication
- Registration, login, logout, persistent sessions (30-day `HttpOnly`, `SameSite=Lax` cookie).
- Password reset with single-use, 30-minute tokens.
- Protected dashboard routes.
- Profile settings (name, email) and password change (requires the current password).
- Passwords are hashed with **Argon2id** (`Bun.password`); plaintext passwords are never stored.
- Server-side validation and user-scoped queries on every record.

### Dashboard
- Metrics: active campaigns, marketing spend, leads generated, average conversion rate, campaign ROI, upcoming tasks (with overdue count).
- Interactive charts: campaign performance over time (revenue vs. spend), spend by channel, leads & conversions, conversion-rate trend, leads by campaign.
- Recent campaigns table, upcoming activities (open tasks + scheduled content) and quick actions (Create Campaign, Add Lead, Schedule Content, Create Task).
- Metrics update as soon as data changes.

### Campaign management
- Create, edit, delete and view campaign details (with monthly performance records).
- Table view and card view (the choice is remembered).
- Search by name/description, filter by status chips and channel.
- Fields: name, description, channel, start date, end date, budget, amount spent, status, goals, leads, conversions, revenue attributed.
- Channels: Email Marketing, Social Media, Paid Advertising, Content Marketing, SEO, Other.
- Statuses: Draft, Scheduled, Active, Completed, Paused.
- Delete confirmation.

### Content calendar
- Month view and week view, with previous/next/Today navigation.
- Create, edit and delete content entries; click a day to add content on that date.
- Filters by platform and publishing status, colour-coded statuses.
- Fields: title, platform, content type, caption/description, scheduled date, campaign, status.
- Platforms: Instagram, TikTok, Facebook, LinkedIn, YouTube, Blog, Email Newsletter.
- Statuses: Idea, Draft, Scheduled, Published.
- **Planning only:** MarketPilot never publishes content. An entry counts as Published only when you mark it yourself.

### Leads (light CRM)
- Add, edit, delete, search, filter by status and sort by clicking column headers.
- Visual sales pipeline with counts and estimated values per stage (click a stage to filter).
- Fields: full name, company, email, phone, source, status, estimated value, notes, date added, campaign.
- Statuses: New, Contacted, Qualified, Converted, Lost.
- Stats: total leads, open pipeline value, converted value, lead conversion rate.

### Budget tracker
- Total budget, total spent, remaining budget and budget utilisation.
- Budget allocation by campaign and by channel.
- Charts: Budget vs. actual spending, Spending by channel, Campaign budget distribution.
- Manually update a campaign's spending; over-budget campaigns are flagged with a warning banner and red indicators.

### Analytics
- Metrics: campaign spend, leads, conversions, conversion rate, cost per lead, customer acquisition cost, ROI.
- Date range presets (30/90 days, 6 months, this month, this year, all time) and custom dates.
- Charts: spend vs. attributed revenue, conversion-rate trend, leads & conversions, channel spend vs. revenue.
- Channel performance breakdown and campaign comparison tables.
- Formulas (all guarded against division by zero — `—` is shown when a value cannot be calculated):
  - Conversion rate = `(Conversions / Leads) × 100`
  - Cost per lead = `Total spend / Total leads`
  - Customer acquisition cost = `Total spend / Acquired customers` — conversions are used as the acquired customer count, and CAC is **not** calculated when there are no conversions.
  - ROI = `((Attributed revenue − Campaign spend) / Campaign spend) × 100`
- Spend, revenue and results are manually entered or imported values; the UI labels them as such, not as guaranteed revenue.

### Tasks
- Create, edit, delete, mark complete, set due dates, priorities and campaign associations.
- List view and Kanban board (drag and drop on desktop, or use the status menu on each card).
- Priorities: Low, Medium, High. Statuses: To Do, In Progress, Completed.
- Overdue tasks are highlighted with red borders, due labels and an overdue counter.

### Reports
- Select campaigns (with Select all / Clear), choose a reporting period (presets or custom dates), and preview the exact figures that will be exported.
- **Export CSV:** campaign performance data for the selected period.
- **Download PDF:** campaign overview, performance summary, budget summary, lead generation results, campaign and channel tables, and simple bar charts (leads by campaign, revenue by campaign, spend by channel). Demo reports carry a “fictional sample data” note.
- Exports are generated from the selected data only.

---

## Technology stack

| Layer | Technology |
| --- | --- |
| Runtime / package manager | Bun 1.4 |
| Backend | Hono (API), Bun.serve (HTTP), cookie sessions |
| Database | SQLite through `bun:sqlite` (single file, foreign keys, WAL) |
| Password security | `Bun.password` (Argon2id) |
| Frontend | React 18 + TypeScript, Vite 6 |
| Routing | React Router 6 |
| Styling | Tailwind CSS 3 |
| Charts | Recharts |
| Icons | Lucide React |
| CSV | Built in the browser (Blob download) |
| PDF | jsPDF + jspdf-autotable (loaded on demand) |
| Tests | `bun test` (API and data-isolation tests against an in-memory database) |

### Database tables
`users`, `sessions`, `password_resets`, `campaigns`, `content_entries`, `leads`, `tasks`, `budgets`, `campaign_performance`.

- Every data table has a `user_id` foreign key with `ON DELETE CASCADE`; every query filters by the signed-in user.
- Content, leads and tasks reference a campaign with `ON DELETE SET NULL`, so they survive when a campaign is deleted.
- `budgets` stores one allocation row per campaign and stays in sync with the campaign budget and channel.
- `campaign_performance` stores one row per campaign per month. When you edit campaign totals or update spending, the latest monthly record is adjusted so that the sum of records always equals the campaign totals. This is why dashboard, budget, analytics and reports always agree.

---

## Getting started

### Prerequisites
- [Bun](https://bun.sh) 1.2 or newer (developed and tested on Bun 1.4.2).

### Install
```bash
bun install
```

### Development
```bash
bun run dev
```
This starts both servers:
- Web app (Vite): http://127.0.0.1:5173
- API (Hono): http://127.0.0.1:3001 — Vite proxies `/api` to it.

### Production-style run (single server)
```bash
bun run build
bun run start
```
Open http://127.0.0.1:3001. The Bun server serves the built frontend from `dist/` and the API under `/api`.

### Configuration (optional)
| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3001` | API / production server port (`bun run start`) |
| `API_PORT` | `3001` | API port used by `bun run dev` (the Vite proxy follows it) |
| `MP_DB_PATH` | `data/marketpilot.sqlite` | SQLite database file (use `:memory:` for a temporary database) |

The database file and the demo workspace are created automatically on first start. No secrets are stored in frontend code.

### Reset all data
Stop the server and delete `data/marketpilot.sqlite*`. The next start creates a fresh database and demo workspace.

---

## Publish MarketPilot online (Render)

MarketPilot is one Bun server that serves the API and the built React app, so it needs one web service. The repository includes [`render.yaml`](./render.yaml), a Render Blueprint that sets everything up.

### 1. Put the code on GitHub

Render deploys from a Git repository. Create an empty repository on GitHub, then run this in the project folder (replace the URL with your repository):

```bash
git init
git add .
git commit -m "MarketPilot"
git branch -M main
git remote add origin https://github.com/YOUR-NAME/marketpilot.git
git push -u origin main
```

`node_modules`, `dist` and the local database in `data/` are ignored by Git. Render builds and installs them itself.

### 2. Create the Render service

1. Sign up at [render.com](https://render.com) and connect your GitHub account.
2. In the Render Dashboard choose **New → Blueprint**.
3. Select your MarketPilot repository and click **Apply**. Render reads `render.yaml` and creates the web service.
4. When the build finishes, Render gives you a public HTTPS link such as `https://marketpilot-xxxx.onrender.com`.

Prefer to set it up by hand? Choose **New → Web Service** and use these values:

| Setting | Value |
| --- | --- |
| Runtime | Node (Render's Node runtime includes Bun) |
| Build Command | `bun install --frozen-lockfile && bun run build` |
| Start Command | `bun run start` |
| Health Check Path | `/api/health` |
| Environment variable | `MP_DB_PATH` = `data/marketpilot.sqlite` |

Render sets `PORT` automatically. The server listens on `0.0.0.0` and uses the platform's port.

### 3. Share the link

Open the `onrender.com` link, click **Explore demo workspace**, and check that the dashboard loads. Add the link to your portfolio, résumé or LinkedIn. Each visitor gets the same demo workspace; registered accounts stay private.

You can add a custom domain in Render under **Settings → Custom Domains**.

### 4. Publish updates

Push to the `main` branch. Render rebuilds and redeploys automatically.

### Free plan vs. persistent data

| | Free plan (`render.yaml` as shipped) | Paid plan + disk |
| --- | --- | --- |
| Cost | $0 | Cheapest paid instance plan (shown as Starter) plus a small disk |
| Demo workspace | Always comes back, because it seeds itself on start | Kept |
| Accounts you register | Lost when the service redeploys, restarts or wakes from sleep | Kept |
| Sleep | Sleeps after 15 minutes without visitors; first visit takes about 1 minute | Never sleeps |

For the **persistent** option, edit `render.yaml`: set `plan: 0.5c-512mb`, add the `disk` block (`mountPath: /data`, `sizeGB: 1`), and set `MP_DB_PATH` to `/data/marketpilot.sqlite`. The comment block at the bottom of `render.yaml` has the exact lines. Then push, and Render syncs the Blueprint.

The free plan is enough for a portfolio link. Visitors can test every feature, and the demo data resets cleanly.

### Other hosts

Any host that runs a Bun server works (Railway, Fly.io, a VPS, or Docker). Build with `bun install --frozen-lockfile && bun run build`, start with `bun run start`, set `PORT` if the host requires one, and mount a persistent disk at the folder used by `MP_DB_PATH` if you want data to survive redeploys.

---

## Testing and checks

```bash
bun test          # 13 API tests: auth, hashing, data isolation, demo data, formulas, CRUD, validation, sync
bun run typecheck # TypeScript check for frontend, backend and shared types
bun run build     # Production build of the frontend
```

The tests set `MP_DB_PATH=:memory:`, so they never touch your real database.

---

## Project structure

```
server/
  index.ts        Hono API: auth, campaigns, content, leads, tasks, budget, analytics, demo
  db.ts           SQLite schema and connection
  demo.ts         Demo data for Northstar Creative Studio
  insights.ts     Dashboard, analytics and metric calculations
  api.test.ts     API tests (bun:test)
shared/
  constants.ts    Channels, statuses, platforms, colours (shared by client and server)
  types.ts        Shared TypeScript types
src/
  App.tsx         Routes and auth guards
  components/     Layout, charts, entity forms, UI primitives, logo
  context/        Auth, theme and toast providers
  hooks/          useData data-loading hook
  lib/            API client, formatters, report exports (CSV + PDF)
  pages/          Dashboard, Campaigns, Calendar, Leads, Budget, Analytics, Tasks, Reports, Settings, auth pages
dev.ts            Runs API + Vite together for development
```

---

## Known limitations

- **No email delivery.** Password reset creates a real, single-use token, but no email is sent in this local build. The reset link is returned directly to the browser and clearly labelled as a local-build convenience. Connect an email provider before using this in production.
- **Content calendar is planning only.** There is no integration with social networks. Nothing is published automatically, and status changes are manual.
- **Performance data is monthly.** Time-series metrics use one record per campaign per month, so date ranges select whole months. Editing a campaign's totals adjusts the latest month's record.
- **Manual and estimated values.** Spend, revenue, leads, conversions and lead values are entered by the user. Conversion rate, ROI, cost per lead and CAC are calculated from those stored values; they are not audited financial figures.
- **CAC definition.** Conversions are the only acquired-customer count available, so CAC = spend ÷ conversions and is hidden when there are no conversions.
- **Single currency.** All money values are shown in USD.
- **Individual workspaces.** There are no teams, shared workspaces or role permissions; each account is private to one user.
- **Password change vs. reset.** Resetting a forgotten password signs out all sessions. Changing the password in Settings keeps the current session active.
- **Local security posture.** Sessions use `HttpOnly`, `SameSite=Lax` cookies and JSON body parsing; HTTPS adds the `Secure` flag automatically. There is no rate limiting, email verification or two-factor authentication, and CSRF protection relies on the SameSite cookie policy. Add these before a public production launch.
- **SQLite.** The single-file database is ideal for local use and small deployments. For larger multi-instance deployments, move to a server database.
- **Basic PDF charts.** PDF charts are simple vector bar charts drawn by the report code, not the on-screen interactive charts.
- **Progressive enhancement.** The app requires JavaScript and a modern browser. Drag and drop on the Kanban board is desktop-oriented; every card also has a status menu for touch and keyboard users.

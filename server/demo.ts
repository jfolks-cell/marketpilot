import { db, nowISO } from './db';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local date string for a day offset from today. */
function day(offset: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return toISO(d);
}

/** First day of a month, offset from the current month (0 = this month, -5 = five months ago). */
function month(offset: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(1);
  d.setMonth(d.getMonth() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
}

interface DemoRecord {
  m: number; // month index 0..5, where 0 is five months ago and 5 is this month
  leads: number;
  conversions: number;
  revenue: number;
  spend: number;
}

interface DemoCampaign {
  name: string;
  description: string;
  channel: string;
  status: string;
  budget: number;
  startOffset: number;
  endOffset: number;
  goals: string;
  records: DemoRecord[];
}

/**
 * Sample data for the fictional business "Northstar Creative Studio".
 * All names, companies, emails and phone numbers are fictional.
 * Campaign totals are derived from the performance records, so every
 * dashboard metric matches the stored records.
 */
const CAMPAIGNS: DemoCampaign[] = [
  {
    name: 'Holiday Gift Guide Campaign',
    description:
      'Seasonal email series and social stories promoting a curated gift guide for small retail brands.',
    channel: 'Email Marketing',
    status: 'Active',
    budget: 8000,
    startOffset: -75,
    endOffset: 15,
    goals: 'Grow email revenue for December, reach 400 marketing-qualified leads, keep cost per lead under $12.',
    records: [
      { m: 3, leads: 60, conversions: 7, revenue: 2100, spend: 650 },
      { m: 4, leads: 110, conversions: 15, revenue: 4300, spend: 1100 },
      { m: 5, leads: 150, conversions: 22, revenue: 6400, spend: 1500 },
    ],
  },
  {
    name: 'Brand Refresh Launch',
    description:
      'Multi-platform launch of the studio rebrand, with teaser reels, carousels and a LinkedIn announcement.',
    channel: 'Social Media',
    status: 'Active',
    budget: 12000,
    startOffset: -120,
    endOffset: 30,
    goals: 'Build awareness for the new brand, grow engaged followers by 25%, generate 600 leads.',
    records: [
      { m: 0, leads: 45, conversions: 3, revenue: 900, spend: 1400 },
      { m: 1, leads: 70, conversions: 6, revenue: 1700, spend: 1500 },
      { m: 2, leads: 95, conversions: 9, revenue: 2600, spend: 1700 },
      { m: 3, leads: 130, conversions: 14, revenue: 4100, spend: 1900 },
      { m: 4, leads: 160, conversions: 18, revenue: 5200, spend: 1800 },
      { m: 5, leads: 110, conversions: 11, revenue: 3300, spend: 1600 },
    ],
  },
  {
    name: 'Q4 Paid Search Push',
    description:
      'Search and retargeting ads focused on high-intent keywords for design and content retainers.',
    channel: 'Paid Advertising',
    status: 'Completed',
    budget: 15000,
    startOffset: -160,
    endOffset: -20,
    goals: 'Capture Q4 demand, convert 50 qualified leads, reach a 3x return on ad spend.',
    records: [
      { m: 0, leads: 70, conversions: 5, revenue: 1800, spend: 2100 },
      { m: 1, leads: 95, conversions: 9, revenue: 3100, spend: 2700 },
      { m: 2, leads: 120, conversions: 12, revenue: 4300, spend: 3200 },
      { m: 3, leads: 110, conversions: 11, revenue: 3900, spend: 3400 },
      { m: 4, leads: 85, conversions: 8, revenue: 2900, spend: 2700 },
      { m: 5, leads: 40, conversions: 4, revenue: 1400, spend: 1600 },
    ],
  },
  {
    name: 'SEO Content Engine',
    description:
      'Ongoing blog and resource hub program to win organic traffic for small business marketing keywords.',
    channel: 'SEO',
    status: 'Paused',
    budget: 6000,
    startOffset: -140,
    endOffset: 45,
    goals: 'Publish 8 cornerstone guides, rank in the top 10 for 15 keywords, grow organic leads.',
    records: [
      { m: 1, leads: 20, conversions: 1, revenue: 600, spend: 700 },
      { m: 2, leads: 35, conversions: 3, revenue: 1000, spend: 800 },
      { m: 3, leads: 50, conversions: 5, revenue: 1700, spend: 900 },
      { m: 4, leads: 65, conversions: 7, revenue: 2400, spend: 1000 },
      { m: 5, leads: 80, conversions: 9, revenue: 3100, spend: 900 },
    ],
  },
  {
    name: 'Webinar Funnel: Design Masters',
    description:
      'Live webinar funnel with a landing page, email reminders and a replay sequence planned for next month.',
    channel: 'Content Marketing',
    status: 'Scheduled',
    budget: 5000,
    startOffset: 10,
    endOffset: 60,
    goals: 'Fill 300 webinar seats, convert 40 attendees into discovery calls.',
    records: [],
  },
];

const LEADS: {
  fullName: string;
  company: string;
  email: string;
  phone: string;
  source: string;
  status: string;
  estimatedValue: number;
  notes: string;
  dayOffset: number;
  campaign: number | null;
}[] = [
  { fullName: 'Maya Thompson', company: 'Brightline Interiors', email: 'maya.thompson@brightline-interiors.example', phone: '(555) 010-4821', source: 'Referral', status: 'Qualified', estimatedValue: 4800, notes: 'Asked for a holiday email campaign quote. Follow up next week.', dayOffset: -2, campaign: 0 },
  { fullName: 'Daniel Okafor', company: 'Okafor & Co. Legal', email: 'daniel.okafor@okaforco.example', phone: '(555) 010-7734', source: 'Website', status: 'New', estimatedValue: 3200, notes: 'Downloaded the brand strategy checklist.', dayOffset: -1, campaign: 1 },
  { fullName: 'Sofia Ramirez', company: 'Luna Bloom Skincare', email: 'sofia.ramirez@lunabloom.example', phone: '(555) 010-2290', source: 'Social Media', status: 'Contacted', estimatedValue: 6500, notes: 'Replied to the Instagram ad. Wants a social content package.', dayOffset: -4, campaign: 1 },
  { fullName: 'Ethan Walsh', company: 'Northwind Coffee Roasters', email: 'ethan.walsh@northwindcoffee.example', phone: '(555) 010-5587', source: 'Paid Ads', status: 'Qualified', estimatedValue: 5200, notes: 'Booked a discovery call about paid search.', dayOffset: -6, campaign: 2 },
  { fullName: 'Priya Nair', company: 'Bluepeak Fitness', email: 'priya.nair@bluepeakfit.example', phone: '(555) 010-9083', source: 'Email Campaign', status: 'Converted', estimatedValue: 7800, notes: 'Signed a 3-month content retainer.', dayOffset: -12, campaign: 3 },
  { fullName: 'Lucas Meyer', company: 'Harbor & Pine Furniture', email: 'lucas.meyer@harborpine.example', phone: '(555) 010-6640', source: 'Website', status: 'New', estimatedValue: 2500, notes: 'Requested the SEO audit guide.', dayOffset: -1, campaign: 3 },
  { fullName: 'Aisha Bennett', company: 'The Paper Fox Studio', email: 'aisha.bennett@paperfox.example', phone: '(555) 010-1182', source: 'Event', status: 'Contacted', estimatedValue: 4100, notes: 'Met at the local small business expo.', dayOffset: -8, campaign: null },
  { fullName: 'Noah Fitzgerald', company: 'Summit Trail Outfitters', email: 'noah.fitzgerald@summittrail.example', phone: '(555) 010-3365', source: 'Referral', status: 'Lost', estimatedValue: 3000, notes: 'Chose an in-house team. Revisit next quarter.', dayOffset: -18, campaign: 2 },
  { fullName: 'Chloe Dubois', company: 'Maison Verte Catering', email: 'chloe.dubois@maisonverte.example', phone: '(555) 010-7749', source: 'Social Media', status: 'New', estimatedValue: 2200, notes: 'Sent a direct message about the holiday promo.', dayOffset: -3, campaign: 0 },
  { fullName: 'Marcus Johnson', company: 'Ironclad Home Security', email: 'marcus.johnson@ironcladhome.example', phone: '(555) 010-2264', source: 'Cold Outreach', status: 'Contacted', estimatedValue: 5900, notes: 'Opening email was opened three times.', dayOffset: -5, campaign: 2 },
  { fullName: 'Hannah Kim', company: 'Willow Creek Dental', email: 'hannah.kim@willowcreekdental.example', phone: '(555) 010-8817', source: 'Website', status: 'Qualified', estimatedValue: 7200, notes: 'Wants a full funnel review before the new year.', dayOffset: -7, campaign: 0 },
  { fullName: 'Oliver Grant', company: 'Grant & Sons Landscaping', email: 'oliver.grant@grantandsons.example', phone: '(555) 010-4490', source: 'Paid Ads', status: 'Converted', estimatedValue: 4600, notes: 'Approved the landing page project.', dayOffset: -15, campaign: 2 },
  { fullName: 'Isabella Rossi', company: 'Bella Vita Bakery', email: 'isabella.rossi@bellavita.example', phone: '(555) 010-3128', source: 'Email Campaign', status: 'New', estimatedValue: 1800, notes: 'Opened the newsletter and filled out the form.', dayOffset: -1, campaign: 0 },
  { fullName: 'Jamal Carter', company: 'Carter Auto Group', email: 'jamal.carter@carterauto.example', phone: '(555) 010-6052', source: 'Referral', status: 'Lost', estimatedValue: 8000, notes: 'Budget frozen until spring.', dayOffset: -22, campaign: 1 },
  { fullName: 'Grace Liu', company: 'Pebble & Thread', email: 'grace.liu@pebblethread.example', phone: '(555) 010-9376', source: 'Event', status: 'Contacted', estimatedValue: 3800, notes: 'Interested in the webinar funnel.', dayOffset: -9, campaign: null },
];

const CONTENT: {
  title: string;
  platform: string;
  contentType: string;
  caption: string;
  dayOffset: number;
  campaign: number | null;
  status: string;
}[] = [
  { title: 'Holiday Gift Guide — Email 1', platform: 'Email Newsletter', contentType: 'Email', caption: 'Our top 10 gifts under $50, with a story behind each pick.', dayOffset: -9, campaign: 0, status: 'Published' },
  { title: 'Holiday Gift Guide — Email 2', platform: 'Email Newsletter', contentType: 'Email', caption: 'Last-minute gifts that still arrive on time.', dayOffset: -2, campaign: 0, status: 'Published' },
  { title: 'Behind the Brand: Studio Tour', platform: 'Instagram', contentType: 'Reel', caption: 'A 30-second behind-the-scenes tour of our studio and the team.', dayOffset: -5, campaign: 1, status: 'Published' },
  { title: 'Brand Refresh — Teaser Post', platform: 'Instagram', contentType: 'Carousel', caption: 'Five slides that hint at the new look. Keep the logo hidden until slide five.', dayOffset: 1, campaign: 1, status: 'Scheduled' },
  { title: 'New Look, Same North Star', platform: 'LinkedIn', contentType: 'Image Post', caption: 'The full story behind our brand refresh and what it means for clients.', dayOffset: 3, campaign: 1, status: 'Scheduled' },
  { title: 'Holiday Gift Guide — Story Series', platform: 'Instagram', contentType: 'Story', caption: 'Countdown stickers and product links for the final gifting week.', dayOffset: 2, campaign: 0, status: 'Scheduled' },
  { title: 'Design Masters Webinar Promo', platform: 'LinkedIn', contentType: 'Image Post', caption: 'Join our live session on portfolio storytelling. Registration link in comments.', dayOffset: 5, campaign: 4, status: 'Scheduled' },
  { title: 'Design Masters Webinar Reminder', platform: 'Email Newsletter', contentType: 'Email', caption: 'A reminder that starts 24 hours before the webinar.', dayOffset: 8, campaign: 4, status: 'Draft' },
  { title: 'Q4 Paid Search — Landing Page Copy', platform: 'Facebook', contentType: 'Text Post', caption: 'Ad copy variants for the final push. Lead with the free funnel audit.', dayOffset: -6, campaign: 2, status: 'Published' },
  { title: 'TikTok Tip of the Week', platform: 'TikTok', contentType: 'Short Video', caption: "Hook: 'Stop guessing your marketing budget.' Three quick tips in 45 seconds.", dayOffset: 4, campaign: 1, status: 'Scheduled' },
  { title: 'How to Plan a Marketing Budget', platform: 'Blog', contentType: 'Blog Post', caption: 'A practical guide for small business owners, with a free template.', dayOffset: -12, campaign: 3, status: 'Published' },
  { title: '2027 Marketing Trends (Idea)', platform: 'YouTube', contentType: 'Long-form Video', caption: 'Outline: AI workflows, short-form video and first-party data.', dayOffset: 14, campaign: 3, status: 'Idea' },
];

const TASKS: {
  title: string;
  description: string;
  dueOffset: number;
  priority: string;
  status: string;
  campaign: number | null;
}[] = [
  { title: 'Finalize holiday email copy', description: 'Proofread the last gift guide email and send it to the client for approval.', dueOffset: -2, priority: 'High', status: 'In Progress', campaign: 0 },
  { title: 'Approve brand refresh moodboard', description: 'Review the final color and type choices with the design lead.', dueOffset: -1, priority: 'High', status: 'Completed', campaign: 1 },
  { title: 'Launch retargeting ads for paid search', description: 'Upload audience lists and switch on the retargeting campaign.', dueOffset: -1, priority: 'High', status: 'To Do', campaign: 2 },
  { title: 'Write webinar landing page', description: 'Draft the headline, speaker bios and registration form copy.', dueOffset: 3, priority: 'High', status: 'In Progress', campaign: 4 },
  { title: 'Record studio tour reel', description: 'Film and edit a 30-second studio tour for Instagram.', dueOffset: 1, priority: 'Medium', status: 'To Do', campaign: 1 },
  { title: 'Review December budget report', description: 'Check spending against allocations and flag any campaign over budget.', dueOffset: 4, priority: 'Medium', status: 'To Do', campaign: null },
  { title: 'Follow up with qualified leads', description: 'Send tailored proposals to the three qualified leads from this week.', dueOffset: 2, priority: 'High', status: 'To Do', campaign: null },
  { title: 'Refresh SEO keyword list', description: 'Add seasonal keywords for January and remove low-intent terms.', dueOffset: 7, priority: 'Low', status: 'To Do', campaign: 3 },
  { title: 'Book guest speaker for webinar', description: 'Confirm the guest speaker and collect their headshot and bio.', dueOffset: -3, priority: 'Medium', status: 'Completed', campaign: 4 },
  { title: 'Prepare Q1 campaign brief', description: 'Collect goals, budgets and channel ideas for the first quarter plan.', dueOffset: 10, priority: 'Medium', status: 'To Do', campaign: null },
];

export function seedDemoData(userId: number): void {
  const now = nowISO();

  const run = db.transaction(() => {
    db.query('DELETE FROM campaign_performance WHERE user_id = ?').run(userId);
    db.query('DELETE FROM budgets WHERE user_id = ?').run(userId);
    db.query('DELETE FROM tasks WHERE user_id = ?').run(userId);
    db.query('DELETE FROM leads WHERE user_id = ?').run(userId);
    db.query('DELETE FROM content_entries WHERE user_id = ?').run(userId);
    db.query('DELETE FROM campaigns WHERE user_id = ?').run(userId);

    const insertCampaign = db.prepare(
      `INSERT INTO campaigns (user_id, name, description, channel, start_date, end_date, budget, amount_spent, status, goals, leads, conversions, revenue, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertPerf = db.prepare(
      `INSERT INTO campaign_performance (user_id, campaign_id, period_month, leads, conversions, revenue, spend)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const insertBudget = db.prepare(
      `INSERT INTO budgets (user_id, campaign_id, channel, amount, updated_at) VALUES (?, ?, ?, ?, ?)`
    );

    const campaignIds: number[] = [];
    for (const camp of CAMPAIGNS) {
      const totals = { leads: 0, conversions: 0, revenue: 0, spend: 0 };
      for (const r of camp.records) {
        totals.leads += r.leads;
        totals.conversions += r.conversions;
        totals.revenue += r.revenue;
        totals.spend += r.spend;
      }

      const created = `${day(camp.startOffset)}T09:00:00.000Z`;
      const res = insertCampaign.run(
        userId,
        camp.name,
        camp.description,
        camp.channel,
        day(camp.startOffset),
        day(camp.endOffset),
        camp.budget,
        totals.spend,
        camp.status,
        camp.goals,
        totals.leads,
        totals.conversions,
        totals.revenue,
        created,
        now
      );
      const id = Number(res.lastInsertRowid);
      campaignIds.push(id);

      for (const r of camp.records) {
        insertPerf.run(userId, id, month(r.m - 5), r.leads, r.conversions, r.revenue, r.spend);
      }
      insertBudget.run(userId, id, camp.channel, camp.budget, now);
    }

    const insertContent = db.prepare(
      `INSERT INTO content_entries (user_id, title, platform, content_type, caption, scheduled_date, campaign_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const c of CONTENT) {
      insertContent.run(
        userId,
        c.title,
        c.platform,
        c.contentType,
        c.caption,
        day(c.dayOffset),
        c.campaign === null ? null : campaignIds[c.campaign],
        c.status,
        now,
        now
      );
    }

    const insertLead = db.prepare(
      `INSERT INTO leads (user_id, full_name, company, email, phone, source, status, estimated_value, notes, date_added, campaign_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const l of LEADS) {
      insertLead.run(
        userId,
        l.fullName,
        l.company,
        l.email,
        l.phone,
        l.source,
        l.status,
        l.estimatedValue,
        l.notes,
        day(l.dayOffset),
        l.campaign === null ? null : campaignIds[l.campaign],
        now,
        now
      );
    }

    const insertTask = db.prepare(
      `INSERT INTO tasks (user_id, title, description, due_date, priority, status, campaign_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const t of TASKS) {
      insertTask.run(
        userId,
        t.title,
        t.description,
        day(t.dueOffset),
        t.priority,
        t.status,
        t.campaign === null ? null : campaignIds[t.campaign],
        now,
        now
      );
    }
  });

  run();
}

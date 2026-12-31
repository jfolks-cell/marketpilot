export const CHANNELS = [
  'Email Marketing',
  'Social Media',
  'Paid Advertising',
  'Content Marketing',
  'SEO',
  'Other',
] as const;

export const CAMPAIGN_STATUSES = ['Draft', 'Scheduled', 'Active', 'Completed', 'Paused'] as const;

export const PLATFORMS = [
  'Instagram',
  'TikTok',
  'Facebook',
  'LinkedIn',
  'YouTube',
  'Blog',
  'Email Newsletter',
] as const;

export const CONTENT_STATUSES = ['Idea', 'Draft', 'Scheduled', 'Published'] as const;

export const CONTENT_TYPES = [
  'Social Post',
  'Carousel',
  'Reel',
  'Short Video',
  'Story',
  'Image Post',
  'Text Post',
  'Long-form Video',
  'Blog Post',
  'Email',
  'Other',
] as const;

export const LEAD_STATUSES = ['New', 'Contacted', 'Qualified', 'Converted', 'Lost'] as const;

export const LEAD_SOURCES = [
  'Website',
  'Referral',
  'Social Media',
  'Email Campaign',
  'Paid Ads',
  'Event',
  'Cold Outreach',
  'Other',
] as const;

export const TASK_PRIORITIES = ['Low', 'Medium', 'High'] as const;
export const TASK_STATUSES = ['To Do', 'In Progress', 'Completed'] as const;

export const CHANNEL_COLORS: Record<string, string> = {
  'Email Marketing': '#2563EB',
  'Social Media': '#14B8A6',
  'Paid Advertising': '#F59E0B',
  'Content Marketing': '#8B5CF6',
  SEO: '#10B981',
  Other: '#64748B',
};

export const STATUS_COLORS: Record<string, string> = {
  Draft: '#64748B',
  Scheduled: '#8B5CF6',
  Active: '#2563EB',
  Completed: '#10B981',
  Paused: '#F59E0B',
  Idea: '#F59E0B',
  'To Do': '#64748B',
  'In Progress': '#2563EB',
  New: '#2563EB',
  Contacted: '#8B5CF6',
  Qualified: '#14B8A6',
  Converted: '#10B981',
  Lost: '#EF4444',
  Published: '#10B981',
  High: '#EF4444',
  Medium: '#F59E0B',
  Low: '#64748B',
};

export const DEMO_EMAIL = 'demo@marketpilot.app';
export const DEMO_PASSWORD = 'demo1234';
export const DEMO_BUSINESS = 'Northstar Creative Studio';

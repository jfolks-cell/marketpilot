const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** YYYY-MM-DD in local time. */
export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDays(dateStr: string, days: number): string {
  const d = parseISODate(dateStr);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function dayOffset(days: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Whole days from today to dateStr (negative = in the past). */
export function daysFromToday(dateStr: string): number {
  const a = parseISODate(todayISO()).getTime();
  const b = parseISODate(dateStr).getTime();
  return Math.round((b - a) / 86400000);
}

export function formatDate(dateStr: string | null, style: 'long' | 'medium' | 'short' = 'medium'): string {
  if (!dateStr) return '—';
  const d = parseISODate(dateStr.slice(0, 10));
  if (Number.isNaN(d.getTime())) return '—';
  if (style === 'long') return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  if (style === 'short') return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`;
  return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function monthTitle(year: number, monthIndex: number): string {
  return `${MONTHS[monthIndex]} ${year}`;
}

export function weekdayShort(d: Date): string {
  return WEEKDAYS[d.getDay()];
}

export function relativeDue(dateStr: string | null): { label: string; overdue: boolean; today: boolean } {
  if (!dateStr) return { label: 'No due date', overdue: false, today: false };
  const diff = daysFromToday(dateStr);
  if (diff === 0) return { label: 'Due today', overdue: false, today: true };
  if (diff < 0) return { label: `${Math.abs(diff)} day${Math.abs(diff) === 1 ? '' : 's'} overdue`, overdue: true, today: false };
  if (diff === 1) return { label: 'Due tomorrow', overdue: false, today: false };
  return { label: `Due ${formatDate(dateStr, 'short')}`, overdue: false, today: false };
}

const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const intFmt = new Intl.NumberFormat('en-US');

export function currency(n: number | null | undefined, decimals: 0 | 2 = 0): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return decimals === 2 ? usd2.format(n) : usd0.format(n);
}

export function compactCurrency(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
  if (abs >= 1_000) return `$${(n / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return `$${Math.round(n)}`;
}

export function number(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return intFmt.format(n);
}

export function percent(n: number | null | undefined, decimals = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return `${n.toFixed(decimals)}%`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

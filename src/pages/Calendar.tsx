import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  Info,
  Plus,
  Trash2,
} from 'lucide-react';
import { CONTENT_STATUSES, PLATFORMS, STATUS_COLORS } from '../../shared/constants';
import type { Campaign, ContentEntry } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { useData } from '../hooks/useData';
import { cx, formatDate, monthTitle, toISODate, todayISO, weekdayShort } from '../lib/format';
import { ContentFormModal } from '../components/EntityForms';
import { ConfirmDialog, EmptyState, ErrorState, LoadingBlock, PageHeader, Segmented } from '../components/ui';

interface DayCell {
  date: Date;
  iso: string;
  inMonth: boolean;
}

function monthCells(cursor: Date): DayCell[] {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1, 12);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const total = Math.ceil((first.getDay() + daysInMonth) / 7) * 7;
  const cells: DayCell[] = [];
  for (let i = 0; i < total; i++) {
    const d = new Date(year, month, 1 - first.getDay() + i, 12);
    cells.push({ date: d, iso: toISODate(d), inMonth: d.getMonth() === month });
  }
  return cells;
}

function weekCells(cursor: Date): DayCell[] {
  const cells: DayCell[] = [];
  const start = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - cursor.getDay(), 12);
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    cells.push({ date: d, iso: toISODate(d), inMonth: true });
  }
  return cells;
}

function EntryChip({ entry, onClick, compact }: { entry: ContentEntry; onClick: () => void; compact?: boolean }) {
  const color = STATUS_COLORS[entry.status] ?? '#64748B';
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={`${entry.title} · ${entry.platform} · ${entry.status}`}
      className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[10px] font-medium leading-tight transition hover:brightness-95 dark:hover:brightness-125 sm:text-xs"
      style={{ backgroundColor: `${color}1A`, color }}
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <span className="min-w-0 flex-1 truncate">{entry.title}</span>
      {!compact && <span className="hidden shrink-0 opacity-70 lg:inline">{entry.platform.split(' ')[0]}</span>}
    </button>
  );
}

export default function CalendarPage() {
  const { toast } = useToast();
  const { data, loading, error, reload } = useData<{ content: ContentEntry[] }>(() => api('/content'), []);
  const { data: campaignsData } = useData<{ campaigns: Campaign[] }>(() => api('/campaigns'), []);
  const entries = data?.content ?? [];
  const campaigns = campaignsData?.campaigns ?? [];

  const [view, setView] = useState<'month' | 'week'>('month');
  const [cursor, setCursor] = useState<Date>(() => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    return d;
  });
  const [platform, setPlatform] = useState('All');
  const [status, setStatus] = useState('All');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ContentEntry | null>(null);
  const [defaultDate, setDefaultDate] = useState<string | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<ContentEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const today = todayISO();

  const filtered = useMemo(
    () =>
      entries.filter((e) => {
        if (platform !== 'All' && e.platform !== platform) return false;
        if (status !== 'All' && e.status !== status) return false;
        return true;
      }),
    [entries, platform, status]
  );

  const byDate = useMemo(() => {
    const map = new Map<string, ContentEntry[]>();
    for (const e of filtered) {
      const list = map.get(e.scheduledDate) ?? [];
      list.push(e);
      map.set(e.scheduledDate, list);
    }
    return map;
  }, [filtered]);

  const cells = useMemo(() => (view === 'month' ? monthCells(cursor) : weekCells(cursor)), [view, cursor]);

  const move = (dir: number) => {
    setCursor((c) => {
      if (view === 'month') return new Date(c.getFullYear(), c.getMonth() + dir, 1, 12);
      return new Date(c.getFullYear(), c.getMonth(), c.getDate() + 7 * dir, 12);
    });
  };

  const goToday = () => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    setCursor(d);
  };

  const heading = view === 'month' ? monthTitle(cursor.getFullYear(), cursor.getMonth()) : `${formatDate(cells[0].iso, 'short')} – ${formatDate(cells[6].iso)}`;

  const openCreate = (date?: string) => {
    setEditing(null);
    setDefaultDate(date ?? today);
    setFormOpen(true);
  };
  const openEdit = (entry: ContentEntry) => {
    setEditing(entry);
    setDefaultDate(undefined);
    setFormOpen(true);
  };

  const handleSaved = (entry: ContentEntry) => {
    const wasEditing = Boolean(editing);
    setFormOpen(false);
    setEditing(null);
    toast(wasEditing ? 'Content entry updated.' : 'Content entry added to the calendar.');
    // Jump the calendar to the saved entry's date so it is always visible.
    const [y, m, d] = entry.scheduledDate.split('-').map(Number);
    setCursor(new Date(y, m - 1, d, 12));
    void reload(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/content/${deleteTarget.id}`, { method: 'DELETE' });
      toast('Content entry deleted.');
      setDeleteTarget(null);
      setFormOpen(false);
      setEditing(null);
      void reload(true);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const visibleCount = filtered.filter((e) => cells.some((c) => c.iso === e.scheduledDate && c.inMonth)).length;

  return (
    <>
      <PageHeader
        title="Content Calendar"
        subtitle="Plan what goes out, where and when. This is a planning calendar, not an auto-publishing tool."
        actions={
          <>
            <Segmented
              ariaLabel="Calendar view"
              value={view}
              onChange={setView}
              options={[
                { value: 'month', label: 'Month', icon: CalendarDays },
                { value: 'week', label: 'Week', icon: Columns3 },
              ]}
            />
            <button type="button" className="btn btn-primary" onClick={() => openCreate(today)}>
              <Plus className="h-4 w-4" /> Schedule content
            </button>
          </>
        }
      />

      {/* Toolbar */}
      <div className="card mb-5 p-4 sm:p-5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-center gap-2">
            <button type="button" className="btn btn-secondary btn-icon" onClick={() => move(-1)} aria-label="Previous period">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" className="btn btn-secondary btn-sm h-9" onClick={goToday}>
              Today
            </button>
            <button type="button" className="btn btn-secondary btn-icon" onClick={() => move(1)} aria-label="Next period">
              <ChevronRight className="h-4 w-4" />
            </button>
            <h2 className="ml-1 truncate text-base font-bold text-ink dark:text-white sm:ml-2 sm:text-lg">{heading}</h2>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <select className="input sm:w-44" value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label="Filter by platform">
              <option value="All">All platforms</option>
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select className="input sm:w-40" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by publishing status">
              <option value="All">All statuses</option>
              {CONTENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-gray-100 pt-3 text-xs dark:border-gray-800">
          {CONTENT_STATUSES.map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STATUS_COLORS[s] }} />
              {s}
              <span className="muted">({filtered.filter((e) => e.status === s).length})</span>
            </span>
          ))}
          <span className="ml-auto muted">{visibleCount} entr{visibleCount === 1 ? 'y' : 'ies'} in view</span>
        </div>
      </div>

      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-royal/20 bg-royal-50 px-4 py-3 text-xs leading-relaxed text-blue-900 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <strong className="font-semibold">Planning only.</strong> MarketPilot does not connect to social networks and never posts for you. Content is
          shown as <em>Published</em> only after you mark it yourself.
        </p>
      </div>

      {loading && !data ? (
        <div className="card">
          <LoadingBlock label="Loading calendar…" />
        </div>
      ) : error && !data ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : entries.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={CalendarDays}
            title="Your calendar is empty"
            message="Schedule your first piece of content to start planning your marketing."
            action={
              <button type="button" className="btn btn-primary" onClick={() => openCreate(today)}>
                <Plus className="h-4 w-4" /> Schedule content
              </button>
            }
          />
        </div>
      ) : view === 'month' ? (
        <div className="card overflow-hidden">
          <div className="grid grid-cols-7 border-b border-gray-100 bg-gray-50/80 dark:border-gray-800 dark:bg-gray-800/40">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="px-1 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 sm:px-2">
                <span className="hidden sm:inline">{d}</span>
                <span className="sm:hidden">{d[0]}</span>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((cell) => {
              const dayEntries = byDate.get(cell.iso) ?? [];
              const isToday = cell.iso === today;
              const shown = dayEntries.slice(0, 3);
              const more = dayEntries.length - shown.length;
              return (
                <div
                  key={cell.iso}
                  onClick={() => openCreate(cell.iso)}
                  className={cx(
                    'group min-h-[84px] cursor-pointer border-b border-r border-gray-100 p-1 transition hover:bg-royal-50/50 dark:border-gray-800 dark:hover:bg-gray-800/50 sm:min-h-[116px] sm:p-1.5',
                    !cell.inMonth && 'bg-gray-50/70 dark:bg-gray-950/40'
                  )}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={cx(
                        'inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold sm:text-xs',
                        isToday ? 'bg-royal text-white' : cell.inMonth ? 'text-gray-700 dark:text-gray-200' : 'text-gray-400 dark:text-gray-600'
                      )}
                    >
                      {cell.date.getDate()}
                    </span>
                    <span
                      role="button"
                      tabIndex={-1}
                      aria-label={`Add content on ${formatDate(cell.iso, 'long')}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        openCreate(cell.iso);
                      }}
                      className="hidden h-5 w-5 items-center justify-center rounded-md text-gray-400 hover:bg-royal/10 hover:text-royal group-hover:flex sm:inline-flex"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <div className="space-y-1">
                    {shown.map((entry) => (
                      <EntryChip key={entry.id} entry={entry} onClick={() => openEdit(entry)} />
                    ))}
                    {more > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const day = new Date(cell.date);
                          setCursor(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12));
                          setView('week');
                        }}
                        className="w-full rounded-md px-1.5 py-0.5 text-left text-[10px] font-semibold text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800 sm:text-[11px]"
                      >
                        +{more} more
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <div className="grid min-w-[980px] grid-cols-7 divide-x divide-gray-100 dark:divide-gray-800">
            {cells.map((cell) => {
              const dayEntries = byDate.get(cell.iso) ?? [];
              const isToday = cell.iso === today;
              return (
                <div key={cell.iso} className={cx('flex min-h-[420px] min-w-0 flex-col', isToday && 'bg-royal-50/40 dark:bg-blue-500/5')}>
                  <div className="flex items-center justify-between border-b border-gray-100 px-2.5 py-2.5 dark:border-gray-800">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">{weekdayShort(cell.date)}</p>
                      <p className={cx('text-sm font-bold', isToday ? 'text-royal dark:text-blue-400' : 'text-ink dark:text-white')}>
                        {formatDate(cell.iso, 'short')}
                        {isToday && <span className="ml-1.5 text-[10px] font-semibold uppercase text-royal dark:text-blue-400">Today</span>}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCreate(cell.iso)}
                      className="flex h-6 w-6 items-center justify-center rounded-lg text-gray-400 hover:bg-royal/10 hover:text-royal"
                      aria-label={`Add content on ${formatDate(cell.iso, 'long')}`}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex-1 space-y-2 p-2">
                    {dayEntries.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => openCreate(cell.iso)}
                        className="w-full rounded-lg border border-dashed border-gray-200 py-3 text-[11px] text-gray-400 transition hover:border-royal/40 hover:text-royal dark:border-gray-700"
                      >
                        + Add
                      </button>
                    ) : (
                      dayEntries.map((entry) => {
                        const color = STATUS_COLORS[entry.status] ?? '#64748B';
                        return (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={() => openEdit(entry)}
                            className="block w-full rounded-xl border border-gray-200 bg-white p-2.5 text-left transition hover:border-royal/40 hover:shadow-card dark:border-gray-700 dark:bg-gray-900"
                            style={{ borderLeft: `3px solid ${color}` }}
                          >
                            <p className="line-clamp-2 text-xs font-semibold leading-snug text-ink dark:text-white">{entry.title}</p>
                            <p className="mt-1 truncate text-[11px] muted">{entry.platform}</p>
                            <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium" style={{ color }}>
                              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
                              {entry.status}
                            </p>
                            {entry.campaignName && <p className="mt-1 truncate text-[10px] muted">{entry.campaignName}</p>}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Upcoming list (helps on small screens and gives quick access) */}
      {entries.length > 0 && (
        <section className="card mt-5">
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-royal" />
              <h2 className="text-[15px] font-bold text-ink dark:text-white">Next up</h2>
            </div>
            <span className="text-xs muted">Scheduled content from today onward</span>
          </div>
          {(() => {
            const upcoming = filtered.filter((e) => e.scheduledDate >= today && e.status !== 'Published').slice(0, 5);
            if (upcoming.length === 0) {
              return <EmptyState icon={CalendarDays} title="No upcoming content" message="Schedule something new to see it here." compact />;
            }
            return (
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {upcoming.map((e) => (
                  <li key={e.id}>
                    <button type="button" onClick={() => openEdit(e)} className="flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${STATUS_COLORS[e.status] ?? '#64748B'}1A`, color: STATUS_COLORS[e.status] ?? '#64748B' }}>
                        <CalendarDays className="h-[18px] w-[18px]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink dark:text-white">{e.title}</span>
                        <span className="block truncate text-xs muted">
                          {e.platform} · {e.contentType}
                          {e.campaignName ? ` · ${e.campaignName}` : ''}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-xs font-semibold text-gray-700 dark:text-gray-200">{formatDate(e.scheduledDate, 'short')}</span>
                        <span className="mt-0.5 block text-[11px] font-medium" style={{ color: STATUS_COLORS[e.status] ?? '#64748B' }}>
                          {e.status}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            );
          })()}
        </section>
      )}

      <ContentFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        initial={editing}
        campaigns={campaigns}
        defaultDate={defaultDate}
        onSaved={handleSaved}
        onDelete={(entry) => setDeleteTarget(entry)}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete content entry?"
        message={deleteTarget ? `"${deleteTarget.title}" will be removed from the calendar. This cannot be undone.` : ''}
        confirmLabel="Delete entry"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}

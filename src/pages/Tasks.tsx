import { useMemo, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Columns3,
  List,
  ListChecks,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { STATUS_COLORS, TASK_PRIORITIES, TASK_STATUSES } from '../../shared/constants';
import type { Campaign, Task } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { useData } from '../hooks/useData';
import { cx, formatDate, relativeDue, todayISO } from '../lib/format';
import { TaskFormModal } from '../components/EntityForms';
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingBlock,
  PageHeader,
  Segmented,
  StatCard,
  StatusBadge,
} from '../components/ui';

function isOverdue(t: Task): boolean {
  return t.status !== 'Completed' && Boolean(t.dueDate) && (t.dueDate as string) < todayISO();
}

function DueLabel({ task }: { task: Task }) {
  if (!task.dueDate) return <span className="muted">No due date</span>;
  if (task.status === 'Completed') {
    return <span className="muted">{formatDate(task.dueDate, 'short')}</span>;
  }
  const rel = relativeDue(task.dueDate);
  return (
    <span className={cx('inline-flex items-center gap-1 text-xs font-semibold', rel.overdue ? 'text-red-600 dark:text-red-400' : rel.today ? 'text-amber-600 dark:text-amber-400' : 'text-gray-600 dark:text-gray-300')}>
      {rel.overdue && <AlertTriangle className="h-3.5 w-3.5" />}
      {rel.label}
    </span>
  );
}

function StatusSelect({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <select
      className="input h-8 w-[124px] rounded-lg px-2 text-xs font-medium"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
    >
      {TASK_STATUSES.map((s) => (
        <option key={s}>{s}</option>
      ))}
    </select>
  );
}

export default function Tasks() {
  const { toast } = useToast();
  const { data, setData, loading, error, reload } = useData<{ tasks: Task[] }>(() => api('/tasks'), []);
  const { data: campaignsData } = useData<{ campaigns: Campaign[] }>(() => api('/campaigns'), []);
  const tasks = data?.tasks ?? [];
  const campaigns = campaignsData?.campaigns ?? [];

  const [view, setView] = useState<'list' | 'board'>(() => {
    try {
      return localStorage.getItem('mp-task-view') === 'board' ? 'board' : 'list';
    } catch {
      return 'list';
    }
  });
  const [status, setStatus] = useState('All');
  const [priority, setPriority] = useState('All');
  const [campaign, setCampaign] = useState('All');
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [dragOver, setDragOver] = useState<string | null>(null);

  const changeView = (v: 'list' | 'board') => {
    setView(v);
    try {
      localStorage.setItem('mp-task-view', v);
    } catch {
      /* ignore */
    }
  };

  const stats = useMemo(
    () => ({
      open: tasks.filter((t) => t.status !== 'Completed').length,
      progress: tasks.filter((t) => t.status === 'In Progress').length,
      overdue: tasks.filter(isOverdue).length,
      done: tasks.filter((t) => t.status === 'Completed').length,
    }),
    [tasks]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter((t) => {
      if (status !== 'All' && t.status !== status) return false;
      if (priority !== 'All' && t.priority !== priority) return false;
      if (campaign !== 'All' && String(t.campaignId ?? '') !== campaign) return false;
      if (q && !t.title.toLowerCase().includes(q) && !t.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, status, priority, campaign, query]);

  const hasFilters = status !== 'All' || priority !== 'All' || campaign !== 'All' || query.trim() !== '';
  const clearFilters = () => {
    setStatus('All');
    setPriority('All');
    setCampaign('All');
    setQuery('');
  };

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (t: Task) => {
    setEditing(t);
    setFormOpen(true);
  };

  const handleSaved = () => {
    const wasEditing = Boolean(editing);
    setFormOpen(false);
    setEditing(null);
    toast(wasEditing ? 'Task updated.' : 'Task created.');
    void reload(true);
  };

  const changeStatus = async (task: Task, next: string) => {
    if (next === task.status) return;
    try {
      const res = await api<{ task: Task }>(`/tasks/${task.id}/status`, { method: 'PATCH', body: { status: next } });
      setData((prev) => (prev ? { tasks: prev.tasks.map((t) => (t.id === res.task.id ? res.task : t)) } : prev));
      if (next === 'Completed') toast(`"${task.title}" marked as completed.`);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const toggleComplete = (task: Task) => {
    void changeStatus(task, task.status === 'Completed' ? 'To Do' : 'Completed');
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/tasks/${deleteTarget.id}`, { method: 'DELETE' });
      toast('Task deleted.');
      setDeleteTarget(null);
      void reload(true);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setDeleting(false);
    }
  };

  /* Drag and drop (desktop). Every card also has a status select for keyboard and touch users. */
  const onDragStart = (e: DragEvent, task: Task) => {
    e.dataTransfer.setData('text/plain', String(task.id));
    e.dataTransfer.effectAllowed = 'move';
  };
  const onDrop = (e: DragEvent, nextStatus: string) => {
    e.preventDefault();
    setDragOver(null);
    const id = Number(e.dataTransfer.getData('text/plain'));
    const task = tasks.find((t) => t.id === id);
    if (task && task.status !== nextStatus) void changeStatus(task, nextStatus);
  };

  return (
    <>
      <PageHeader
        title="Tasks"
        subtitle="Keep marketing work moving. Track what is next, what is in progress and what is done."
        actions={
          <>
            <Segmented
              ariaLabel="Task view"
              value={view}
              onChange={changeView}
              options={[
                { value: 'list', label: 'List', icon: List },
                { value: 'board', label: 'Board', icon: Columns3 },
              ]}
            />
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              <Plus className="h-4 w-4" /> New task
            </button>
          </>
        }
      />

      {loading && !data ? (
        <div className="card">
          <LoadingBlock label="Loading tasks…" />
        </div>
      ) : error && !data ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard index={0} label="Open tasks" value={String(stats.open)} hint="Not yet completed" icon={ListChecks} tone="royal" />
            <StatCard index={1} label="In progress" value={String(stats.progress)} hint="Actively being worked on" icon={Clock} tone="violet" />
            <StatCard
              index={2}
              label="Overdue"
              value={String(stats.overdue)}
              hint={stats.overdue > 0 ? <span className="font-medium text-red-600 dark:text-red-400">Needs attention</span> : 'Nothing past due'}
              icon={AlertTriangle}
              tone={stats.overdue > 0 ? 'amber' : 'slate'}
            />
            <StatCard index={3} label="Completed" value={String(stats.done)} hint="Finished tasks" icon={CheckCircle2} tone="emerald" />
          </div>

          {/* Filters */}
          <div className="card p-4 sm:p-5">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input type="search" className="input pl-9" placeholder="Search tasks…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search tasks" />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select className="input sm:w-36" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
                  <option value="All">All statuses</option>
                  {TASK_STATUSES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <select className="input sm:w-36" value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Filter by priority">
                  <option value="All">All priorities</option>
                  {TASK_PRIORITIES.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
                <select className="input sm:w-48" value={campaign} onChange={(e) => setCampaign(e.target.value)} aria-label="Filter by campaign">
                  <option value="All">All campaigns</option>
                  <option value="">No campaign</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              {hasFilters && (
                <button type="button" onClick={clearFilters} className="text-xs font-semibold text-royal hover:underline dark:text-blue-400">
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {tasks.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={ListChecks}
                title="No tasks yet"
                message="Create your first marketing task to plan the work ahead."
                action={
                  <button type="button" className="btn btn-primary" onClick={openCreate}>
                    <Plus className="h-4 w-4" /> Create task
                  </button>
                }
              />
            </div>
          ) : filtered.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={Search}
                title="No tasks match your filters"
                message="Try a different search, status, priority or campaign."
                action={
                  <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
                    Clear filters
                  </button>
                }
              />
            </div>
          ) : view === 'list' ? (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px]">
                  <thead className="bg-gray-50/80 dark:bg-gray-800/40">
                    <tr>
                      <th className="th w-10">
                        <span className="sr-only">Done</span>
                      </th>
                      <th className="th">Task</th>
                      <th className="th">Campaign</th>
                      <th className="th">Priority</th>
                      <th className="th">Due</th>
                      <th className="th">Status</th>
                      <th className="th text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {filtered.map((t) => {
                      const done = t.status === 'Completed';
                      const overdue = isOverdue(t);
                      return (
                        <tr key={t.id} className={cx('transition hover:bg-gray-50/70 dark:hover:bg-gray-800/40', overdue && 'bg-red-50/40 dark:bg-red-500/5')}>
                          <td className="td">
                            <button
                              type="button"
                              onClick={() => toggleComplete(t)}
                              className={cx(
                                'flex h-5 w-5 items-center justify-center rounded-md border transition',
                                done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-gray-300 bg-white hover:border-royal dark:border-gray-600 dark:bg-gray-900'
                              )}
                              aria-label={done ? `Mark "${t.title}" as not completed` : `Mark "${t.title}" as completed`}
                              aria-pressed={done}
                            >
                              {done && <Check className="h-3.5 w-3.5" />}
                            </button>
                          </td>
                          <td className="td max-w-[300px] whitespace-normal">
                            <p className={cx('font-semibold', done ? 'text-gray-400 line-through dark:text-gray-500' : 'text-ink dark:text-white')}>{t.title}</p>
                            {t.description && <p className="mt-0.5 line-clamp-1 text-xs muted">{t.description}</p>}
                          </td>
                          <td className="td max-w-[190px]">
                            {t.campaignName ? <span className="block truncate text-gray-600 dark:text-gray-300">{t.campaignName}</span> : <span className="muted">—</span>}
                          </td>
                          <td className="td">
                            <StatusBadge status={t.priority} />
                          </td>
                          <td className="td">
                            <DueLabel task={t} />
                          </td>
                          <td className="td">
                            <StatusSelect value={t.status} onChange={(v) => void changeStatus(t, v)} label={`Status for ${t.title}`} />
                          </td>
                          <td className="td">
                            <div className="flex items-center justify-end gap-1">
                              <button type="button" className="btn btn-ghost btn-icon" onClick={() => openEdit(t)} aria-label={`Edit ${t.title}`} title="Edit task">
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-icon text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-500/10"
                                onClick={() => setDeleteTarget(t)}
                                aria-label={`Delete ${t.title}`}
                                title="Delete task"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-gray-100 px-4 py-2.5 text-xs muted dark:border-gray-800">
                Showing {filtered.length} of {tasks.length} task{tasks.length === 1 ? '' : 's'}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto pb-2">
              <div className="grid min-w-[900px] grid-cols-3 gap-4">
                {TASK_STATUSES.map((col) => {
                  const colTasks = filtered.filter((t) => t.status === col);
                  const color = STATUS_COLORS[col] ?? '#64748B';
                  return (
                    <section
                      key={col}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(col);
                      }}
                      onDragLeave={() => setDragOver((d) => (d === col ? null : d))}
                      onDrop={(e) => onDrop(e, col)}
                      className={cx(
                        'flex min-h-[320px] min-w-0 flex-col rounded-2xl border bg-gray-50/70 p-3 transition dark:bg-gray-900/50',
                        dragOver === col ? 'border-royal bg-royal-50/60 ring-2 ring-royal/20 dark:border-blue-500 dark:bg-blue-500/10' : 'border-gray-200 dark:border-gray-800'
                      )}
                    >
                      <div className="mb-3 flex items-center justify-between px-1">
                        <h2 className="flex items-center gap-2 text-sm font-bold text-ink dark:text-white">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                          {col}
                        </h2>
                        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-gray-500 shadow-sm dark:bg-gray-800 dark:text-gray-300">{colTasks.length}</span>
                      </div>
                      <div className="flex-1 space-y-2.5">
                        {colTasks.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-gray-200 px-3 py-6 text-center text-xs muted dark:border-gray-700">
                            Drop a task here or change its status.
                          </p>
                        ) : (
                          colTasks.map((t) => {
                            const overdue = isOverdue(t);
                            return (
                              <article
                                key={t.id}
                                draggable
                                onDragStart={(e) => onDragStart(e, t)}
                                className={cx(
                                  'cursor-grab rounded-xl border bg-white p-3.5 shadow-card transition active:cursor-grabbing dark:bg-gray-900',
                                  overdue ? 'border-red-200 dark:border-red-500/30' : 'border-gray-200 dark:border-gray-700'
                                )}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p className={cx('text-sm font-semibold leading-snug', t.status === 'Completed' ? 'text-gray-400 line-through dark:text-gray-500' : 'text-ink dark:text-white')}>
                                    {t.title}
                                  </p>
                                  <StatusBadge status={t.priority} className="shrink-0" />
                                </div>
                                {t.description && <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed muted">{t.description}</p>}
                                {t.campaignName && (
                                  <p className="mt-2 inline-flex max-w-full truncate rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                                    {t.campaignName}
                                  </p>
                                )}
                                <div className="mt-3 flex items-center justify-between gap-2">
                                  <DueLabel task={t} />
                                  <div className="flex items-center gap-0.5">
                                    <button type="button" className="btn btn-ghost btn-icon h-7 w-7" onClick={() => openEdit(t)} aria-label={`Edit ${t.title}`} title="Edit task">
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-ghost btn-icon h-7 w-7 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                                      onClick={() => setDeleteTarget(t)}
                                      aria-label={`Delete ${t.title}`}
                                      title="Delete task"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                                <div className="mt-2.5 border-t border-gray-100 pt-2.5 dark:border-gray-800">
                                  <StatusSelect value={t.status} onChange={(v) => void changeStatus(t, v)} label={`Move "${t.title}" to another status`} />
                                </div>
                              </article>
                            );
                          })
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          )}
          {view === 'board' && (
            <p className="text-xs muted">Tip: drag cards between columns on desktop, or use the status menu on each card. Overdue tasks have a red border and a red due label.</p>
          )}
        </div>
      )}

      <TaskFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        initial={editing}
        campaigns={campaigns}
        onSaved={handleSaved}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete task?"
        message={deleteTarget ? `"${deleteTarget.title}" will be permanently removed.` : ''}
        confirmLabel="Delete task"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}

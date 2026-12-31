import { useState, type FormEvent, type ReactNode } from 'react';
import { Loader2, Save, Trash2, X } from 'lucide-react';
import {
  CAMPAIGN_STATUSES,
  CHANNELS,
  CONTENT_STATUSES,
  CONTENT_TYPES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  PLATFORMS,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from '../../shared/constants';
import type { Campaign, ContentEntry, Lead, Task } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { addDays, todayISO } from '../lib/format';
import { Field, Modal } from './ui';

/* -------------------------- shared pieces ------------------------- */

function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
      {message}
    </div>
  );
}

function Select({ value, onChange, children, id }: { value: string; onChange: (v: string) => void; children: ReactNode; id?: string }) {
  return (
    <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      {children}
    </select>
  );
}

function Actions({ formId, onCancel, busy, label }: { formId: string; onCancel: () => void; busy: boolean; label: string }) {
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>
        <X className="h-4 w-4" /> Cancel
      </button>
      <button type="submit" form={formId} className="btn btn-primary" disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        {label}
      </button>
    </>
  );
}

function CampaignSelect({ campaigns, value, onChange }: { campaigns: Campaign[]; value: string; onChange: (v: string) => void }) {
  return (
    <Select value={value} onChange={onChange}>
      <option value="">No campaign</option>
      {campaigns.map((c) => (
        <option key={c.id} value={String(c.id)}>
          {c.name}
        </option>
      ))}
    </Select>
  );
}

/* ------------------------- Campaign form -------------------------- */

export function CampaignFormModal({
  open,
  onClose,
  initial,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  initial: Campaign | null;
  onSaved: (campaign: Campaign) => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? 'Edit campaign' : 'Create campaign'}
      subtitle={initial ? 'Update campaign details. Monthly performance records stay in sync with totals.' : 'Set the plan, budget and current results for a new campaign.'}
      size="lg"
    >
      <CampaignForm initial={initial} onCancel={onClose} onSaved={onSaved} />
    </Modal>
  );
}

function CampaignForm({ initial, onCancel, onSaved }: { initial: Campaign | null; onCancel: () => void; onSaved: (c: Campaign) => void }) {
  const [f, setF] = useState({
    name: initial?.name ?? '',
    channel: initial?.channel ?? 'Email Marketing',
    status: initial?.status ?? 'Draft',
    startDate: initial?.startDate ?? todayISO(),
    endDate: initial?.endDate ?? addDays(todayISO(), 30),
    budget: initial ? String(initial.budget) : '',
    amountSpent: initial ? String(initial.amountSpent) : '',
    leads: initial ? String(initial.leads) : '',
    conversions: initial ? String(initial.conversions) : '',
    revenue: initial ? String(initial.revenue) : '',
    goals: initial?.goals ?? '',
    description: initial?.description ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!f.name.trim()) errs.name = 'Campaign name is required.';
    if (!f.startDate) errs.startDate = 'Start date is required.';
    if (!f.endDate) errs.endDate = 'End date is required.';
    if (f.startDate && f.endDate && f.endDate < f.startDate) errs.endDate = 'End date must be on or after the start date.';
    const budget = Number(f.budget || 0);
    const spent = Number(f.amountSpent || 0);
    const leads = Number(f.leads || 0);
    const conversions = Number(f.conversions || 0);
    const revenue = Number(f.revenue || 0);
    if (budget < 0) errs.budget = 'Budget cannot be negative.';
    if (spent < 0) errs.amountSpent = 'Amount spent cannot be negative.';
    if (leads < 0 || !Number.isInteger(leads)) errs.leads = 'Enter a whole number of 0 or more.';
    if (conversions < 0 || !Number.isInteger(conversions)) errs.conversions = 'Enter a whole number of 0 or more.';
    if (conversions > leads) errs.conversions = 'Conversions cannot be more than leads generated.';
    if (revenue < 0) errs.revenue = 'Revenue cannot be negative.';
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setBusy(true);
    setServerError('');
    const payload = {
      name: f.name.trim(),
      channel: f.channel,
      status: f.status,
      startDate: f.startDate,
      endDate: f.endDate,
      budget,
      amountSpent: spent,
      leads,
      conversions,
      revenue,
      goals: f.goals.trim(),
      description: f.description.trim(),
    };
    try {
      const res = initial
        ? await api<{ campaign: Campaign }>(`/campaigns/${initial.id}`, { method: 'PUT', body: payload })
        : await api<{ campaign: Campaign }>('/campaigns', { method: 'POST', body: payload });
      onSaved(res.campaign);
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form id="campaign-form" onSubmit={submit} className="space-y-5" noValidate>
      {serverError && <FormError message={serverError} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Campaign name" htmlFor="camp-name" required error={errors.name} className="sm:col-span-2">
          <input id="camp-name" className="input" value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Spring Launch Campaign" maxLength={120} />
        </Field>
        <Field label="Marketing channel" htmlFor="camp-channel" required>
          <Select id="camp-channel" value={f.channel} onChange={(v) => set('channel', v)}>
            {CHANNELS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Campaign status" htmlFor="camp-status" required>
          <Select id="camp-status" value={f.status} onChange={(v) => set('status', v)}>
            {CAMPAIGN_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </Field>
        <Field label="Start date" htmlFor="camp-start" required error={errors.startDate}>
          <input id="camp-start" type="date" className="input" value={f.startDate} onChange={(e) => set('startDate', e.target.value)} />
        </Field>
        <Field label="End date" htmlFor="camp-end" required error={errors.endDate}>
          <input id="camp-end" type="date" className="input" value={f.endDate} onChange={(e) => set('endDate', e.target.value)} />
        </Field>
      </div>

      <div className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
        <p className="mb-3 text-sm font-semibold text-ink dark:text-white">Budget and results</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Budget (USD)" htmlFor="camp-budget" error={errors.budget}>
            <input id="camp-budget" type="number" min="0" step="0.01" className="input" value={f.budget} onChange={(e) => set('budget', e.target.value)} placeholder="0" />
          </Field>
          <Field label="Amount spent (USD)" htmlFor="camp-spent" error={errors.amountSpent} hint="Manually entered actual spend.">
            <input id="camp-spent" type="number" min="0" step="0.01" className="input" value={f.amountSpent} onChange={(e) => set('amountSpent', e.target.value)} placeholder="0" />
          </Field>
          <Field label="Leads generated" htmlFor="camp-leads" error={errors.leads}>
            <input id="camp-leads" type="number" min="0" step="1" className="input" value={f.leads} onChange={(e) => set('leads', e.target.value)} placeholder="0" />
          </Field>
          <Field label="Conversions" htmlFor="camp-conversions" error={errors.conversions}>
            <input id="camp-conversions" type="number" min="0" step="1" className="input" value={f.conversions} onChange={(e) => set('conversions', e.target.value)} placeholder="0" />
          </Field>
          <Field label="Revenue attributed (USD)" htmlFor="camp-revenue" error={errors.revenue}>
            <input id="camp-revenue" type="number" min="0" step="0.01" className="input" value={f.revenue} onChange={(e) => set('revenue', e.target.value)} placeholder="0" />
          </Field>
        </div>
        <p className="mt-3 text-xs muted">Spend, revenue and results are manually entered or imported values. Analytics use these stored values.</p>
      </div>

      <div className="grid gap-4">
        <Field label="Campaign goals" htmlFor="camp-goals">
          <textarea id="camp-goals" className="input" rows={2} value={f.goals} onChange={(e) => set('goals', e.target.value)} placeholder="What should this campaign achieve?" maxLength={2000} />
        </Field>
        <Field label="Description" htmlFor="camp-desc">
          <textarea id="camp-desc" className="input" rows={2} value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="Short summary of the campaign idea and audience." maxLength={2000} />
        </Field>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
        <Actions formId="campaign-form" onCancel={onCancel} busy={busy} label={initial ? 'Save changes' : 'Create campaign'} />
      </div>
    </form>
  );
}

/* -------------------------- Content form -------------------------- */

export function ContentFormModal({
  open,
  onClose,
  initial,
  campaigns,
  defaultDate,
  onSaved,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  initial: ContentEntry | null;
  campaigns: Campaign[];
  defaultDate?: string;
  onSaved: (entry: ContentEntry) => void;
  onDelete?: (entry: ContentEntry) => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? 'Edit content entry' : 'Schedule content'}
      subtitle="Plan content in the calendar. This is a planning tool: nothing is posted automatically."
      size="lg"
    >
      <ContentForm initial={initial} campaigns={campaigns} defaultDate={defaultDate} onCancel={onClose} onSaved={onSaved} onDelete={onDelete} />
    </Modal>
  );
}

function ContentForm({
  initial,
  campaigns,
  defaultDate,
  onCancel,
  onSaved,
  onDelete,
}: {
  initial: ContentEntry | null;
  campaigns: Campaign[];
  defaultDate?: string;
  onCancel: () => void;
  onSaved: (e: ContentEntry) => void;
  onDelete?: (entry: ContentEntry) => void;
}) {
  const [f, setF] = useState({
    title: initial?.title ?? '',
    platform: initial?.platform ?? 'Instagram',
    contentType: initial?.contentType ?? 'Social Post',
    scheduledDate: initial?.scheduledDate ?? defaultDate ?? todayISO(),
    status: initial?.status ?? 'Idea',
    campaignId: initial?.campaignId ? String(initial.campaignId) : '',
    caption: initial?.caption ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!f.title.trim()) errs.title = 'Content title is required.';
    if (!f.scheduledDate) errs.scheduledDate = 'Scheduled date is required.';
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setBusy(true);
    setServerError('');
    const payload = {
      title: f.title.trim(),
      platform: f.platform,
      contentType: f.contentType,
      scheduledDate: f.scheduledDate,
      status: f.status,
      campaignId: f.campaignId ? Number(f.campaignId) : null,
      caption: f.caption.trim(),
    };
    try {
      const res = initial
        ? await api<{ entry: ContentEntry }>(`/content/${initial.id}`, { method: 'PUT', body: payload })
        : await api<{ entry: ContentEntry }>('/content', { method: 'POST', body: payload });
      onSaved(res.entry);
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form id="content-form" onSubmit={submit} className="space-y-5" noValidate>
      {serverError && <FormError message={serverError} />}
      <Field label="Content title" htmlFor="content-title" required error={errors.title}>
        <input id="content-title" className="input" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Product launch teaser reel" maxLength={160} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Platform" htmlFor="content-platform" required>
          <Select id="content-platform" value={f.platform} onChange={(v) => set('platform', v)}>
            {PLATFORMS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </Field>
        <Field label="Content type" htmlFor="content-type" required>
          <Select id="content-type" value={f.contentType} onChange={(v) => set('contentType', v)}>
            {CONTENT_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </Field>
        <Field label="Scheduled date" htmlFor="content-date" required error={errors.scheduledDate}>
          <input id="content-date" type="date" className="input" value={f.scheduledDate} onChange={(e) => set('scheduledDate', e.target.value)} />
        </Field>
        <Field label="Publishing status" htmlFor="content-status" required hint="Mark as Published only after you publish it yourself.">
          <Select id="content-status" value={f.status} onChange={(v) => set('status', v)}>
            {CONTENT_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Campaign association" htmlFor="content-campaign">
        <CampaignSelect campaigns={campaigns} value={f.campaignId} onChange={(v) => set('campaignId', v)} />
      </Field>
      <Field label="Caption or description" htmlFor="content-caption">
        <textarea id="content-caption" className="input" rows={4} value={f.caption} onChange={(e) => set('caption', e.target.value)} placeholder="Caption, talking points or production notes." maxLength={3000} />
      </Field>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
        {initial && onDelete && (
          <button
            type="button"
            className="btn btn-ghost mr-auto text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
            onClick={() => onDelete(initial)}
            disabled={busy}
          >
            <Trash2 className="h-4 w-4" /> Delete entry
          </button>
        )}
        <Actions formId="content-form" onCancel={onCancel} busy={busy} label={initial ? 'Save changes' : 'Add to calendar'} />
      </div>
    </form>
  );
}

/* --------------------------- Lead form ---------------------------- */

export function LeadFormModal({
  open,
  onClose,
  initial,
  campaigns,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  initial: Lead | null;
  campaigns: Campaign[];
  onSaved: (lead: Lead) => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? 'Edit lead' : 'Add lead'}
      subtitle="Use real contacts only in your own workspace. The demo workspace uses fictional contacts."
      size="lg"
    >
      <LeadForm initial={initial} campaigns={campaigns} onCancel={onClose} onSaved={onSaved} />
    </Modal>
  );
}

function LeadForm({
  initial,
  campaigns,
  onCancel,
  onSaved,
}: {
  initial: Lead | null;
  campaigns: Campaign[];
  onCancel: () => void;
  onSaved: (lead: Lead) => void;
}) {
  const [f, setF] = useState({
    fullName: initial?.fullName ?? '',
    company: initial?.company ?? '',
    email: initial?.email ?? '',
    phone: initial?.phone ?? '',
    source: initial?.source ?? 'Website',
    status: initial?.status ?? 'New',
    estimatedValue: initial ? String(initial.estimatedValue) : '',
    dateAdded: initial?.dateAdded ?? todayISO(),
    campaignId: initial?.campaignId ? String(initial.campaignId) : '',
    notes: initial?.notes ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!f.fullName.trim()) errs.fullName = 'Full name is required.';
    if (!f.email.trim()) errs.email = 'Email address is required.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) errs.email = 'Enter a valid email address.';
    if (Number(f.estimatedValue || 0) < 0) errs.estimatedValue = 'Estimated value cannot be negative.';
    if (!f.dateAdded) errs.dateAdded = 'Date added is required.';
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setBusy(true);
    setServerError('');
    const payload = {
      fullName: f.fullName.trim(),
      company: f.company.trim(),
      email: f.email.trim(),
      phone: f.phone.trim(),
      source: f.source,
      status: f.status,
      estimatedValue: Number(f.estimatedValue || 0),
      dateAdded: f.dateAdded,
      campaignId: f.campaignId ? Number(f.campaignId) : null,
      notes: f.notes.trim(),
    };
    try {
      const res = initial
        ? await api<{ lead: Lead }>(`/leads/${initial.id}`, { method: 'PUT', body: payload })
        : await api<{ lead: Lead }>('/leads', { method: 'POST', body: payload });
      onSaved(res.lead);
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form id="lead-form" onSubmit={submit} className="space-y-5" noValidate>
      {serverError && <FormError message={serverError} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="lead-name" required error={errors.fullName}>
          <input id="lead-name" className="input" value={f.fullName} onChange={(e) => set('fullName', e.target.value)} placeholder="e.g. Jordan Blake" maxLength={120} autoComplete="off" />
        </Field>
        <Field label="Company" htmlFor="lead-company">
          <input id="lead-company" className="input" value={f.company} onChange={(e) => set('company', e.target.value)} placeholder="Company or organization" maxLength={120} autoComplete="off" />
        </Field>
        <Field label="Email address" htmlFor="lead-email" required error={errors.email}>
          <input id="lead-email" type="email" className="input" value={f.email} onChange={(e) => set('email', e.target.value)} placeholder="name@company.com" maxLength={254} autoComplete="off" />
        </Field>
        <Field label="Phone number" htmlFor="lead-phone">
          <input id="lead-phone" className="input" value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="(555) 010-0000" maxLength={40} autoComplete="off" />
        </Field>
        <Field label="Lead source" htmlFor="lead-source" required>
          <Select id="lead-source" value={f.source} onChange={(v) => set('source', v)}>
            {LEAD_SOURCES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </Field>
        <Field label="Lead status" htmlFor="lead-status" required>
          <Select id="lead-status" value={f.status} onChange={(v) => set('status', v)}>
            {LEAD_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </Field>
        <Field label="Estimated value (USD)" htmlFor="lead-value" error={errors.estimatedValue} hint="Your own estimate, not a closed sale.">
          <input id="lead-value" type="number" min="0" step="0.01" className="input" value={f.estimatedValue} onChange={(e) => set('estimatedValue', e.target.value)} placeholder="0" />
        </Field>
        <Field label="Date added" htmlFor="lead-date" required error={errors.dateAdded}>
          <input id="lead-date" type="date" className="input" value={f.dateAdded} onChange={(e) => set('dateAdded', e.target.value)} />
        </Field>
      </div>
      <Field label="Associated campaign" htmlFor="lead-campaign">
        <CampaignSelect campaigns={campaigns} value={f.campaignId} onChange={(v) => set('campaignId', v)} />
      </Field>
      <Field label="Notes" htmlFor="lead-notes">
        <textarea id="lead-notes" className="input" rows={3} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Context, next steps, preferences…" maxLength={3000} />
      </Field>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
        <Actions formId="lead-form" onCancel={onCancel} busy={busy} label={initial ? 'Save changes' : 'Add lead'} />
      </div>
    </form>
  );
}

/* --------------------------- Task form ---------------------------- */

export function TaskFormModal({
  open,
  onClose,
  initial,
  campaigns,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  initial: Task | null;
  campaigns: Campaign[];
  onSaved: (task: Task) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title={initial ? 'Edit task' : 'Create task'} subtitle="Assign a due date, priority and campaign." size="md">
      <TaskForm initial={initial} campaigns={campaigns} onCancel={onClose} onSaved={onSaved} />
    </Modal>
  );
}

function TaskForm({
  initial,
  campaigns,
  onCancel,
  onSaved,
}: {
  initial: Task | null;
  campaigns: Campaign[];
  onCancel: () => void;
  onSaved: (task: Task) => void;
}) {
  const [f, setF] = useState({
    title: initial?.title ?? '',
    description: initial?.description ?? '',
    dueDate: initial ? (initial.dueDate ?? '') : addDays(todayISO(), 3),
    priority: initial?.priority ?? 'Medium',
    status: initial?.status ?? 'To Do',
    campaignId: initial?.campaignId ? String(initial.campaignId) : '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!f.title.trim()) errs.title = 'Task title is required.';
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setBusy(true);
    setServerError('');
    const payload = {
      title: f.title.trim(),
      description: f.description.trim(),
      dueDate: f.dueDate || null,
      priority: f.priority,
      status: f.status,
      campaignId: f.campaignId ? Number(f.campaignId) : null,
    };
    try {
      const res = initial
        ? await api<{ task: Task }>(`/tasks/${initial.id}`, { method: 'PUT', body: payload })
        : await api<{ task: Task }>('/tasks', { method: 'POST', body: payload });
      onSaved(res.task);
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form id="task-form" onSubmit={submit} className="space-y-5" noValidate>
      {serverError && <FormError message={serverError} />}
      <Field label="Task title" htmlFor="task-title" required error={errors.title}>
        <input id="task-title" className="input" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Review ad copy with client" maxLength={160} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Due date" htmlFor="task-due" hint="Leave empty for a task without a deadline.">
          <input id="task-due" type="date" className="input" value={f.dueDate} onChange={(e) => set('dueDate', e.target.value)} />
        </Field>
        <Field label="Priority" htmlFor="task-priority" required>
          <Select id="task-priority" value={f.priority} onChange={(v) => set('priority', v)}>
            {TASK_PRIORITIES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </Field>
        <Field label="Task status" htmlFor="task-status" required>
          <Select id="task-status" value={f.status} onChange={(v) => set('status', v)}>
            {TASK_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </Field>
        <Field label="Campaign association" htmlFor="task-campaign">
          <CampaignSelect campaigns={campaigns} value={f.campaignId} onChange={(v) => set('campaignId', v)} />
        </Field>
      </div>
      <Field label="Description" htmlFor="task-desc">
        <textarea id="task-desc" className="input" rows={3} value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="Details or checklist for this task." maxLength={3000} />
      </Field>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
        <Actions formId="task-form" onCancel={onCancel} busy={busy} label={initial ? 'Save changes' : 'Create task'} />
      </div>
    </form>
  );
}

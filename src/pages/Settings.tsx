import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  FlaskConical,
  Loader2,
  LockKeyhole,
  Monitor,
  Moon,
  RotateCcw,
  Save,
  Sun,
  UserRound,
} from 'lucide-react';
import type { User } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { cx, formatDate } from '../lib/format';
import { ConfirmDialog, Field, PageHeader } from '../components/ui';

function Notice({ kind, message }: { kind: 'error' | 'success'; message: string }) {
  if (!message) return null;
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={cx(
        'rounded-xl border px-3.5 py-2.5 text-sm font-medium',
        kind === 'error'
          ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300'
          : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300'
      )}
    >
      {message}
    </div>
  );
}

function ProfileCard() {
  const { user, setUser } = useAuth();
  const { toast } = useToast();
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const dirty = name.trim() !== (user?.name ?? '') || email.trim().toLowerCase() !== (user?.email ?? '');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) return setError('Full name is required.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Enter a valid email address.');
    setBusy(true);
    try {
      const res = await api<{ user: User }>('/auth/profile', { method: 'PATCH', body: { name: name.trim(), email: email.trim() } });
      setUser(res.user);
      setName(res.user.name);
      setEmail(res.user.email);
      toast('Profile updated.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card min-w-0 p-5 sm:p-6">
      <div className="mb-4 flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-royal/10 text-royal dark:bg-blue-500/15 dark:text-blue-400">
          <UserRound className="h-[18px] w-[18px]" />
        </span>
        <div>
          <h2 className="text-[15px] font-bold text-ink dark:text-white">Profile</h2>
          <p className="text-xs muted">Your name and sign-in email.</p>
        </div>
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Notice kind="error" message={error} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="settings-name" required>
            <input id="settings-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />
          </Field>
          <Field label="Email address" htmlFor="settings-email" required>
            <input id="settings-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" />
          </Field>
        </div>
        <div className="flex justify-end">
          <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save profile
          </button>
        </div>
      </form>
    </section>
  );
}

function PasswordCard() {
  const { user, setUser } = useAuth();
  const { toast } = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!current) return setError('Enter your current password.');
    if (next.length < 8) return setError('New password must be at least 8 characters.');
    if (next !== confirm) return setError('New passwords do not match.');
    if (!user) return;
    setBusy(true);
    try {
      const res = await api<{ user: User }>('/auth/profile', {
        method: 'PATCH',
        body: { name: user.name, email: user.email, currentPassword: current, newPassword: next },
      });
      setUser(res.user);
      setCurrent('');
      setNext('');
      setConfirm('');
      toast('Password updated.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card min-w-0 p-5 sm:p-6">
      <div className="mb-4 flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal/10 text-teal-600 dark:bg-teal-500/15 dark:text-teal-400">
          <LockKeyhole className="h-[18px] w-[18px]" />
        </span>
        <div>
          <h2 className="text-[15px] font-bold text-ink dark:text-white">Password</h2>
          <p className="text-xs muted">Passwords are stored only as secure one-way hashes.</p>
        </div>
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Notice kind="error" message={error} />}
        <Field label="Current password" htmlFor="settings-current">
          <input id="settings-current" type="password" className="input" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="New password" htmlFor="settings-new" hint="At least 8 characters.">
            <input id="settings-new" type="password" className="input" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
          </Field>
          <Field label="Confirm new password" htmlFor="settings-confirm">
            <input id="settings-confirm" type="password" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          </Field>
        </div>
        <div className="flex justify-end">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}
            Update password
          </button>
        </div>
      </form>
    </section>
  );
}

export default function Settings() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const handleReset = async () => {
    setResetting(true);
    try {
      await api('/demo/reset', { method: 'POST' });
      setResetOpen(false);
      toast('Demo data has been reset.');
      navigate('/');
      window.setTimeout(() => window.location.reload(), 50);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setResetting(false);
    }
  };

  const themes = [
    { value: 'light' as const, label: 'Light', icon: Sun },
    { value: 'dark' as const, label: 'Dark', icon: Moon },
  ];

  return (
    <>
      <PageHeader title="Settings" subtitle="Manage your profile, password, theme and workspace." />

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <ProfileCard />
          <PasswordCard />
        </div>

        <div className="space-y-5">
          {/* Appearance */}
          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400">
                <Monitor className="h-[18px] w-[18px]" />
              </span>
              <div>
                <h2 className="text-[15px] font-bold text-ink dark:text-white">Appearance</h2>
                <p className="text-xs muted">Choose how MarketPilot looks.</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {themes.map((t) => {
                const Icon = t.icon;
                const active = theme === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setTheme(t.value)}
                    aria-pressed={active}
                    className={cx(
                      'flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold transition',
                      active
                        ? 'border-royal bg-royal-50 text-royal dark:border-blue-500 dark:bg-blue-500/10 dark:text-blue-400'
                        : 'border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800'
                    )}
                  >
                    <Icon className="h-4 w-4" /> {t.label}
                    {active && <Check className="h-4 w-4" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Account */}
          <section className="card p-5 sm:p-6">
            <h2 className="text-[15px] font-bold text-ink dark:text-white">Account</h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="muted">Workspace</dt>
                <dd>
                  {user?.isDemo ? (
                    <span className="badge bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">Demo workspace</span>
                  ) : (
                    <span className="badge bg-royal/10 text-royal dark:bg-blue-500/15 dark:text-blue-400">Personal workspace</span>
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="muted">Email</dt>
                <dd className="truncate font-medium text-ink dark:text-gray-200">{user?.email}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="muted">Member since</dt>
                <dd className="font-medium text-ink dark:text-gray-200">{user ? formatDate(user.createdAt.slice(0, 10), 'long') : '—'}</dd>
              </div>
            </dl>
            <p className="mt-4 border-t border-gray-100 pt-3 text-xs leading-relaxed muted dark:border-gray-800">
              Every account has its own private data. Campaigns, content, leads, tasks and budgets are never shared between users.
            </p>
          </section>

          {/* Demo reset */}
          {user?.isDemo && (
            <section className="card border-amber-200 p-5 dark:border-amber-500/25 sm:p-6">
              <div className="mb-2 flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
                  <FlaskConical className="h-[18px] w-[18px]" />
                </span>
                <div>
                  <h2 className="text-[15px] font-bold text-ink dark:text-white">Demo data</h2>
                  <p className="text-xs muted">Northstar Creative Studio (fictional)</p>
                </div>
              </div>
              <p className="text-xs leading-relaxed muted">
                The demo workspace starts with 5 campaigns, 15 leads, 12 content entries, 10 tasks, budgets and six months of performance records.
                Resetting restores that sample data and removes your changes in the demo.
              </p>
              <button type="button" className="btn btn-secondary btn-sm mt-3" onClick={() => setResetOpen(true)}>
                <RotateCcw className="h-3.5 w-3.5" /> Reset demo data
              </button>
            </section>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        title="Reset demo data?"
        message="This replaces the demo workspace with the original sample data for Northstar Creative Studio. Any changes you made in the demo are removed."
        confirmLabel="Reset demo data"
        busy={resetting}
        onConfirm={handleReset}
        onCancel={() => setResetOpen(false)}
      />
    </>
  );
}

import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Loader2, PlayCircle, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { api, errorMessage } from '../lib/api';
import { Logo } from '../components/Logo';
import { Field } from '../components/ui';

/* ----------------------------- Shell ------------------------------ */

function AuthShell({ children }: { children: ReactNode }) {
  const { dark, toggle } = useTheme();
  return (
    <div className="flex min-h-screen bg-surface dark:bg-gray-950">
      {/* Brand panel */}
      <aside className="relative hidden w-[46%] max-w-[620px] overflow-hidden bg-navy text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-royal/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 -left-20 h-96 w-96 rounded-full bg-teal/25 blur-3xl" />
        <div className="relative">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10">
              <Logo compact />
            </span>
            <span className="text-xl font-extrabold tracking-tight">MarketPilot</span>
          </div>
        </div>
        <div className="relative max-w-md">
          <p className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-teal-300">
            <Sparkles className="h-3.5 w-3.5" /> All-in-one marketing workspace
          </p>
          <h1 className="text-4xl font-extrabold leading-[1.12] tracking-tight">
            Smarter Marketing.
            <br />
            <span className="text-teal-300">Clearer Results.</span>
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-gray-300">
            Plan campaigns, schedule content, track leads and watch your budget from one calm, centralized dashboard.
          </p>
          <ul className="mt-8 space-y-3.5 text-sm text-gray-200">
            {[
              { icon: TrendingUp, text: 'Live metrics for ROI, cost per lead and conversion rate' },
              { icon: CheckCircle2, text: 'Campaigns, content calendar, leads and tasks in one place' },
              { icon: ShieldCheck, text: 'Private workspace — every account sees only its own data' },
            ].map((item) => (
              <li key={item.text} className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-teal-300">
                  <item.icon className="h-4 w-4" />
                </span>
                {item.text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-gray-400">Built for freelancers, small business owners and marketing teams.</p>
      </aside>

      {/* Form panel */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between px-5 py-4 sm:px-8">
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="ml-auto">
            <button type="button" onClick={toggle} className="btn btn-ghost btn-icon" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
              {dark ? <span className="text-xs font-semibold">Light</span> : <span className="text-xs font-semibold">Dark</span>}
            </button>
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-10 sm:px-8">
          <div className="w-full max-w-[420px]">{children}</div>
        </div>
      </div>
    </div>
  );
}

function ErrorAlert({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
      {message}
    </div>
  );
}

function PasswordInput({
  id,
  value,
  onChange,
  placeholder = '••••••••',
  autoComplete,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoComplete?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        className="input pr-11"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800"
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

/* ----------------------------- Login ------------------------------ */

export function LoginPage() {
  const { login, loginDemo } = useAuth();
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: string } };
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'login' | 'demo' | null>(null);

  const dest = location.state?.from && location.state.from !== '/login' ? location.state.from : '/';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy('login');
    try {
      await login(email.trim(), password);
      navigate(dest, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const demo = async () => {
    setError('');
    setBusy('demo');
    try {
      await loginDemo();
      navigate('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <AuthShell>
      <div className="mb-7">
        <h2 className="text-2xl font-extrabold tracking-tight text-ink dark:text-white sm:text-[28px]">Welcome back</h2>
        <p className="mt-1.5 text-sm muted">Sign in to your MarketPilot workspace.</p>
      </div>

      <div className="mb-6 rounded-2xl border border-royal/20 bg-royal-50 p-4 dark:border-blue-500/20 dark:bg-blue-500/10">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-royal text-white">
            <PlayCircle className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink dark:text-white">See it with realistic data</p>
            <p className="mt-0.5 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
              Open the demo workspace for the fictional business Northstar Creative Studio. No sign-up needed.
            </p>
            <button type="button" onClick={demo} disabled={busy !== null} className="btn btn-primary btn-sm mt-3">
              {busy === 'demo' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlayCircle className="h-3.5 w-3.5" />}
              Explore demo workspace
            </button>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <ErrorAlert message={error} />}
        <Field label="Email address" htmlFor="login-email">
          <input
            id="login-email"
            type="email"
            className="input"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </Field>
        <Field label="Password" htmlFor="login-password">
          <PasswordInput id="login-password" value={password} onChange={setPassword} autoComplete="current-password" />
        </Field>
        <div className="flex items-center justify-end">
          <Link to="/forgot-password" className="text-sm link">
            Forgot password?
          </Link>
        </div>
        <button type="submit" className="btn btn-primary w-full" disabled={busy !== null}>
          {busy === 'login' && <Loader2 className="h-4 w-4 animate-spin" />}
          Sign in
        </button>
      </form>

      <p className="mt-6 text-center text-sm muted">
        New to MarketPilot?{' '}
        <Link to="/register" className="link">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}

/* ---------------------------- Register ---------------------------- */

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) return setError('Enter your full name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Enter a valid email address.');
    if (password.length < 8) return setError('Password must be at least 8 characters.');
    if (password !== confirm) return setError('Passwords do not match.');
    setBusy(true);
    try {
      await register(name.trim(), email.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="mb-7">
        <h2 className="text-2xl font-extrabold tracking-tight text-ink dark:text-white sm:text-[28px]">Create your account</h2>
        <p className="mt-1.5 text-sm muted">Start with a clean, private marketing workspace.</p>
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <ErrorAlert message={error} />}
        <Field label="Full name" htmlFor="reg-name">
          <input id="reg-name" className="input" placeholder="Alex Morgan" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
        </Field>
        <Field label="Email address" htmlFor="reg-email">
          <input id="reg-email" type="email" className="input" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Password" htmlFor="reg-password" hint="At least 8 characters.">
            <PasswordInput id="reg-password" value={password} onChange={setPassword} autoComplete="new-password" />
          </Field>
          <Field label="Confirm password" htmlFor="reg-confirm">
            <PasswordInput id="reg-confirm" value={confirm} onChange={setConfirm} autoComplete="new-password" />
          </Field>
        </div>
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Create account
        </button>
      </form>
      <p className="mt-6 text-center text-sm muted">
        Already have an account?{' '}
        <Link to="/login" className="link">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}

/* ------------------------ Forgot password ------------------------- */

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ message: string; resetPath?: string; note?: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Enter a valid email address.');
    setBusy(true);
    try {
      const res = await api<{ message: string; resetPath?: string; note?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: { email: email.trim() },
      });
      setResult(res);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="mb-7">
        <h2 className="text-2xl font-extrabold tracking-tight text-ink dark:text-white sm:text-[28px]">Reset your password</h2>
        <p className="mt-1.5 text-sm muted">Enter the email for your account and we will create a secure reset link.</p>
      </div>

      {result ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
            <p className="flex items-start gap-2 font-medium">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              {result.message}
            </p>
          </div>
          {result.resetPath ? (
            <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
              <p className="text-xs leading-relaxed muted">{result.note ?? 'Use the link below to choose a new password.'}</p>
              <Link to={result.resetPath} className="btn btn-primary mt-3 w-full">
                Continue to reset password <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <p className="text-sm muted">If you do not remember the email for your account, try the demo workspace from the sign-in page.</p>
          )}
          <Link to="/login" className="inline-flex items-center gap-1.5 text-sm link">
            <ArrowLeft className="h-4 w-4" /> Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && <ErrorAlert message={error} />}
          <Field label="Email address" htmlFor="forgot-email">
            <input id="forgot-email" type="email" className="input" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </Field>
          <button type="submit" className="btn btn-primary w-full" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Send reset link
          </button>
          <Link to="/login" className="flex items-center justify-center gap-1.5 text-sm link">
            <ArrowLeft className="h-4 w-4" /> Back to sign in
          </Link>
        </form>
      )}
    </AuthShell>
  );
}

/* ------------------------- Reset password ------------------------- */

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!token) return setError('This reset link is missing its token. Request a new link.');
    if (password.length < 8) return setError('Password must be at least 8 characters.');
    if (password !== confirm) return setError('Passwords do not match.');
    setBusy(true);
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token, password } });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="mb-7">
        <h2 className="text-2xl font-extrabold tracking-tight text-ink dark:text-white sm:text-[28px]">Choose a new password</h2>
        <p className="mt-1.5 text-sm muted">You will be signed out on all devices after the reset.</p>
      </div>
      {done ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
            Your password has been updated. You can now sign in.
          </div>
          <Link to="/login" className="btn btn-primary w-full">
            Go to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && <ErrorAlert message={error} />}
          <Field label="New password" htmlFor="reset-password" hint="At least 8 characters.">
            <PasswordInput id="reset-password" value={password} onChange={setPassword} autoComplete="new-password" />
          </Field>
          <Field label="Confirm new password" htmlFor="reset-confirm">
            <PasswordInput id="reset-confirm" value={confirm} onChange={setConfirm} autoComplete="new-password" />
          </Field>
          <button type="submit" className="btn btn-primary w-full" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Update password
          </button>
          <Link to="/forgot-password" className="flex items-center justify-center gap-1.5 text-sm link">
            Request a new reset link
          </Link>
        </form>
      )}
    </AuthShell>
  );
}

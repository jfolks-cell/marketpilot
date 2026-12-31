import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  FlaskConical,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  RotateCcw,
  Settings,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { api, errorMessage } from '../lib/api';
import { cx, initials } from '../lib/format';
import { Logo, LogoMark } from './Logo';
import { ConfirmDialog } from './ui';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/campaigns', label: 'Campaigns', icon: Megaphone },
  { to: '/calendar', label: 'Content Calendar', icon: CalendarDays },
  { to: '/leads', label: 'Leads', icon: Users },
  { to: '/budget', label: 'Budget', icon: Wallet },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/tasks', label: 'Tasks', icon: ListChecks },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const { dark, toggle } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mp-sidebar') === 'collapsed';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  const current = [...NAV].sort((a, b) => b.to.length - a.to.length).find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to)));

  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMobileOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const toggleCollapsed = () => {
    setCollapsed((v) => {
      const next = !v;
      try {
        localStorage.setItem('mp-sidebar', next ? 'collapsed' : 'expanded');
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await api('/demo/reset', { method: 'POST' });
      setResetOpen(false);
      toast('Demo data has been reset to the original sample workspace.');
      navigate('/');
      // Reload so every page shows fresh data from the reset workspace.
      window.setTimeout(() => window.location.reload(), 50);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setResetting(false);
    }
  };

  const sidebarBody = (isCollapsed: boolean, onNavigate?: () => void) => (
    <>
      <div className={cx('flex h-16 items-center border-b border-gray-100 dark:border-gray-800', isCollapsed ? 'justify-center px-2' : 'justify-between px-5')}>
        {isCollapsed ? (
          <Link to="/" aria-label="MarketPilot dashboard" onClick={onNavigate}>
            <LogoMark />
          </Link>
        ) : (
          <Link to="/" aria-label="MarketPilot dashboard" onClick={onNavigate}>
            <Logo />
          </Link>
        )}
        {!isCollapsed && (
          <button type="button" onClick={toggleCollapsed} className="btn btn-ghost btn-icon hidden lg:inline-flex" aria-label="Collapse sidebar" title="Collapse sidebar">
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        {!isCollapsed && <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400">Workspace</p>}
        <ul className="space-y-1">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  title={isCollapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    cx(
                      'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                      isCollapsed && 'justify-center px-0',
                      isActive
                        ? 'bg-royal/10 font-semibold text-royal dark:bg-blue-500/15 dark:text-blue-400'
                        : 'text-gray-600 hover:bg-gray-100 hover:text-ink dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100'
                    )
                  }
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className={cx('border-t border-gray-100 p-3 dark:border-gray-800', isCollapsed && 'px-2')}>
        {user?.isDemo && !isCollapsed ? (
          <div className="rounded-xl bg-amber-50 p-3 dark:bg-amber-500/10">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-400">
              <FlaskConical className="h-4 w-4" /> Demo workspace
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-amber-700/80 dark:text-amber-300/80">
              Sample data for Northstar Creative Studio is fictional.
            </p>
            <button type="button" onClick={() => setResetOpen(true)} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 hover:underline dark:text-amber-300">
              <RotateCcw className="h-3.5 w-3.5" /> Reset demo data
            </button>
          </div>
        ) : (
          <p className={cx('text-[11px] leading-relaxed text-gray-400', isCollapsed ? 'text-center' : 'px-2')}>
            {isCollapsed ? 'v1.0' : 'MarketPilot v1.0 · Smarter Marketing.'}
          </p>
        )}
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-surface dark:bg-gray-950">
      {/* Desktop sidebar */}
      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-gray-200/80 bg-white transition-[width] duration-200 dark:border-gray-800 dark:bg-gray-900 lg:flex',
          collapsed ? 'w-[76px]' : 'w-[260px]'
        )}
      >
        {sidebarBody(collapsed)}
        {collapsed && (
          <div className="border-t border-gray-100 p-3 dark:border-gray-800">
            <button type="button" onClick={toggleCollapsed} className="btn btn-ghost btn-icon mx-auto flex" aria-label="Expand sidebar" title="Expand sidebar">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-gray-950/50 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[280px] max-w-[85vw] animate-fade-in flex-col border-r border-gray-200 bg-white shadow-pop dark:border-gray-800 dark:bg-gray-900">
            <button type="button" onClick={() => setMobileOpen(false)} className="btn btn-ghost btn-icon absolute right-3 top-3.5 z-10" aria-label="Close navigation menu">
              <X className="h-4 w-4" />
            </button>
            {sidebarBody(false, () => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main column */}
      <div className={cx('flex min-h-screen min-w-0 flex-col transition-[padding] duration-200', collapsed ? 'lg:pl-[76px]' : 'lg:pl-[260px]')}>
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-gray-200/70 bg-white/85 px-4 backdrop-blur-md dark:border-gray-800 dark:bg-gray-900/85 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <button type="button" onClick={() => setMobileOpen(true)} className="btn btn-ghost btn-icon lg:hidden" aria-label="Open navigation menu">
              <Menu className="h-5 w-5" />
            </button>
            <span className="truncate text-sm font-semibold text-ink dark:text-gray-100">{current?.label ?? 'MarketPilot'}</span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={toggle}
              className="btn btn-ghost btn-icon"
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={dark ? 'Light mode' : 'Dark mode'}
            >
              {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>

            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="flex items-center gap-2 rounded-xl px-1.5 py-1.5 transition hover:bg-gray-100 dark:hover:bg-gray-800"
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                aria-label="Open user menu"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy text-xs font-bold text-white dark:bg-royal">
                  {initials(user?.name ?? 'U')}
                </span>
                <span className="hidden max-w-[150px] truncate text-sm font-semibold text-ink dark:text-gray-100 sm:block">{user?.name}</span>
                <ChevronDown className="hidden h-4 w-4 text-gray-400 sm:block" />
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-64 animate-fade-in overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-pop dark:border-gray-700 dark:bg-gray-900"
                >
                  <div className="border-b border-gray-100 px-4 py-3 dark:border-gray-800">
                    <p className="truncate text-sm font-semibold text-ink dark:text-white">{user?.name}</p>
                    <p className="truncate text-xs muted">{user?.email}</p>
                    {user?.isDemo && (
                      <span className="badge mt-2 bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">Demo workspace</span>
                    )}
                  </div>
                  <div className="p-1.5">
                    <Link
                      to="/settings"
                      role="menuitem"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800"
                    >
                      <Settings className="h-4 w-4" /> Profile settings
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                    >
                      <LogOut className="h-4 w-4" /> Log out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {user?.isDemo && (
            <div className="mb-5 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-start gap-2 leading-relaxed sm:items-center">
                <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 sm:mt-0" />
                <span>
                  <strong className="font-semibold">Demo workspace.</strong> All campaigns, leads and metrics belong to the fictional
                  business Northstar Creative Studio.
                </span>
              </p>
              <button type="button" onClick={() => setResetOpen(true)} className="inline-flex shrink-0 items-center gap-1.5 self-start font-semibold hover:underline sm:self-auto">
                <RotateCcw className="h-3.5 w-3.5" /> Reset demo data
              </button>
            </div>
          )}
          <Outlet />
        </main>

        <footer className="border-t border-gray-200/70 px-4 py-4 text-center text-xs text-gray-400 dark:border-gray-800 sm:px-6 lg:px-8">
          MarketPilot — Smarter Marketing. Clearer Results.
        </footer>
      </div>

      <ConfirmDialog
        open={resetOpen}
        title="Reset demo data?"
        message="This replaces the demo workspace with the original sample data for Northstar Creative Studio. Any changes you made in the demo are removed."
        confirmLabel="Reset demo data"
        busy={resetting}
        onConfirm={handleResetDemo}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  );
}

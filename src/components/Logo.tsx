import { cx } from '../lib/format';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cx('h-9 w-9 shrink-0', className)} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#111827" />
      <path d="M14 44 L26 30 L36 38 L50 20" fill="none" stroke="#14B8A6" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="50" cy="20" r="5" fill="#2563EB" />
    </svg>
  );
}

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cx('flex items-center gap-2.5', className)}>
      <LogoMark />
      {!compact && (
        <span className="text-[19px] font-extrabold tracking-tight text-ink dark:text-white">
          Market<span className="text-royal dark:text-blue-400">Pilot</span>
        </span>
      )}
    </div>
  );
}

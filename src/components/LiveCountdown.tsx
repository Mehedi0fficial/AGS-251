import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatCountdown } from '../utils/hubLogic';

interface LiveCountdownProps {
  expiresAt?: string;
  onExpired?: () => void;
  prefix?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Isolated self-ticking countdown pill so parent views and <App /> never
 * re-render every second. Only ticks rapidly when under 1 hour remaining.
 */
export function LiveCountdown({
  expiresAt,
  onExpired,
  prefix = '',
  compact = false,
  className = '',
}: LiveCountdownProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!expiresAt) return;
    const target = new Date(expiresAt).getTime();
    if (!Number.isFinite(target)) return;

    const remaining = target - Date.now();
    if (remaining <= 0) {
      onExpired?.();
      return;
    }

    const intervalMs = remaining <= 3600_000 ? 1000 : 30_000;
    const timer = window.setInterval(() => {
      const curr = Date.now();
      setNowMs(curr);
      if (target - curr <= 0) {
        window.clearInterval(timer);
        onExpired?.();
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [expiresAt, onExpired]);

  const info = formatCountdown(expiresAt, nowMs);
  if (!info) return null;

  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap font-semibold tabular-nums rounded-full ${
        compact ? 'px-2 py-0.5 text-[0.6875rem]' : 'px-2.5 py-0.5 text-[0.7188rem]'
      } ${
        info.expired
          ? 'bg-[var(--hub-red-soft)] text-[var(--hub-red)]'
          : info.urgent
            ? 'bg-[var(--hub-red-soft)] text-[var(--hub-red)]'
            : 'bg-[var(--hub-amber-soft)] text-[var(--hub-amber)]'
      } ${className}`}
    >
      <Clock className="w-3 h-3 shrink-0" />
      <span>
        {prefix
          ? info.expired
            ? info.label
            : `${prefix} ${info.label.replace(/\s+left$/, '')}`
          : info.label}
      </span>
    </span>
  );
}

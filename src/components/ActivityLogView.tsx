import { useMemo, useState } from 'react';
import { Search, ShieldAlert, Users } from 'lucide-react';
import type { ActivityCategory, ActivityLog, OnlinePresence } from '../types';
import { formatShortDate } from '../utils/hubLogic';
import { DuotoneShieldIcon } from './DuotoneIcons';

const ALL_CATEGORIES: Array<ActivityCategory | 'all'> = [
  'all',
  'notice',
  'resource',
  'file',
  'folder',
  'course',
  'semester',
  'storage',
  'settings',
  'trash',
  'chat',
  'calendar',
  'notification',
];

interface ActivityLogViewProps {
  isAdmin: boolean;
  logs: ActivityLog[];
  onlineUsers?: OnlinePresence[];
  nowMs?: number;
}

const ONLINE_WINDOW_MS = 3 * 60 * 1000;

function formatLastSeen(lastSeenMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - lastSeenMs) / 1000));
  if (diffSec < 30) return 'Active now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  return `${mins}m ago`;
}

export function ActivityLogView({
  isAdmin,
  logs,
  onlineUsers = [],
  nowMs = Date.now(),
}: ActivityLogViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ActivityCategory | 'all'>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'student' | 'guest'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const fromTs = fromDate ? new Date(fromDate).getTime() : 0;
    const toTs = toDate ? new Date(`${toDate}T23:59:59`).getTime() : Number.POSITIVE_INFINITY;

    return logs.filter((log) => {
      if (category !== 'all' && log.category !== category) return false;
      if (roleFilter !== 'all' && log.actorRole !== roleFilter) return false;
      const ts = new Date(log.createdAt).getTime();
      if (Number.isFinite(ts) && (ts < fromTs || ts > toTs)) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.targetTitle.toLowerCase().includes(q) ||
        (log.details || '').toLowerCase().includes(q)
      );
    });
  }, [logs, query, category, roleFilter, fromDate, toDate]);

  if (!isAdmin) {
    return (
      <section className="hub-card p-10 text-center max-w-xl mx-auto">
        <ShieldAlert className="w-10 h-10 mx-auto text-[var(--hub-amber)] mb-3" />
        <h1 className="text-[1.125rem] font-bold text-[var(--hub-text)]">Admin Access Required</h1>
        <p className="text-[0.8438rem] text-[var(--hub-text-muted)] mt-1">
          The activity history log is strictly visible to Admin accounts.
        </p>
      </section>
    );
  }

  return (
    <section className="hub-card p-4 sm:p-5 space-y-4 max-w-5xl mx-auto w-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <DuotoneShieldIcon className="w-8 h-8 shrink-0" />
          <div>
            <h1 className="text-[1.1875rem] font-bold text-[var(--hub-text)]">
              Activity &amp; Audit Log
            </h1>
            <p className="text-[0.7813rem] text-[var(--hub-text-muted)]">
              Append-only history of uploads, edits, deletions, storage changes &amp; moderation
            </p>
          </div>
        </div>
        <span className="text-[0.75rem] font-semibold text-[var(--hub-text-muted)] tabular-nums">
          {filtered.length} of {logs.length} records
        </span>
      </div>

      {/* Currently Online Persons */}
      {(() => {
        const activeOnline = onlineUsers
          .filter((u) => nowMs - (u.lastSeenMs || 0) <= ONLINE_WINDOW_MS)
          .sort((a, b) => (b.lastSeenMs || 0) - (a.lastSeenMs || 0));
        return (
          <div className="rounded-[16px] border border-[var(--hub-border)] bg-[var(--hub-surface-soft)] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-2 text-[0.875rem] font-bold text-[var(--hub-text)]">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <Users className="w-4 h-4 text-[var(--hub-accent)]" />
                <span>Currently Online Persons</span>
              </h2>
              <span className="text-[0.75rem] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {activeOnline.length} {activeOnline.length === 1 ? 'person' : 'people'} online
              </span>
            </div>

            {activeOnline.length === 0 ? (
              <p className="text-[0.7813rem] text-[var(--hub-text-muted)]">
                No other active sessions detected in the last 3 minutes.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {activeOnline.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[0.7813rem]"
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    <span className="font-semibold text-[var(--hub-text)] truncate max-w-[160px]">
                      {u.displayName}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-full text-[0.625rem] font-bold uppercase bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)]">
                      {u.role}
                    </span>
                    <span className="text-[0.6875rem] text-[var(--hub-text-muted)] capitalize">
                      {u.activeTab}
                    </span>
                    <span className="text-[0.6875rem] text-[var(--hub-text-muted)] tabular-nums">
                      · {formatLastSeen(u.lastSeenMs, nowMs)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-[var(--hub-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search user, action, item..."
            className="glass-input w-full pl-9 pr-3 py-2 rounded-xl text-[0.8125rem]"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as ActivityCategory | 'all')}
          className="glass-input px-3 py-2 rounded-xl text-[0.8125rem] capitalize"
        >
          {ALL_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c === 'all' ? 'All Categories' : c}
            </option>
          ))}
        </select>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'all' | 'admin' | 'student' | 'guest')}
          className="glass-input px-3 py-2 rounded-xl text-[0.8125rem]"
        >
          <option value="all">All Roles</option>
          <option value="admin">Admin</option>
          <option value="student">Student</option>
          <option value="guest">Guest</option>
        </select>
        <div className="flex gap-1.5">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
            className="glass-input flex-1 min-w-0 px-2 py-2 rounded-xl text-[0.75rem]"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            className="glass-input flex-1 min-w-0 px-2 py-2 rounded-xl text-[0.75rem]"
          />
        </div>
      </div>

      {/* Log List */}
      {filtered.length === 0 ? (
        <p className="py-12 text-center text-[0.875rem] text-[var(--hub-text-muted)]">
          No activity records match your filters.
        </p>
      ) : (
        <div className="rounded-[16px] border border-[var(--hub-border)] overflow-hidden divide-y divide-[var(--hub-border-subtle)]">
          {filtered.map((log) => (
            <div
              key={log.id}
              className="p-3.5 bg-[var(--hub-surface-strong)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5 text-[0.8125rem]">
                  <span className="font-bold text-[var(--hub-text)]">{log.actorName}</span>
                  <span className="px-2 py-0.5 rounded-full text-[0.6563rem] font-bold uppercase bg-[var(--hub-surface-soft)] border border-[var(--hub-border-subtle)] text-[var(--hub-text-muted)]">
                    {log.actorRole}
                  </span>
                  <span className="text-[var(--hub-accent)] font-semibold">{log.action}</span>
                  <span className="text-[var(--hub-text)] font-semibold truncate">{log.targetTitle}</span>
                </div>
                {log.details && (
                  <p className="text-[0.75rem] text-[var(--hub-text-muted)]">{log.details}</p>
                )}
              </div>
              <div className="text-[0.7188rem] text-[var(--hub-text-muted)] tabular-nums whitespace-nowrap shrink-0">
                <span className="capitalize mr-2">{log.category}</span>
                {formatShortDate(log.createdAt)}{' '}
                {new Date(log.createdAt).toLocaleTimeString('en-US', {
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

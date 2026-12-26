import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Download,
  HardDrive,
  Plus,
  RefreshCw,
  ShieldAlert,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  HubItem,
  Notice,
  ResourceItem,
  StorageAccount,
  StorageCategoryKey,
} from '../types';
import { getAccountDriveToken } from '../firebase';
import { computeStorageAnalytics } from '../utils/fileHash';
import { formatBytes } from '../utils/hubLogic';
import { DuotoneDriveIcon } from './DuotoneIcons';
import { RippleButton } from './Ripple';

const CATEGORY_LABELS: Array<{ key: StorageCategoryKey; label: string }> = [
  { key: 'notices', label: 'Notices' },
  { key: 'resources', label: 'Resources' },
  { key: 'photos', label: 'Photos' },
  { key: 'docbox', label: 'Doc Box' },
  { key: 'notes', label: 'Notes' },
  { key: 'questions', label: 'Questions' },
];

interface StorageDashboardViewProps {
  isAdmin: boolean;
  notices: Notice[];
  resources: ResourceItem[];
  hubItems: HubItem[];
  storageAccounts: StorageAccount[];
  fallbackLimitMb: number;
  onConnectAccount: () => Promise<void>;
  onRefreshAccountQuota: (acct: StorageAccount) => Promise<void>;
  onSetDefaultAccount: (acct: StorageAccount) => Promise<void>;
  onToggleCategoryAssignment: (acct: StorageAccount, cat: StorageCategoryKey) => Promise<void>;
  onUpdateAccountFolder: (acct: StorageAccount, folderName: string) => Promise<void>;
  onDisconnectAccount: (acct: StorageAccount) => void;
}

export function StorageDashboardView({
  isAdmin,
  notices,
  resources,
  hubItems,
  storageAccounts,
  fallbackLimitMb,
  onConnectAccount,
  onRefreshAccountQuota,
  onSetDefaultAccount,
  onToggleCategoryAssignment,
  onUpdateAccountFolder,
  onDisconnectAccount,
}: StorageDashboardViewProps) {
  const [tab, setTab] = useState<'analytics' | 'accounts'>('analytics');
  const [connecting, setConnecting] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [folderDrafts, setFolderDrafts] = useState<Record<string, string>>({});

  const analytics = useMemo(
    () =>
      computeStorageAnalytics({
        notices,
        resources,
        hubItems,
        storageAccounts,
        fallbackLimitMb,
      }),
    [notices, resources, hubItems, storageAccounts, fallbackLimitMb]
  );

  if (!isAdmin) {
    return (
      <section className="hub-card p-10 text-center max-w-xl mx-auto">
        <ShieldAlert className="w-10 h-10 mx-auto text-[var(--hub-amber)] mb-3" />
        <h1 className="text-[1.125rem] font-bold text-[var(--hub-text)]">Admin Access Required</h1>
        <p className="text-[0.8438rem] text-[var(--hub-text-muted)] mt-1">
          The storage analytics dashboard and multi-Drive manager are restricted to Admin accounts.
        </p>
      </section>
    );
  }

  const totalUsed = analytics.activeUsedBytes + analytics.trashUsedBytes;
  const barColor = analytics.criticalLimit
    ? '#dc2626'
    : analytics.nearLimit
      ? '#d97706'
      : 'var(--hub-accent)';

  const handleConnect = async () => {
    setConnecting(true);
    try {
      await onConnectAccount();
    } finally {
      setConnecting(false);
    }
  };

  const handleRefresh = async (acct: StorageAccount) => {
    setRefreshingId(acct.id);
    try {
      await onRefreshAccountQuota(acct);
    } finally {
      setRefreshingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-4 max-w-5xl mx-auto w-full">
      <section className="hub-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <DuotoneDriveIcon className="w-8 h-8 shrink-0" />
            <div>
              <h1 className="text-[1.1875rem] font-bold text-[var(--hub-text)]">
                Storage &amp; Multi-Drive Manager
              </h1>
              <p className="text-[0.7813rem] text-[var(--hub-text-muted)]">
                Real deduplicated file usage, download statistics, and connected Google Drive providers
              </p>
            </div>
          </div>

          <div className="inline-flex p-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
            <button
              type="button"
              onClick={() => setTab('analytics')}
              className={`cursor-pointer px-3.5 py-1.5 rounded-full text-[0.7813rem] font-semibold transition-colors ${
                tab === 'analytics' ? 'bg-[var(--hub-accent)] text-white' : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
              }`}
            >
              Storage Analytics
            </button>
            <button
              type="button"
              onClick={() => setTab('accounts')}
              className={`cursor-pointer px-3.5 py-1.5 rounded-full text-[0.7813rem] font-semibold transition-colors ${
                tab === 'accounts' ? 'bg-[var(--hub-accent)] text-white' : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
              }`}
            >
              Drive Accounts ({storageAccounts.length})
            </button>
          </div>
        </div>

        {(analytics.nearLimit || analytics.criticalLimit) && (
          <div className="rounded-[14px] px-4 py-3 flex items-center gap-2.5 bg-[var(--hub-amber-soft)] border border-[var(--hub-amber)]/35 text-[0.8125rem] text-[var(--hub-text)]">
            <AlertTriangle className="w-4.5 h-4.5 text-[var(--hub-amber)] shrink-0" />
            <span>
              <strong>
                {analytics.criticalLimit ? 'Critical Storage Warning:' : 'Storage Near Limit:'}
              </strong>{' '}
              {analytics.usedPercent.toFixed(1)}% of capacity is used. Connect an additional Google
              Drive account or permanently purge Trash items to free space.
            </span>
          </div>
        )}

        {tab === 'analytics' ? (
          <div className="space-y-5">
            {/* Summary Stat Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'Total Capacity', value: formatBytes(analytics.totalCapacityBytes), sub: `${storageAccounts.length || 1} provider(s)` },
                { label: 'Active Used', value: formatBytes(analytics.activeUsedBytes), sub: `${analytics.activeFileCount} unique files` },
                { label: 'Trash Used', value: formatBytes(analytics.trashUsedBytes), sub: `${analytics.trashFileCount} in trash` },
                { label: 'Total Downloads', value: analytics.totalDownloads.toLocaleString(), sub: `${formatBytes(analytics.remainingBytes)} remaining` },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-[16px] p-3.5 bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]"
                >
                  <div className="text-[0.7188rem] font-semibold text-[var(--hub-text-muted)]">{stat.label}</div>
                  <div className="text-[1.25rem] font-extrabold text-[var(--hub-text)] tabular-nums mt-0.5">
                    {stat.value}
                  </div>
                  <div className="text-[0.6875rem] text-[var(--hub-text-muted)] mt-0.5 tabular-nums">
                    {stat.sub}
                  </div>
                </div>
              ))}
            </div>

            {/* Combined Capacity Progress Bar */}
            <div className="rounded-[16px] p-4 bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[0.8125rem] font-semibold">
                <span className="text-[var(--hub-text)]">
                  Combined Storage Usage ({formatBytes(totalUsed)} of {formatBytes(analytics.totalCapacityBytes)})
                </span>
                <span className="tabular-nums" style={{ color: barColor }}>
                  {analytics.usedPercent.toFixed(1)}% used
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden flex">
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${Math.min(100, (analytics.activeUsedBytes / analytics.totalCapacityBytes) * 100)}%`,
                    backgroundColor: barColor,
                  }}
                />
                <div
                  className="h-full bg-[#ef4444]/70 transition-all"
                  style={{
                    width: `${Math.min(100, (analytics.trashUsedBytes / analytics.totalCapacityBytes) * 100)}%`,
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[0.7188rem] text-[var(--hub-text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: barColor }} />
                  Active ({formatBytes(analytics.activeUsedBytes)})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444]/70" />
                  Trash ({formatBytes(analytics.trashUsedBytes)})
                </span>
                <span>Available ({formatBytes(analytics.remainingBytes)})</span>
                {analytics.duplicateRefCount > 0 && (
                  <span className="text-[var(--hub-green)] font-semibold">
                    {analytics.duplicateRefCount} shared ref(s) deduplicated
                  </span>
                )}
              </div>
            </div>

            {/* Category Breakdown */}
            <div className="space-y-2.5">
              <h2 className="text-[0.875rem] font-bold text-[var(--hub-text)]">Usage by Category</h2>
              <div className="rounded-[18px] border border-[var(--hub-border)] overflow-hidden divide-y divide-[var(--hub-border-subtle)]">
                {analytics.categories.map((cat) => {
                  const pct = totalUsed > 0 ? Math.min(100, (cat.bytes / totalUsed) * 100) : 0;
                  return (
                    <div key={cat.key} className="p-3.5 bg-[var(--hub-surface-strong)] space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[0.8125rem]">
                        <span className="font-bold text-[var(--hub-text)]">{cat.label}</span>
                        <span className="text-[var(--hub-text-muted)] tabular-nums">
                          {cat.fileCount} files · {formatBytes(cat.bytes)} · {cat.downloads} downloads
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[var(--hub-accent)] rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top Downloads */}
            {analytics.topDownloads.length > 0 && (
              <div className="space-y-2.5">
                <h2 className="text-[0.875rem] font-bold text-[var(--hub-text)] inline-flex items-center gap-1.5">
                  <Download className="w-4 h-4 text-[var(--hub-accent)]" />
                  <span>Most Downloaded Resources</span>
                </h2>
                <div className="rounded-[18px] border border-[var(--hub-border)] overflow-hidden divide-y divide-[var(--hub-border-subtle)]">
                  {analytics.topDownloads.map((item) => (
                    <div
                      key={item.id}
                      className="px-3.5 py-2.5 bg-[var(--hub-surface-strong)] flex items-center justify-between gap-3 text-[0.8125rem]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--hub-text)] truncate">{item.title}</div>
                        <div className="text-[0.7188rem] text-[var(--hub-text-muted)]">
                          {item.category} · {item.fileType} · {item.sizeLabel}
                        </div>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] font-bold tabular-nums shrink-0">
                        {item.downloads}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* --- MULTI-DRIVE STORAGE ACCOUNTS TAB --- */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-[16px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
              <div className="text-[0.8125rem] text-[var(--hub-text-muted)] max-w-xl">
                Connect multiple Gmail / Google Drive accounts to distribute uploads and expand total
                capacity. Access tokens are held <strong>only in memory</strong> for this session —
                passwords and tokens are never saved to the database.
              </div>
              <RippleButton
                disabled={connecting}
                onClick={() => void handleConnect()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)] disabled:opacity-60 shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{connecting ? 'Connecting...' : 'Connect Google Drive'}</span>
              </RippleButton>
            </div>

            {storageAccounts.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-[var(--hub-border)] rounded-[18px]">
                <Cloud className="w-10 h-10 mx-auto text-[var(--hub-text-muted)]/60 mb-2" />
                <p className="text-[0.9375rem] font-semibold text-[var(--hub-text)]">
                  No linked Drive accounts yet
                </p>
                <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-1">
                  Click &ldquo;Connect Google Drive&rdquo; to link one or more Gmail storage accounts.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {storageAccounts.map((acct) => {
                  const hasLiveToken = Boolean(getAccountDriveToken(acct.id));
                  const pct =
                    acct.quotaTotalBytes > 0
                      ? Math.min(100, (acct.quotaUsedBytes / acct.quotaTotalBytes) * 100)
                      : 0;
                  const folderDraft = folderDrafts[acct.id] ?? acct.folderName;
                  const acctStats = analytics.accountBreakdown.find(
                    (b) => b.accountId === acct.id || b.email === acct.email
                  );

                  return (
                    <div
                      key={acct.id}
                      className="rounded-[18px] p-4 border border-[var(--hub-border)] bg-[var(--hub-surface-strong)] space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <HardDrive className="w-5 h-5 text-[var(--hub-accent)] shrink-0" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[0.9375rem] font-bold text-[var(--hub-text)] truncate">
                                {acct.label}
                              </span>
                              {acct.isDefault && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-bold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]">
                                  <Star className="w-3 h-3" fill="currentColor" />
                                  Default
                                </span>
                              )}
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-bold ${
                                  hasLiveToken
                                    ? 'bg-[var(--hub-green-soft)] text-[var(--hub-green)]'
                                    : 'bg-[var(--hub-amber-soft)] text-[var(--hub-amber)]'
                                }`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                {hasLiveToken ? 'Session Ready' : 'Re-auth for Uploads'}
                              </span>
                            </div>
                            <div className="text-[0.7813rem] text-[var(--hub-text-muted)] truncate">
                              {acct.email}
                              {acctStats
                                ? ` · ${acctStats.fileCount} hub files (${formatBytes(acctStats.bytes)})`
                                : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleRefresh(acct)}
                            disabled={refreshingId === acct.id}
                            className="cursor-pointer inline-flex items-center gap-1 px-3 py-1 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] hover:border-[var(--hub-accent)]/50"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${refreshingId === acct.id ? 'animate-spin' : ''}`} />
                            <span>Refresh Quota</span>
                          </button>
                          {!acct.isDefault && (
                            <button
                              type="button"
                              onClick={() => void onSetDefaultAccount(acct)}
                              className="cursor-pointer px-3 py-1 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] hover:brightness-95"
                            >
                              Set Default
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDisconnectAccount(acct)}
                            className="cursor-pointer p-1.5 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-red-soft)] hover:text-[var(--hub-red)]"
                            title="Disconnect account"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Account Quota Bar */}
                      <div className="space-y-1">
                        <div className="flex justify-between text-[0.75rem] text-[var(--hub-text-muted)] tabular-nums">
                          <span>
                            {formatBytes(acct.quotaUsedBytes)} used of {formatBytes(acct.quotaTotalBytes)}
                          </span>
                          <span>{pct.toFixed(1)}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: pct >= 90 ? '#dc2626' : pct >= 80 ? '#d97706' : 'var(--hub-accent)',
                            }}
                          />
                        </div>
                      </div>

                      {/* Folder & Category Assignments */}
                      <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-3 pt-2 border-t border-[var(--hub-border-subtle)] items-start">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={folderDraft}
                            onChange={(e) =>
                              setFolderDrafts((prev) => ({ ...prev, [acct.id]: e.target.value }))
                            }
                            placeholder="Drive folder name"
                            className="glass-input flex-1 min-w-0 px-3 py-1.5 rounded-lg text-[0.75rem]"
                          />
                          <button
                            type="button"
                            onClick={() => void onUpdateAccountFolder(acct, folderDraft)}
                            className="cursor-pointer px-2.5 py-1.5 rounded-lg text-[0.7188rem] font-semibold bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] hover:border-[var(--hub-accent)]/50"
                          >
                            Save
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {CATEGORY_LABELS.map((c) => {
                            const active = acct.assignedCategories.includes(c.key);
                            return (
                              <button
                                key={c.key}
                                type="button"
                                onClick={() => void onToggleCategoryAssignment(acct, c.key)}
                                className={`cursor-pointer px-2.5 py-1 rounded-full text-[0.7188rem] font-semibold border transition-colors ${
                                  active
                                    ? 'bg-[var(--hub-accent)] text-white border-transparent'
                                    : 'bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)] border-[var(--hub-border)] hover:text-[var(--hub-text)]'
                                }`}
                              >
                                {c.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

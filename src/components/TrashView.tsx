import { useMemo, useState } from 'react';
import {
  CheckSquare,
  Info,
  RotateCcw,
  ShieldAlert,
  Square,
  Trash2,
} from 'lucide-react';
import type { CustomPage, HubItem, Notice, ResourceItem } from '../types';
import { computeStorageAnalytics } from '../utils/fileHash';
import { formatBytes, formatShortDate } from '../utils/hubLogic';
import { DuotoneTrashIcon } from './DuotoneIcons';
import { RippleButton } from './Ripple';

type TrashKind = 'notice' | 'resource' | 'hubItem' | 'page';

interface TrashEntry {
  key: string;
  id: string;
  kind: TrashKind;
  title: string;
  subtitle: string;
  deletedAt?: string;
  deletedByName?: string;
  driveFileId?: string;
  sizeLabel?: string;
}

interface TrashViewProps {
  isAdmin: boolean;
  notices: Notice[];
  resources: ResourceItem[];
  hubItems: HubItem[];
  pages: CustomPage[];
  retentionDays: number;
  storageLimitMb: number;
  onRestoreSelected: (entries: Array<{ kind: TrashKind; id: string }>) => Promise<void>;
  onDeleteSelectedPermanently: (entries: Array<{ kind: TrashKind; id: string }>) => void;
  onEmptyTrash: () => void;
  onUpdateRetentionDays: (days: number) => void;
}

export function TrashView({
  isAdmin,
  notices,
  resources,
  hubItems,
  pages,
  retentionDays,
  storageLimitMb,
  onRestoreSelected,
  onDeleteSelectedPermanently,
  onEmptyTrash,
  onUpdateRetentionDays,
}: TrashViewProps) {
  const [filter, setFilter] = useState<'all' | TrashKind>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const allEntries = useMemo<TrashEntry[]>(() => {
    const out: TrashEntry[] = [];
    for (const n of notices) {
      if (!n.deleted) continue;
      out.push({
        key: `notice:${n.id}`,
        id: n.id,
        kind: 'notice',
        title: n.title,
        subtitle: `Notice · ${n.badgeLabel}${n.attachments?.length ? ` · ${n.attachments.length} attachment(s)` : ''}`,
        deletedAt: n.deletedAt || n.updatedAt || n.publishedAt,
        deletedByName: n.deletedByName,
      });
    }
    for (const r of resources) {
      if (!r.deleted) continue;
      out.push({
        key: `resource:${r.id}`,
        id: r.id,
        kind: 'resource',
        title: r.title,
        subtitle: `Resource · ${r.fileType} · ${r.sizeLabel}`,
        deletedAt: r.deletedAt || r.uploadedAt,
        deletedByName: r.deletedByName,
        driveFileId: r.driveFileId,
        sizeLabel: r.sizeLabel,
      });
    }
    for (const it of hubItems) {
      if (!it.deleted) continue;
      out.push({
        key: `hubItem:${it.id}`,
        id: it.id,
        kind: 'hubItem',
        title: it.title,
        subtitle: `${it.kind} · ${it.fileType} · ${it.sizeLabel}`,
        deletedAt: it.deletedAt || it.createdAt,
        deletedByName: it.deletedByName,
        driveFileId: it.driveFileId,
        sizeLabel: it.sizeLabel,
      });
    }
    for (const pg of pages) {
      // Unpublished pages can be restored/deleted from here when drafted
      if (pg.published) continue;
      out.push({
        key: `page:${pg.id}`,
        id: pg.id,
        kind: 'page',
        title: pg.title,
        subtitle: `Draft Page · /page/${pg.slug}`,
        deletedAt: pg.updatedAt || pg.createdAt,
      });
    }
    return out.sort(
      (a, b) => new Date(b.deletedAt || 0).getTime() - new Date(a.deletedAt || 0).getTime()
    );
  }, [notices, resources, hubItems, pages]);

  const visibleEntries = useMemo(
    () => (filter === 'all' ? allEntries : allEntries.filter((e) => e.kind === filter)),
    [allEntries, filter]
  );

  const storage = useMemo(
    () => computeStorageAnalytics({ notices, resources, hubItems, fallbackLimitMb: storageLimitMb }),
    [notices, resources, hubItems, storageLimitMb]
  );

  if (!isAdmin) {
    return (
      <section className="hub-card p-10 text-center max-w-xl mx-auto">
        <ShieldAlert className="w-10 h-10 mx-auto text-[var(--hub-amber)] mb-3" />
        <h1 className="text-[1.125rem] font-bold text-[var(--hub-text)]">Admin Access Required</h1>
        <p className="text-[0.8438rem] text-[var(--hub-text-muted)] mt-1">
          Only Admin accounts can inspect, restore, or permanently purge Trash items.
        </p>
      </section>
    );
  }

  const toggleKey = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleAllVisible = () => {
    if (selected.size === visibleEntries.length && visibleEntries.length > 0) {
      setSelected(new Set());
    } else {
      setSelected(new Set(visibleEntries.map((e) => e.key)));
    }
  };

  const selectedList = visibleEntries
    .filter((e) => selected.has(e.key))
    .map((e) => ({ kind: e.kind, id: e.id }));

  return (
    <section className="hub-card p-4 sm:p-5 space-y-4 max-w-5xl mx-auto w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <DuotoneTrashIcon className="w-8 h-8 shrink-0" />
          <div>
            <h1 className="text-[1.1875rem] font-bold text-[var(--hub-text)]">
              Trash &amp; Recovery Center
            </h1>
            <p className="text-[0.7813rem] text-[var(--hub-text-muted)]">
              Restore deleted notices, resources, uploads &amp; drafts — or permanently delete them
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-[0.75rem] font-semibold text-[var(--hub-text-muted)]">
            <span>Auto-purge:</span>
            <select
              value={retentionDays}
              onChange={(e) => onUpdateRetentionDays(Number(e.target.value))}
              className="glass-input px-2.5 py-1 rounded-full text-[0.75rem] font-bold text-[var(--hub-text)]"
            >
              {[7, 14, 30, 60, 90].map((d) => (
                <option key={d} value={d}>
                  {d} days
                </option>
              ))}
            </select>
          </label>
          {allEntries.length > 0 && (
            <RippleButton
              onClick={onEmptyTrash}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--hub-red-soft)] text-[var(--hub-red)] text-[0.7813rem] font-semibold hover:brightness-95"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Empty Trash</span>
            </RippleButton>
          )}
        </div>
      </div>

      {/* Storage Breakdown Banner */}
      <div className="rounded-[14px] p-3.5 bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] flex flex-wrap items-center justify-between gap-3 text-[0.8125rem]">
        <div className="flex flex-wrap items-center gap-4 tabular-nums">
          <span>
            Active Storage: <strong className="text-[var(--hub-text)]">{formatBytes(storage.activeUsedBytes)}</strong>
          </span>
          <span>
            Trash Storage: <strong className="text-[var(--hub-red)]">{formatBytes(storage.trashUsedBytes)}</strong>
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[0.75rem] text-[var(--hub-text-muted)]">
          <Info className="w-3.5 h-3.5 shrink-0" />
          Moving items to Trash keeps Google Drive files intact until permanent deletion.
        </span>
      </div>

      {/* Filter & Bulk Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'notice', label: 'Notices' },
              { id: 'resource', label: 'Resources' },
              { id: 'hubItem', label: 'Uploads' },
              { id: 'page', label: 'Draft Pages' },
            ] as Array<{ id: 'all' | TrashKind; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFilter(f.id);
                setSelected(new Set());
              }}
              className={`cursor-pointer px-3 py-1 rounded-full text-[0.75rem] font-semibold transition-colors ${
                filter === f.id
                  ? 'bg-[var(--hub-accent)] text-white'
                  : 'bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] border border-[var(--hub-border)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {visibleEntries.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleAllVisible}
              className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)]"
            >
              {selected.size === visibleEntries.length ? (
                <CheckSquare className="w-3.5 h-3.5 text-[var(--hub-accent)]" />
              ) : (
                <Square className="w-3.5 h-3.5" />
              )}
              <span>Select All</span>
            </button>
            {selectedList.length > 0 && (
              <>
                <RippleButton
                  onClick={() => {
                    void onRestoreSelected(selectedList).then(() => setSelected(new Set()));
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-green-soft)] text-[var(--hub-green)]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore ({selectedList.length})</span>
                </RippleButton>
                <RippleButton
                  onClick={() => {
                    onDeleteSelectedPermanently(selectedList);
                    setSelected(new Set());
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-red-soft)] text-[var(--hub-red)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete ({selectedList.length})</span>
                </RippleButton>
              </>
            )}
          </div>
        )}
      </div>

      {/* Trash List */}
      {visibleEntries.length === 0 ? (
        <div className="py-12 text-center">
          <DuotoneTrashIcon className="w-10 h-10 mx-auto opacity-45 mb-2" />
          <p className="text-[0.9375rem] font-semibold text-[var(--hub-text)]">Trash is empty</p>
          <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-1">
            Deleted items are held safely here for {retentionDays} days before auto-purge.
          </p>
        </div>
      ) : (
        <div className="rounded-[16px] border border-[var(--hub-border)] overflow-hidden divide-y divide-[var(--hub-border-subtle)]">
          {visibleEntries.map((entry) => {
            const isChecked = selected.has(entry.key);
            return (
              <div
                key={entry.key}
                className="p-3.5 bg-[var(--hub-surface-strong)] flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => toggleKey(entry.key)}
                    aria-label={`Select ${entry.title}`}
                    className="cursor-pointer text-[var(--hub-text-muted)] hover:text-[var(--hub-accent)] shrink-0"
                  >
                    {isChecked ? (
                      <CheckSquare className="w-4.5 h-4.5 text-[var(--hub-accent)]" />
                    ) : (
                      <Square className="w-4.5 h-4.5" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <div className="text-[0.875rem] font-bold text-[var(--hub-text)] truncate">
                      {entry.title}
                    </div>
                    <div className="text-[0.75rem] text-[var(--hub-text-muted)] capitalize">
                      {entry.subtitle}
                      {entry.deletedByName ? ` · by ${entry.deletedByName}` : ''}
                      {entry.deletedAt ? ` · ${formatShortDate(entry.deletedAt)}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <RippleButton
                    onClick={() => void onRestoreSelected([{ kind: entry.kind, id: entry.id }])}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-green-soft)] text-[var(--hub-green)] hover:brightness-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </RippleButton>
                  <RippleButton
                    onClick={() => onDeleteSelectedPermanently([{ kind: entry.kind, id: entry.id }])}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-red-soft)] text-[var(--hub-red)] hover:brightness-95"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </RippleButton>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

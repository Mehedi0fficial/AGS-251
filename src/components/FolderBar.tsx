import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  FolderPlus,
  Lock,
  LockOpen,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import type { CustomTabDef, PastelTone } from '../types';
import { generateFolderSalt, hashFolderPassword } from '../utils/hubLogic';

const TONE_CYCLE: PastelTone[] = ['blue', 'green', 'amber', 'purple', 'red'];

const FOLDER_TONE_ICON: Record<PastelTone, string> = {
  blue: 'text-blue-500',
  green: 'text-emerald-500',
  amber: 'text-amber-500',
  purple: 'text-violet-500',
  red: 'text-rose-500',
};

const FOLDER_TONE_DOT: Record<PastelTone, string> = {
  blue: 'bg-blue-500',
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  purple: 'bg-violet-500',
  red: 'bg-rose-500',
};

export function createFolderId(label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24);
  return `fld-${slug || 'folder'}-${Date.now().toString(36).slice(-4)}`;
}

export function matchesFolderFilter(
  itemFolderName: string | undefined,
  activeFolder: string,
  folders: CustomTabDef[]
): boolean {
  if (!activeFolder || activeFolder === 'all') return true;
  const clean = (itemFolderName || '').trim().toLowerCase();
  if (activeFolder === '__unfiled__') {
    if (!clean) return true;
    return !folders.some((f) => f.label.trim().toLowerCase() === clean);
  }
  const target = folders.find((f) => f.id === activeFolder);
  if (!target) return true;
  return clean === target.label.trim().toLowerCase();
}

export function computeFolderCounts(
  items: Array<{ folderName?: string }>,
  folders: CustomTabDef[]
): { counts: Record<string, number>; unfiledCount: number } {
  const counts: Record<string, number> = {};
  const labelToId = new Map<string, string>();
  for (const f of folders) {
    counts[f.id] = 0;
    labelToId.set(f.label.trim().toLowerCase(), f.id);
  }
  let unfiledCount = 0;
  for (const it of items) {
    const clean = (it.folderName || '').trim().toLowerCase();
    const matchedId = clean ? labelToId.get(clean) : undefined;
    if (matchedId) {
      counts[matchedId] = (counts[matchedId] || 0) + 1;
    } else {
      unfiledCount += 1;
    }
  }
  return { counts, unfiledCount };
}

interface FolderBarProps {
  folders: CustomTabDef[];
  activeFolderId: string;
  items: Array<{ folderName?: string }>;
  onSelectFolder: (folderId: string) => void;
  onUpdateFolders: (next: CustomTabDef[]) => void;
  onFolderDeleted?: (folderLabel: string) => void;
  onFolderCreated?: (folder: CustomTabDef) => void;
  onRequestDeleteProtectedFolder?: (folder: CustomTabDef) => void;
  onToast?: (msg: string) => void;
  label?: string;
  className?: string;
  enablePasswordProtection?: boolean;
  unlockedFolderIds?: Set<string>;
  currentUserUid?: string;
  isAdmin?: boolean;
}

export const FolderBar: React.FC<FolderBarProps> = ({
  folders,
  activeFolderId,
  items,
  onSelectFolder,
  onUpdateFolders,
  onFolderDeleted,
  onFolderCreated,
  onRequestDeleteProtectedFolder,
  onToast,
  label = 'Folders',
  className = '',
  enablePasswordProtection = false,
  unlockedFolderIds,
  currentUserUid,
  isAdmin = false,
}) => {
  const [adding, setAdding] = useState(false);
  const [managing, setManaging] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftTone, setDraftTone] = useState<PastelTone>('amber');
  const [protectEnabled, setProtectEnabled] = useState(false);
  const [draftPassword, setDraftPassword] = useState('');
  const [draftConfirmPassword, setDraftConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  const { counts, unfiledCount } = computeFolderCounts(items, folders);

  const resetCreateModal = () => {
    setAdding(false);
    setDraftName('');
    setProtectEnabled(false);
    setDraftPassword('');
    setDraftConfirmPassword('');
    setShowPassword(false);
    setCreateError('');
    setCreating(false);
  };

  const handleCreate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setCreateError('');
    const clean = draftName.trim().slice(0, 40);
    if (!clean) {
      setCreateError('Please enter a folder name.');
      return;
    }
    const dup = folders.find((f) => f.label.trim().toLowerCase() === clean.toLowerCase());
    if (dup) {
      if (enablePasswordProtection && protectEnabled) {
        setCreateError(`A folder named "${dup.label}" already exists.`);
        return;
      }
      onSelectFolder(dup.id);
      resetCreateModal();
      onToast?.(`Opened existing folder "${dup.label}".`);
      return;
    }

    if (enablePasswordProtection && protectEnabled) {
      if (!/^\d{4,8}$/.test(draftPassword)) {
        setCreateError('PIN must be 4 to 8 digits (numbers only).');
        return;
      }
      if (draftPassword !== draftConfirmPassword) {
        setCreateError('PINs do not match.');
        return;
      }
    }

    setCreating(true);
    try {
      let created: CustomTabDef = {
        id: createFolderId(clean),
        label: clean,
        tone: draftTone,
      };
      if (enablePasswordProtection && protectEnabled) {
        const salt = generateFolderSalt();
        const hash = await hashFolderPassword(draftPassword, salt);
        created = {
          ...created,
          isProtected: true,
          passwordSalt: salt,
          passwordHash: hash,
          ...(currentUserUid ? { createdByUid: currentUserUid } : {}),
        };
      }
      onUpdateFolders([...folders, created]);
      onFolderCreated?.(created);
      onSelectFolder(created.isProtected ? 'all' : created.id);
      setDraftTone(TONE_CYCLE[(folders.length + 1) % TONE_CYCLE.length]);
      resetCreateModal();
      onToast?.(
        created.isProtected
          ? `Created locked PIN folder "${clean}". Click it and enter your PIN to open.`
          : `Created folder "${clean}".`
      );
    } catch {
      setCreateError('Could not create folder. Please try again.');
      setCreating(false);
    }
  };

  const handleDelete = (folder: CustomTabDef) => {
    const isLocked = Boolean(folder.isProtected && !unlockedFolderIds?.has(folder.id));
    if (isLocked && !isAdmin && onRequestDeleteProtectedFolder) {
      onRequestDeleteProtectedFolder(folder);
      return;
    }
    const next = folders.filter((f) => f.id !== folder.id);
    onUpdateFolders(next);
    if (activeFolderId === folder.id) onSelectFolder('all');
    onFolderDeleted?.(folder.label);
    onToast?.(`Deleted folder "${folder.label}" (files kept unfiled).`);
  };

  const moveFolder = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= folders.length) return;
    const next = [...folders];
    const [moved] = next.splice(idx, 1);
    next.splice(nextIdx, 0, moved);
    onUpdateFolders(next);
  };

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      <span className="text-[0.6875rem] font-bold uppercase tracking-wider text-[var(--hub-text-muted)] mr-1 inline-flex items-center gap-1 shrink-0">
        <Folder className="w-3 h-3" />
        <span>{label}</span>
      </span>

      {/* All Pill */}
      <button
        type="button"
        onClick={() => onSelectFolder('all')}
        className={`cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[9px] text-[0.75rem] font-semibold border transition-colors whitespace-nowrap ${
          activeFolderId === 'all'
            ? 'bg-[var(--hub-accent)] border-[var(--hub-accent)] text-white'
            : 'bg-[var(--hub-surface-soft)] border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] hover:border-[var(--hub-accent)]/40'
        }`}
      >
        <span>All</span>
        <span className={`tabular-nums text-[0.6875rem] ${activeFolderId === 'all' ? 'text-white/85' : 'opacity-75'}`}>
          {items.length}
        </span>
      </button>

      {/* Folder Pills */}
      {folders.map((folder, idx) => {
        const isActive = activeFolderId === folder.id;
        const count = counts[folder.id] || 0;
        const tone = folder.tone || TONE_CYCLE[idx % TONE_CYCLE.length];

        const isProtected = Boolean(folder.isProtected);
        const isUnlocked = Boolean(isProtected && unlockedFolderIds?.has(folder.id));

        if (managing) {
          return (
            <div
              key={folder.id}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[9px] border border-[var(--hub-border)] bg-[var(--hub-surface-strong)] text-[0.75rem]"
            >
              {isProtected ? (
                <Lock className="w-3.5 h-3.5 shrink-0 text-amber-500" />
              ) : (
                <Folder className={`w-3.5 h-3.5 shrink-0 ${FOLDER_TONE_ICON[tone]}`} />
              )}
              <span className="font-semibold text-[var(--hub-text)] max-w-[130px] truncate">
                {folder.label}
              </span>
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => moveFolder(idx, -1)}
                title="Move left"
                className="cursor-pointer p-0.5 rounded text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] disabled:opacity-30"
              >
                <ArrowLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={idx === folders.length - 1}
                onClick={() => moveFolder(idx, 1)}
                title="Move right"
                className="cursor-pointer p-0.5 rounded text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] disabled:opacity-30"
              >
                <ArrowRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleDelete(folder)}
                title={`Delete folder ${folder.label}`}
                className="cursor-pointer p-0.5 rounded text-[var(--hub-red)] hover:bg-[var(--hub-red-soft)]"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          );
        }

        return (
          <button
            key={folder.id}
            type="button"
            onClick={() => onSelectFolder(folder.id)}
            title={
              isProtected
                ? isUnlocked
                  ? `${folder.label} (Unlocked PIN folder)`
                  : `${folder.label} (PIN required)`
                : folder.label
            }
            className={`cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[9px] text-[0.75rem] font-semibold border transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-[var(--hub-accent)] border-[var(--hub-accent)] text-white'
                : 'bg-[var(--hub-surface-strong)] border-[var(--hub-border)] text-[var(--hub-text)] hover:border-[var(--hub-accent)]/45 hover:bg-[var(--hub-surface-soft)]'
            }`}
          >
            {isProtected ? (
              isUnlocked ? (
                <LockOpen className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-emerald-500'}`} />
              ) : (
                <Lock className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-amber-500'}`} />
              )
            ) : isActive ? (
              <FolderOpen className="w-3.5 h-3.5 shrink-0 text-white" />
            ) : (
              <Folder className={`w-3.5 h-3.5 shrink-0 ${FOLDER_TONE_ICON[tone]}`} />
            )}
            <span className="max-w-[140px] truncate">{folder.label}</span>
            <span className={`tabular-nums text-[0.6875rem] ${isActive ? 'text-white/85' : 'text-[var(--hub-text-muted)]'}`}>
              {count}
            </span>
          </button>
        );
      })}

      {/* Unfiled Pill when folders exist */}
      {folders.length > 0 && unfiledCount > 0 && !managing && (
        <button
          type="button"
          onClick={() => onSelectFolder('__unfiled__')}
          className={`cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[9px] text-[0.75rem] font-semibold border transition-colors whitespace-nowrap ${
            activeFolderId === '__unfiled__'
              ? 'bg-[var(--hub-accent)] border-[var(--hub-accent)] text-white'
              : 'bg-[var(--hub-surface-soft)] border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
          }`}
        >
          <span>Unfiled</span>
          <span className={`tabular-nums text-[0.6875rem] ${activeFolderId === '__unfiled__' ? 'text-white/85' : 'opacity-75'}`}>
            {unfiledCount}
          </span>
        </button>
      )}

      {/* New Folder trigger / inline form (or modal when password protection is enabled) */}
      {!adding || enablePasswordProtection ? (
        <button
          type="button"
          onClick={() => {
            setDraftTone(TONE_CYCLE[(folders.length + 2) % TONE_CYCLE.length]);
            setCreateError('');
            setAdding(true);
          }}
          className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-[9px] text-[0.75rem] font-semibold border border-dashed border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-accent)] hover:border-[var(--hub-accent)]/60 transition-colors whitespace-nowrap"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          <span>New Folder</span>
        </button>
      ) : (
        <form onSubmit={(e) => void handleCreate(e)} className="inline-flex items-center gap-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--hub-accent)] bg-[var(--hub-surface-strong)] px-2 py-0.5">
            <button
              type="button"
              title="Change folder color"
              onClick={() => {
                const idx = TONE_CYCLE.indexOf(draftTone);
                setDraftTone(TONE_CYCLE[(idx + 1) % TONE_CYCLE.length]);
              }}
              className={`cursor-pointer w-2.5 h-2.5 rounded-full shrink-0 ${FOLDER_TONE_DOT[draftTone]}`}
            />
            <input
              type="text"
              autoFocus
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Folder name..."
              maxLength={40}
              className="w-28 sm:w-36 h-6 bg-transparent text-[0.75rem] font-medium text-[var(--hub-text)] outline-none placeholder:text-[var(--hub-text-muted)]"
            />
          </div>
          <button
            type="submit"
            disabled={!draftName.trim() || creating}
            title="Create folder"
            className="cursor-pointer inline-flex items-center justify-center w-6 h-6 rounded-[8px] bg-[var(--hub-accent)] text-white disabled:opacity-40"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetCreateModal}
            title="Cancel"
            className="cursor-pointer inline-flex items-center justify-center w-6 h-6 rounded-[8px] border border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      )}

      {/* Create Folder Modal (with optional password protection) */}
      {enablePasswordProtection && adding && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => {
            if (!creating) resetCreateModal();
          }}
        >
          <form
            onSubmit={(e) => void handleCreate(e)}
            onClick={(e) => e.stopPropagation()}
            className="glass-popover w-full max-w-[440px] rounded-[18px] p-5 border border-[var(--hub-border)] shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-[12px] bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] inline-flex items-center justify-center shrink-0">
                  <FolderPlus className="w-4.5 h-4.5" />
                </span>
                <div>
                  <h3 className="text-[1rem] font-extrabold text-[var(--hub-text)] leading-tight">
                    Create Event Photo Folder
                  </h3>
                  <p className="text-[0.75rem] text-[var(--hub-text-muted)]">
                    Create a normal folder or lock it immediately with a PIN.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={creating}
                onClick={resetCreateModal}
                aria-label="Close create folder modal"
                className="cursor-pointer w-8 h-8 rounded-[9px] inline-flex items-center justify-center bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">
                Folder Name
              </span>
              <input
                type="text"
                autoFocus
                maxLength={40}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="e.g. Tour Highlights, Private Album"
                className="w-full h-10 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8438rem] text-[var(--hub-text)] outline-none focus:border-[var(--hub-accent)]"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)] block">
                Folder Color
              </span>
              <div className="flex items-center gap-2">
                {TONE_CYCLE.map((t) => {
                  const selected = draftTone === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDraftTone(t)}
                      aria-label={`Set folder color ${t}`}
                      className={`cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center border-2 transition-transform ${
                        selected ? 'border-[var(--hub-text)] scale-110' : 'border-transparent'
                      }`}
                    >
                      <span className={`w-4.5 h-4.5 rounded-full ${FOLDER_TONE_DOT[t]}`} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-[12px] p-3.5 bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                <span className="flex items-center gap-2 min-w-0">
                  <Lock className={`w-4 h-4 shrink-0 ${protectEnabled ? 'text-amber-500' : 'text-[var(--hub-text-muted)]'}`} />
                  <span className="min-w-0">
                    <span className="block text-[0.8438rem] font-bold text-[var(--hub-text)]">
                      Add PIN protection
                    </span>
                    <span className="block text-[0.7188rem] text-[var(--hub-text-muted)]">
                      Starts locked immediately — no need to lock again after creating.
                    </span>
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={protectEnabled}
                  onChange={(e) => {
                    setProtectEnabled(e.target.checked);
                    setCreateError('');
                    if (!e.target.checked) {
                      setDraftPassword('');
                      setDraftConfirmPassword('');
                    }
                  }}
                  className="w-4.5 h-4.5 accent-[var(--hub-accent)] cursor-pointer shrink-0"
                />
              </label>

              {protectEnabled && (
                <div className="space-y-2.5 pt-2 border-t border-[var(--hub-border-subtle)]">
                  <label className="block space-y-1">
                    <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
                      Folder PIN (4–8 digits)
                    </span>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={8}
                        value={draftPassword}
                        onChange={(e) => setDraftPassword(e.target.value.replace(/\D/g, '').slice(0, 8))}
                        placeholder="Enter 4–8 digit PIN"
                        autoComplete="new-password"
                        className="w-full h-9 pl-3 pr-9 rounded-[10px] bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[0.875rem] tabular-nums tracking-[0.18em] text-[var(--hub-text)] outline-none focus:border-[var(--hub-accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide PIN' : 'Show PIN'}
                        className="cursor-pointer w-8 h-9 absolute right-0 top-0 inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
                      Confirm PIN
                    </span>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={8}
                      value={draftConfirmPassword}
                      onChange={(e) => setDraftConfirmPassword(e.target.value.replace(/\D/g, '').slice(0, 8))}
                      placeholder="Re-enter PIN"
                      autoComplete="new-password"
                      className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[0.875rem] tabular-nums tracking-[0.18em] text-[var(--hub-text)] outline-none focus:border-[var(--hub-accent)]"
                    />
                  </label>

                  <p className="text-[0.6875rem] text-[var(--hub-text-muted)] leading-relaxed">
                    Stored as a salted SHA-256 hash. This folder will be locked right away, and you can still create normal folders next to it anytime. Direct Drive links stay accessible to anyone with the exact link.
                  </p>
                </div>
              )}
            </div>

            {createError && (
              <p className="text-[0.7813rem] font-medium text-[var(--hub-red)] bg-[var(--hub-red-soft)] px-3 py-2 rounded-[10px]">
                {createError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={creating}
                onClick={resetCreateModal}
                className="cursor-pointer px-4 py-2 rounded-[10px] text-[0.8125rem] font-semibold border border-[var(--hub-border)] bg-[var(--hub-surface-soft)] text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating || !draftName.trim()}
                className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] text-[0.8125rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)] disabled:opacity-50"
              >
                {protectEnabled ? <Lock className="w-3.5 h-3.5" /> : <FolderPlus className="w-3.5 h-3.5" />}
                <span>{creating ? 'Creating…' : protectEnabled ? 'Create Locked Folder' : 'Create Folder'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manage toggle */}
      {folders.length > 0 && (
        <button
          type="button"
          onClick={() => setManaging((v) => !v)}
          className={`cursor-pointer inline-flex items-center gap-1 px-2 py-1 rounded-[9px] text-[0.7188rem] font-semibold border transition-colors whitespace-nowrap ${
            managing
              ? 'bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] border-[var(--hub-accent)]/40'
              : 'border-transparent text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-surface-soft)]'
          }`}
          title={managing ? 'Done editing folders' : 'Reorder or delete folders'}
        >
          {managing ? <Check className="w-3 h-3" /> : <Settings2 className="w-3 h-3" />}
          <span>{managing ? 'Done' : 'Edit'}</span>
        </button>
      )}
    </div>
  );
};

interface MoveToFolderButtonProps {
  currentFolder?: string;
  folders: CustomTabDef[];
  onMove: (folderLabel: string | undefined) => void;
  onCreateAndMove: (folderLabel: string) => void;
  className?: string;
}

export const MoveToFolderButton: React.FC<MoveToFolderButtonProps> = ({
  currentFolder,
  folders,
  onMove,
  onCreateAndMove,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim().slice(0, 40);
    if (!clean) return;
    onCreateAndMove(clean);
    setNewName('');
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={currentFolder ? `Folder: ${currentFolder} (click to move)` : 'Move to folder'}
        aria-label="Move to folder"
        className={`cursor-pointer w-8 h-8 rounded-[8px] inline-flex items-center justify-center border transition-colors ${
          currentFolder
            ? 'bg-[var(--hub-amber-soft)] border-[var(--hub-amber)]/35 text-[var(--hub-amber)]'
            : 'bg-[var(--hub-surface-soft)] border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-accent)] hover:border-[var(--hub-accent)]/45'
        } ${className}`}
      >
        <Folder className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 z-40 w-52 glass-popover rounded-[12px] p-1.5 border border-[var(--hub-border)] shadow-lg space-y-1">
          <div className="px-2 py-1 text-[0.6875rem] font-bold uppercase tracking-wider text-[var(--hub-text-muted)]">
            Move to folder
          </div>
          <button
            type="button"
            onClick={() => {
              onMove(undefined);
              setOpen(false);
            }}
            className={`cursor-pointer w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[8px] text-[0.75rem] font-medium text-left hover:bg-[var(--hub-hover-tint)] ${
              !currentFolder ? 'text-[var(--hub-accent)] font-semibold' : 'text-[var(--hub-text-muted)]'
            }`}
          >
            <span>No folder (Unfiled)</span>
            {!currentFolder && <Check className="w-3.5 h-3.5 shrink-0" />}
          </button>

          {folders.length > 0 && (
            <div className="max-h-40 overflow-y-auto space-y-0.5 border-t border-[var(--hub-border-subtle)] pt-1">
              {folders.map((f, idx) => {
                const selected = (currentFolder || '').trim().toLowerCase() === f.label.trim().toLowerCase();
                const tone = f.tone || TONE_CYCLE[idx % TONE_CYCLE.length];
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      onMove(f.label);
                      setOpen(false);
                    }}
                    className={`cursor-pointer w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[8px] text-[0.75rem] font-medium text-left hover:bg-[var(--hub-hover-tint)] ${
                      selected ? 'bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] font-semibold' : 'text-[var(--hub-text)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <Folder className={`w-3.5 h-3.5 shrink-0 ${FOLDER_TONE_ICON[tone]}`} />
                      <span className="truncate">{f.label}</span>
                    </span>
                    {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          <form onSubmit={handleCreate} className="pt-1 border-t border-[var(--hub-border-subtle)] flex items-center gap-1">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New folder..."
              maxLength={40}
              className="flex-1 min-w-0 h-7 px-2 rounded-[7px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.7188rem] text-[var(--hub-text)] outline-none focus:border-[var(--hub-accent)]"
            />
            <button
              type="submit"
              disabled={!newName.trim()}
              title="Create & move"
              className="cursor-pointer h-7 px-2 rounded-[7px] bg-[var(--hub-accent)] text-white text-[0.6875rem] font-semibold disabled:opacity-40 shrink-0"
            >
              Add
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

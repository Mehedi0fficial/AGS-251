import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  Cloud,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  File as FileIcon,
  FileText,
  Folder,
  HardDrive,
  Image as ImageIcon,
  Lock,
  LockOpen,
  Mail,
  Search,
  Trash2,
  Upload,
  User,
  Video,
  X,
} from 'lucide-react';
import type { ContributorProfileTarget, CustomTabDef, HubItem, NoticeAttachment, UserRole } from '../types';
import { formatShortDate, inferFileType, verifyFolderPassword } from '../utils/hubLogic';
import { computeSectionFileStats } from '../utils/fileHash';
import { buildDriveDownloadUrl, buildDriveThumbnailUrl } from '../utils/googleDrive';
import { RippleButton } from './Ripple';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  FolderBar,
  MoveToFolderButton,
  createFolderId,
  matchesFolderFilter,
} from './FolderBar';

interface EventPhotosViewProps {
  role: UserRole;
  isRealAdmin: boolean;
  authUser: { uid: string; email: string | null; displayName: string | null } | null;
  items: HubItem[];
  currentSemesterId: string;
  driveConnected?: boolean;
  maxDriveFileMb?: number;
  folders?: CustomTabDef[];
  onUpdateFolders?: (next: CustomTabDef[]) => void;
  onSignIn?: () => Promise<void>;
  onConnectDrive?: () => Promise<void>;
  onUploadDriveFile?: (file: File, onProgress: (pct: number) => void) => Promise<NoticeAttachment>;
  onStartBackgroundUploads?: (payload: {
    files: File[];
    eventName: string;
    caption: string;
    folderName?: string;
    semesterId: string;
    onPhotoUploaded?: (id: string) => void;
  }) => void;
  onCreateItem: (item: Omit<HubItem, 'id' | 'createdAt'>) => Promise<HubItem | void>;
  onUpdateItem?: (item: HubItem) => Promise<void> | void;
  onDeleteItem: (item: HubItem) => void;
  onDownloadItem?: (item: HubItem) => void;
  onOpenUserProfile?: (target: ContributorProfileTarget) => void;
  onToast: (msg: string) => void;
}

export function EventPhotosView({
  role,
  isRealAdmin,
  authUser,
  items,
  currentSemesterId,
  driveConnected = false,
  maxDriveFileMb = 150,
  folders = [],
  onUpdateFolders,
  onSignIn,
  onConnectDrive,
  onUploadDriveFile,
  onStartBackgroundUploads,
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
  onDownloadItem,
  onOpenUserProfile,
  onToast,
}: EventPhotosViewProps) {
  const isAdmin = role === 'admin';
  const [scopeFilter, setScopeFilter] = useState<'all' | 'mine'>('all');
  const [eventFilter, setEventFilter] = useState<string>('all');
  const [activeFolderId, setActiveFolderId] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [lightbox, setLightbox] = useState<HubItem | null>(null);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});
  const [recentUploadIds, setRecentUploadIds] = useState<string[]>([]);

  // Upload state
  const [eventName, setEventName] = useState('');
  const [caption, setCaption] = useState('');
  const [uploadFolder, setUploadFolder] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Vault PIN state: strictly in-memory for the single currently open folder.
  // Leaving the folder, switching tabs, or reloading always re-locks it automatically.
  const [unlockedFolderId, setUnlockedFolderId] = useState<string | null>(null);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockShowPassword, setUnlockShowPassword] = useState(false);
  const [unlockError, setUnlockError] = useState('');
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [removePinFolder, setRemovePinFolder] = useState<CustomTabDef | null>(null);
  const [deleteAuthFolder, setDeleteAuthFolder] = useState<CustomTabDef | null>(null);
  const [deleteAuthPassword, setDeleteAuthPassword] = useState('');
  const [deleteAuthError, setDeleteAuthError] = useState('');
  const [deleteAuthBusy, setDeleteAuthBusy] = useState(false);

  // Immediately re-lock whenever user leaves the folder or unmounts the page
  useEffect(() => {
    setUnlockPassword('');
    setUnlockError('');
    setUnlockShowPassword(false);
    setUnlockedFolderId((prev) => (prev && prev !== activeFolderId ? null : prev));
  }, [activeFolderId]);

  useEffect(() => {
    return () => {
      setUnlockedFolderId(null);
    };
  }, []);

  const unlockedSet = useMemo(
    () => (unlockedFolderId && unlockedFolderId === activeFolderId ? new Set([unlockedFolderId]) : new Set<string>()),
    [unlockedFolderId, activeFolderId]
  );

  const unlockFolderSession = (folderId: string) => {
    setUnlockedFolderId(folderId);
  };

  const lockFolderSession = (_folderId?: string) => {
    setUnlockedFolderId(null);
    setUnlockPassword('');
    setUnlockError('');
  };

  const handleSelectFolderSafe = (nextId: string) => {
    if (nextId !== activeFolderId) {
      setUnlockedFolderId(null);
    }
    setActiveFolderId(nextId);
  };

  const canRemoveFolderPin = (folder: CustomTabDef): boolean => {
    if (!folder.isProtected) return false;
    if (isRealAdmin) return true;
    return Boolean(authUser?.uid && folder.createdByUid && folder.createdByUid === authUser.uid);
  };

  const handleConfirmRemovePin = () => {
    if (!removePinFolder || !onUpdateFolders) return;
    const next = folders.map((f) => {
      if (f.id !== removePinFolder.id) return f;
      const { isProtected: _p, passwordSalt: _s, passwordHash: _h, createdByUid: _c, ...rest } = f;
      return { ...rest, isProtected: false };
    });
    onUpdateFolders(next);
    setUnlockedFolderId(null);
    onToast(`Removed PIN from "${removePinFolder.label}". It is now unlocked for everyone.`);
    setRemovePinFolder(null);
  };

  const isImageItem = (p: HubItem): boolean => {
    if (p.mimeType?.startsWith('image/')) return true;
    if (p.fileType === 'IMG') return true;
    if (p.fileName && inferFileType(p.fileName) === 'IMG') return true;
    return false;
  };

  const getFileExtLabel = (p: HubItem): string => {
    const raw = (p.fileName || p.title || '').trim();
    const dot = raw.lastIndexOf('.');
    if (dot >= 0 && dot < raw.length - 1) {
      return raw.slice(dot + 1).toUpperCase().slice(0, 6);
    }
    return p.fileType || 'FILE';
  };

  const activeFolderObj = useMemo(
    () =>
      activeFolderId !== 'all' && activeFolderId !== '__unfiled__'
        ? folders.find((f) => f.id === activeFolderId) || null
        : null,
    [activeFolderId, folders]
  );

  const activeFolderLabel = activeFolderObj?.label;
  const activeLockedFolder =
    activeFolderObj && activeFolderObj.isProtected && !unlockedSet.has(activeFolderObj.id)
      ? activeFolderObj
      : null;

  const lockedFolders = useMemo(
    () => folders.filter((f) => f.isProtected && !unlockedSet.has(f.id)),
    [folders, unlockedSet]
  );

  const lockedFolderLabels = useMemo(
    () => new Set(lockedFolders.map((f) => f.label.trim().toLowerCase())),
    [lockedFolders]
  );

  const accessibleFolders = useMemo(
    () => folders.filter((f) => !f.isProtected || unlockedSet.has(f.id)),
    [folders, unlockedSet]
  );

  const photos = useMemo(
    () =>
      items
        .filter((it) => !it.deleted && it.kind === 'photo')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [items]
  );

  const visiblePhotos = useMemo(
    () =>
      photos.filter((p) => {
        const fname = (p.folderName || '').trim().toLowerCase();
        return !fname || !lockedFolderLabels.has(fname);
      }),
    [photos, lockedFolderLabels]
  );

  const activeLockedPhotoCount = useMemo(() => {
    if (!activeLockedFolder) return 0;
    const target = activeLockedFolder.label.trim().toLowerCase();
    return photos.filter((p) => (p.folderName || '').trim().toLowerCase() === target).length;
  }, [activeLockedFolder, photos]);

  const sectionStats = useMemo(() => computeSectionFileStats(visiblePhotos), [visiblePhotos]);

  const isMyUpload = (p: HubItem) => {
    if (!authUser) return false;
    if (p.uploaderUid && p.uploaderUid === authUser.uid) return true;
    if (
      authUser.email &&
      p.uploaderEmail &&
      p.uploaderEmail.toLowerCase() === authUser.email.toLowerCase()
    ) {
      return true;
    }
    return false;
  };

  const myPhotosCount = useMemo(
    () => (authUser ? visiblePhotos.filter((p) => isMyUpload(p)).length : 0),
    [visiblePhotos, authUser]
  );

  const recentUploads = useMemo(
    () => visiblePhotos.filter((p) => recentUploadIds.includes(p.id)),
    [visiblePhotos, recentUploadIds]
  );

  const eventNames = useMemo(() => {
    const set = new Set<string>();
    for (const p of visiblePhotos) {
      if (p.eventName?.trim()) set.add(p.eventName.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [visiblePhotos]);

  const filtered = useMemo(() => {
    if (activeLockedFolder) return [];
    const q = query.trim().toLowerCase();
    return visiblePhotos.filter((p) => {
      if (scopeFilter === 'mine' && !isMyUpload(p)) return false;
      if (eventFilter !== 'all' && (p.eventName || '').trim() !== eventFilter) return false;
      if (!matchesFolderFilter(p.folderName, activeFolderId, folders)) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        (p.eventName || '').toLowerCase().includes(q) ||
        (p.folderName || '').toLowerCase().includes(q) ||
        p.uploaderName.toLowerCase().includes(q) ||
        (p.uploaderEmail || '').toLowerCase().includes(q)
      );
    });
  }, [visiblePhotos, activeLockedFolder, scopeFilter, eventFilter, activeFolderId, folders, query, authUser]);

  const handleMoveToFolder = (p: HubItem, folderLabel: string | undefined) => {
    if (!onUpdateItem) return;
    if (folderLabel && lockedFolderLabels.has(folderLabel.trim().toLowerCase())) {
      onToast('Unlock that PIN-protected folder first to move photos into it.');
      return;
    }
    void onUpdateItem({ ...p, folderName: folderLabel });
    onToast(folderLabel ? `Moved "${p.title}" to "${folderLabel}".` : `Removed "${p.title}" from folder.`);
  };

  const handleCreateFolderAndMove = (p: HubItem, folderLabel: string) => {
    const exists = folders.find((f) => f.label.trim().toLowerCase() === folderLabel.toLowerCase());
    if (exists && exists.isProtected && !unlockedSet.has(exists.id)) {
      onToast(`"${exists.label}" is PIN-protected. Unlock it first to move photos into it.`);
      return;
    }
    if (!exists && onUpdateFolders) {
      onUpdateFolders([...folders, { id: createFolderId(folderLabel), label: folderLabel, tone: 'amber' }]);
    }
    handleMoveToFolder(p, exists ? exists.label : folderLabel);
  };

  const handleFolderDeleted = (folderLabel: string) => {
    if (!onUpdateItem) return;
    const low = folderLabel.trim().toLowerCase();
    for (const p of photos) {
      if ((p.folderName || '').trim().toLowerCase() === low) {
        void onUpdateItem({ ...p, folderName: undefined });
      }
    }
  };

  const handleUnlockActiveFolder = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeLockedFolder) return;
    setUnlockError('');
    setUnlockBusy(true);
    try {
      const ok = await verifyFolderPassword(
        unlockPassword,
        activeLockedFolder.passwordSalt,
        activeLockedFolder.passwordHash
      );
      if (!ok) {
        setUnlockError('Incorrect PIN. Please try again.');
        return;
      }
      unlockFolderSession(activeLockedFolder.id);
      setUnlockPassword('');
      onToast(`Unlocked "${activeLockedFolder.label}".`);
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleConfirmDeleteProtectedFolder = async (e: FormEvent) => {
    e.preventDefault();
    if (!deleteAuthFolder || !onUpdateFolders) return;
    setDeleteAuthError('');
    setDeleteAuthBusy(true);
    try {
      const ok = await verifyFolderPassword(
        deleteAuthPassword,
        deleteAuthFolder.passwordSalt,
        deleteAuthFolder.passwordHash
      );
      if (!ok) {
        setDeleteAuthError('Incorrect PIN. Folder was not deleted.');
        return;
      }
      const next = folders.filter((f) => f.id !== deleteAuthFolder.id);
      onUpdateFolders(next);
      if (activeFolderId === deleteAuthFolder.id) setActiveFolderId('all');
      lockFolderSession(deleteAuthFolder.id);
      handleFolderDeleted(deleteAuthFolder.label);
      onToast(`Deleted folder "${deleteAuthFolder.label}" (photos kept unfiled).`);
      setDeleteAuthFolder(null);
      setDeleteAuthPassword('');
    } finally {
      setDeleteAuthBusy(false);
    }
  };

  const handleUploadFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (!fileList.length) return;
    setError('');

    if (!authUser || !driveConnected || !onUploadDriveFile) {
      setError('Sign in with your Google account and connect Google Drive to upload photos from your own email.');
      return;
    }

    const cleanEvent = (eventName.trim() || 'Campus Event').slice(0, 80);
    const targetFolderName =
      uploadFolder && !lockedFolderLabels.has(uploadFolder.trim().toLowerCase())
        ? uploadFolder
        : activeFolderLabel && !lockedFolderLabels.has(activeFolderLabel.trim().toLowerCase())
          ? activeFolderLabel
          : undefined;

    if (onStartBackgroundUploads) {
      const validFiles = fileList.filter((file) => {
        if (file.size > maxDriveFileMb * 1024 * 1024) {
          onToast(`Skipped ${file.name} (exceeds ${maxDriveFileMb} MB limit).`);
          return false;
        }
        return true;
      });
      if (!validFiles.length) {
        setError(`Selected files exceed the ${maxDriveFileMb} MB limit.`);
        return;
      }
      const batchCaption = caption.trim();
      setUploadOpen(false);
      setCaption('');
      setScopeFilter('all');
      setEventFilter(cleanEvent);
      onStartBackgroundUploads({
        files: validFiles,
        eventName: cleanEvent,
        caption: batchCaption,
        folderName: targetFolderName,
        semesterId: currentSemesterId,
        onPhotoUploaded: (id) => {
          setRecentUploadIds((prev) => (prev.includes(id) ? prev : [id, ...prev].slice(0, 12)));
        },
      });
      return;
    }

    setUploading(true);
    let successCount = 0;
    const createdIds: string[] = [];

    try {
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        if (file.size > maxDriveFileMb * 1024 * 1024) {
          setError(`Skipped ${file.name} (exceeds ${maxDriveFileMb} MB limit).`);
          continue;
        }
        setProgressLabel(`Uploading ${i + 1} of ${fileList.length}: ${file.name}`);
        const att = await onUploadDriveFile(file, (pct) => {
          setProgressLabel(`Uploading ${i + 1}/${fileList.length} (${pct}%)`);
        });
        const isImg = file.type.startsWith('image/') || inferFileType(file.name) === 'IMG';
        const inferred = inferFileType(file.name);
        const safeFileType = inferred === 'LINK' ? 'PDF' : inferred;
        const thumb = isImg
          ? att.driveFileId
            ? buildDriveThumbnailUrl(att.driveFileId, 1000)
            : att.url
          : undefined;

        const created = await onCreateItem({
          kind: 'photo',
          semesterId: currentSemesterId,
          title: (caption.trim() || file.name.replace(/\.[^.]+$/, '')).slice(0, 180),
          description: caption.trim().slice(0, 600),
          fileType: safeFileType,
          sizeLabel: att.sizeLabel,
          url: att.url,
          downloadUrl: att.driveFileId ? buildDriveDownloadUrl(att.driveFileId) : att.downloadUrl,
          driveFileId: att.driveFileId,
          ...(thumb ? { thumbnailUrl: thumb } : {}),
          storageProvider: 'drive',
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          eventName: cleanEvent,
          folderName: targetFolderName,
          uploaderName: (authUser.displayName || authUser.email?.split('@')[0] || 'Student').slice(0, 80),
          uploaderEmail: authUser.email || undefined,
          uploaderUid: authUser.uid,
        });
        if (created && typeof created === 'object' && 'id' in created) {
          createdIds.push(created.id);
        }
        successCount += 1;
      }

      if (successCount > 0) {
        if (createdIds.length > 0) {
          setRecentUploadIds((prev) => [...createdIds, ...prev].slice(0, 12));
        }
        onToast(`Shared ${successCount} file${successCount > 1 ? 's' : ''} from your Google Drive!`);
        setUploadOpen(false);
        setCaption('');
        setScopeFilter('all');
        setEventFilter(cleanEvent);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
      setProgressLabel('');
    }
  };

  const canDelete = (_it: HubItem) => isAdmin;

  const downloadPhoto = (it: HubItem) => {
    const target = it.driveFileId ? buildDriveDownloadUrl(it.driveFileId) : it.downloadUrl || it.url;
    const a = document.createElement('a');
    a.href = target;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    onDownloadItem?.(it);
  };

  if (!authUser) {
    return (
      <div className="glass-card rounded-[24px] p-8 sm:p-10 text-center max-w-lg mx-auto space-y-4">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] flex items-center justify-center">
          <Lock className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-[1.1875rem] font-extrabold text-[var(--hub-text)]">
            Event Photos — Members Only
          </h2>
          <p className="text-[0.8438rem] text-[var(--hub-text-muted)] leading-relaxed">
            Uploaded event photos can only be accessed by signed-in users. Sign in with your Google account to view, download, or upload batch albums.
          </p>
        </div>
        {onSignIn && (
          <div className="flex justify-center pt-1">
            <GoogleSignInButton onClick={() => void onSignIn()} label="Sign in with Google" />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="glass-card px-4 py-3.5 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-[var(--hub-accent)] shrink-0" />
            <h2 className="text-[1.125rem] font-extrabold tracking-[-0.02em] text-[var(--hub-text)] truncate">
              Event Photos
            </h2>
          </div>
          <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-0.5">
            Upload from your own Google email — stored in your Drive, downloadable by everyone, and you can delete your uploads anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] text-[0.7188rem] font-semibold tabular-nums">
            <HardDrive className="w-3 h-3" />
            {sectionStats.label}
          </span>
          <RippleButton
            onClick={() => {
              setError('');
              setUploadFolder(!activeLockedFolder && activeFolderLabel ? activeFolderLabel : '');
              setUploadOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-[0.7813rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)]"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Event Photos</span>
          </RippleButton>
        </div>
      </div>

      {/* Recently Uploaded Banner with instant Delete action */}
      {recentUploads.length > 0 && (
        <div className="glass-card p-3.5 border-[1.5px] border-[var(--hub-green)]/40 bg-[var(--hub-green-soft)]/35 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[0.8125rem] font-bold text-[var(--hub-text)]">
              Uploaded just now ({recentUploads.length})
            </span>
            <button
              type="button"
              onClick={() => setRecentUploadIds([])}
              className="cursor-pointer text-[0.75rem] font-semibold text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]"
            >
              Dismiss
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {recentUploads.map((p) => (
              <div
                key={p.id}
                className="inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1 rounded-[10px] bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[0.75rem]"
              >
                <span className="font-semibold text-[var(--hub-text)] max-w-[180px] truncate">
                  {p.title}
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onDeleteItem(p)}
                    className="cursor-pointer inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] bg-[var(--hub-red-soft)] text-[var(--hub-red)] font-semibold hover:brightness-95"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="glass-card p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setScopeFilter('all');
                setEventFilter('all');
              }}
              className={`cursor-pointer shrink-0 px-3 py-1 rounded-[8px] text-[0.75rem] font-semibold whitespace-nowrap ${
                scopeFilter === 'all' && eventFilter === 'all'
                  ? 'bg-[var(--hub-accent)] text-white'
                  : 'bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
              }`}
            >
              All Events ({visiblePhotos.length})
            </button>

            {authUser && (
              <button
                type="button"
                onClick={() => {
                  setScopeFilter(scopeFilter === 'mine' ? 'all' : 'mine');
                  setEventFilter('all');
                }}
                className={`cursor-pointer shrink-0 inline-flex items-center gap-1 px-3 py-1 rounded-[8px] text-[0.75rem] font-semibold whitespace-nowrap ${
                  scopeFilter === 'mine'
                    ? 'bg-[var(--hub-accent)] text-white'
                    : 'bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                }`}
              >
                <User className="w-3 h-3" />
                <span>My Uploads ({myPhotosCount})</span>
              </button>
            )}

            {eventNames.map((ev) => (
              <button
                key={ev}
                type="button"
                onClick={() => {
                  setScopeFilter('all');
                  setEventFilter(ev);
                }}
                className={`cursor-pointer shrink-0 px-3 py-1 rounded-[8px] text-[0.75rem] font-semibold whitespace-nowrap ${
                  scopeFilter === 'all' && eventFilter === ev
                    ? 'bg-[var(--hub-accent)] text-white'
                    : 'bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                }`}
              >
                {ev}
              </button>
            ))}
          </div>

          <div className="relative min-w-[180px] flex-1 max-w-[260px]">
            <Search className="w-3.5 h-3.5 text-[var(--hub-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search event or uploader..."
              className="w-full h-8 pl-8 pr-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
            />
          </div>
        </div>

        {onUpdateFolders && (
          <div className="pt-2 border-t border-[var(--hub-border)] space-y-2">
            <FolderBar
              folders={folders}
              activeFolderId={activeFolderId}
              items={photos}
              onSelectFolder={handleSelectFolderSafe}
              onUpdateFolders={onUpdateFolders}
              onFolderDeleted={handleFolderDeleted}
              onFolderCreated={undefined}
              onRequestDeleteProtectedFolder={(folder) => {
                setDeleteAuthFolder(folder);
                setDeleteAuthPassword('');
                setDeleteAuthError('');
              }}
              onToast={onToast}
              enablePasswordProtection
              unlockedFolderIds={unlockedSet}
              currentUserUid={authUser?.uid}
              isAdmin={isRealAdmin}
            />
            {activeFolderId === 'all' && lockedFolders.length > 0 && (
              <p className="text-[0.7188rem] text-[var(--hub-text-muted)] flex items-center gap-1.5">
                <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                <span>
                  {lockedFolders.length} vault PIN folder{lockedFolders.length > 1 ? 's are' : ' is'} locked — enter the PIN to open; it re-locks automatically when you leave.
                </span>
              </p>
            )}
            {activeFolderObj && activeFolderObj.isProtected && unlockedSet.has(activeFolderObj.id) && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-[10px] bg-emerald-500/10 border border-emerald-500/25 text-[0.75rem]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                  <LockOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>Vault open: &ldquo;{activeFolderObj.label}&rdquo; (auto-locks when you leave)</span>
                </span>
                <div className="flex items-center gap-1.5">
                  {canRemoveFolderPin(activeFolderObj) && (
                    <button
                      type="button"
                      onClick={() => setRemovePinFolder(activeFolderObj)}
                      className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-200 font-semibold hover:bg-amber-500/25"
                    >
                      <LockOpen className="w-3 h-3" />
                      <span>Remove PIN</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => lockFolderSession(activeFolderObj.id)}
                    className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[var(--hub-text)] font-semibold hover:bg-[var(--hub-hover-tint)]"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Lock Now</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Gallery */}
      {activeLockedFolder ? (
        <div className="glass-card p-7 sm:p-9 max-w-md mx-auto w-full text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-[1.0625rem] font-extrabold text-[var(--hub-text)]">
              &ldquo;{activeLockedFolder.label}&rdquo; is PIN Protected
            </h3>
            <p className="text-[0.8125rem] text-[var(--hub-text-muted)] tabular-nums">
              {activeLockedPhotoCount} {activeLockedPhotoCount === 1 ? 'photo' : 'photos'} inside. Enter the folder PIN to view or upload.
            </p>
          </div>
          <form onSubmit={(e) => void handleUnlockActiveFolder(e)} className="space-y-3 text-left">
            <div className="relative">
              <input
                type={unlockShowPassword ? 'text' : 'password'}
                inputMode="numeric"
                autoFocus
                value={unlockPassword}
                onChange={(e) => setUnlockPassword(e.target.value)}
                placeholder="Enter folder PIN"
                autoComplete="current-password"
                className="w-full h-10 pl-3.5 pr-10 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.875rem] tabular-nums tracking-[0.16em] text-[var(--hub-text)] outline-none focus:border-[var(--hub-accent)]"
              />
              <button
                type="button"
                onClick={() => setUnlockShowPassword((v) => !v)}
                aria-label={unlockShowPassword ? 'Hide PIN' : 'Show PIN'}
                className="cursor-pointer w-9 h-10 absolute right-0 top-0 inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]"
              >
                {unlockShowPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {unlockError && (
              <p className="text-[0.7813rem] font-medium text-[var(--hub-red)] bg-[var(--hub-red-soft)] px-3 py-2 rounded-[10px]">
                {unlockError}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <RippleButton
                type="submit"
                disabled={unlockBusy || !unlockPassword}
                className="flex-1 min-w-[140px] py-2 rounded-[10px] text-[0.8125rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)] disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                <LockOpen className="w-3.5 h-3.5" />
                <span>{unlockBusy ? 'Checking…' : 'Unlock Folder'}</span>
              </RippleButton>
              <button
                type="button"
                onClick={() => setActiveFolderId('all')}
                className="cursor-pointer px-3.5 py-2 rounded-[10px] text-[0.8125rem] font-semibold border border-[var(--hub-border)] bg-[var(--hub-surface-soft)] text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)]"
              >
                All Photos
              </button>
            </div>
            {isRealAdmin && (
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => {
                    unlockFolderSession(activeLockedFolder.id);
                    onToast(`Unlocked "${activeLockedFolder.label}" as Admin.`);
                  }}
                  className="cursor-pointer text-[0.75rem] font-semibold text-[var(--hub-text-muted)] hover:text-[var(--hub-accent)] underline underline-offset-2"
                >
                  Unlock as Admin
                </button>
              </div>
            )}
          </form>
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card p-10 text-center">
          <Camera className="w-9 h-9 text-[var(--hub-text-muted)] mx-auto mb-2 opacity-60" />
          <p className="text-[0.9375rem] font-bold text-[var(--hub-text)]">
            {scopeFilter === 'mine' ? 'You have not uploaded any photos yet' : 'No event photos shared yet'}
          </p>
          <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-1">
            {scopeFilter === 'mine'
              ? 'Photos you share from your Google account will appear here so you can manage or delete them.'
              : 'After a tour, lab day, or program, upload photos straight from your Google account so everyone can download them.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 hub-cv-auto">
          {filtered.map((p) => {
            const imgSrc = p.thumbnailUrl || (p.driveFileId ? buildDriveThumbnailUrl(p.driveFileId, 800) : '');
            const broken = brokenIds[p.id];
            const allowDel = canDelete(p);

            return (
              <div
                key={p.id}
                role="button"
                tabIndex={0}
                onClick={() => setLightbox(p)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setLightbox(p);
                  }
                }}
                className="glass-card overflow-hidden cursor-pointer group flex flex-col"
              >
                <div className="relative aspect-[4/3] bg-[var(--hub-surface-soft)] overflow-hidden">
                  {isImageItem(p) && imgSrc && !broken ? (
                    <img
                      src={imgSrc}
                      alt={p.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() => setBrokenIds((prev) => ({ ...prev, [p.id]: true }))}
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-[var(--hub-text-muted)] p-3 text-center gap-1.5">
                      {p.fileType === 'VIDEO' ? (
                        <Video className="w-8 h-8 text-[var(--hub-accent)] opacity-85" />
                      ) : p.fileType === 'PDF' || p.fileType === 'DOCX' || p.fileType === 'PPTX' ? (
                        <FileText className="w-8 h-8 text-[var(--hub-accent)] opacity-85" />
                      ) : isImageItem(p) ? (
                        <ImageIcon className="w-7 h-7 opacity-60" />
                      ) : (
                        <FileIcon className="w-8 h-8 text-[var(--hub-accent)] opacity-85" />
                      )}
                      <span className="px-2 py-0.5 rounded-[6px] bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[0.6563rem] font-bold tracking-wide text-[var(--hub-text)]">
                        {getFileExtLabel(p)}
                      </span>
                    </div>
                  )}

                  <div
                    className="absolute bottom-2 right-2 flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {onUpdateFolders && onUpdateItem && (
                      <MoveToFolderButton
                        currentFolder={p.folderName}
                        folders={accessibleFolders}
                        onMove={(label) => handleMoveToFolder(p, label)}
                        onCreateAndMove={(label) => handleCreateFolderAndMove(p, label)}
                        className="!w-7 !h-7 !bg-black/65 !border-white/20 !text-white hover:!bg-black/85"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => downloadPhoto(p)}
                      title="Download photo"
                      aria-label={`Download ${p.title}`}
                      className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center bg-black/65 text-white hover:bg-black/85"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    {allowDel && (
                      <button
                        type="button"
                        onClick={() => onDeleteItem(p)}
                        title="Delete photo"
                        aria-label={`Delete ${p.title}`}
                        className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center bg-red-600/90 text-white hover:bg-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-2.5 flex-1 flex flex-col justify-between gap-1">
                  <div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      {p.eventName && (
                        <span className="text-[0.6563rem] font-bold uppercase tracking-wide text-[var(--hub-accent)] truncate">
                          {p.eventName}
                        </span>
                      )}
                      {p.folderName && activeFolderId === 'all' && (
                        <span className="inline-flex items-center gap-0.5 text-[0.6563rem] font-semibold text-[var(--hub-text-muted)] shrink-0">
                          <Folder className="w-2.5 h-2.5 text-amber-500" />
                          {p.folderName}
                        </span>
                      )}
                    </div>
                    <p className="text-[0.7813rem] font-semibold text-[var(--hub-text)] truncate">
                      {p.title}
                    </p>
                  </div>
                  <div className="text-[0.6875rem] text-[var(--hub-text-muted)] flex items-center justify-between gap-1">
                    {onOpenUserProfile ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenUserProfile({
                            uid: p.uploaderUid,
                            name: p.uploaderName,
                            email: p.uploaderEmail,
                            role: p.uploaderName === 'Admin' ? 'admin' : 'student',
                            studentId: p.studentId,
                          });
                        }}
                        className="cursor-pointer truncate hover:text-[var(--hub-accent)] hover:underline text-left font-medium"
                      >
                        {p.uploaderName}
                      </button>
                    ) : (
                      <span className="truncate">{p.uploaderName}</span>
                    )}
                    <span className="shrink-0 tabular-nums">{p.sizeLabel}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload Modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
          onClick={() => {
            if (!uploading) setUploadOpen(false);
          }}
        >
          <div
            className="glass-popover w-full max-w-[500px] max-h-[90vh] overflow-y-auto p-5 rounded-[16px] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[1rem] font-extrabold text-[var(--hub-text)]">
                Upload Event Photos
              </h3>
              <button
                type="button"
                disabled={uploading}
                onClick={() => setUploadOpen(false)}
                aria-label="Close modal"
                className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!authUser ? (
              <div className="p-4 rounded-[12px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-center space-y-3">
                <Mail className="w-7 h-7 text-[var(--hub-accent)] mx-auto" />
                <p className="text-[0.875rem] font-bold text-[var(--hub-text)]">
                  Sign in with your Google email
                </p>
                <p className="text-[0.7813rem] text-[var(--hub-text-muted)]">
                  Photos are stored inside your own Google Drive and shared as public download links for the whole batch. You can filter and delete your uploads anytime.
                </p>
                {onSignIn && (
                  <div className="flex justify-center">
                    <GoogleSignInButton onClick={onSignIn} label="Continue with Google" />
                  </div>
                )}
              </div>
            ) : !driveConnected ? (
              <div className="p-4 rounded-[12px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-center space-y-3">
                <Cloud className="w-7 h-7 text-[var(--hub-accent)] mx-auto" />
                <p className="text-[0.875rem] font-bold text-[var(--hub-text)]">
                  Connect Google Drive ({authUser.email})
                </p>
                <p className="text-[0.7813rem] text-[var(--hub-text-muted)]">
                  Allow access to create & delete only the photos you upload from this app.
                </p>
                {onConnectDrive && (
                  <RippleButton
                    onClick={onConnectDrive}
                    className="px-4 py-2 rounded-[10px] text-[0.8125rem] font-semibold bg-[var(--hub-accent)] text-white"
                  >
                    Connect My Google Drive
                  </RippleButton>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="px-3 py-2 rounded-[10px] bg-[var(--hub-green-soft)] text-[var(--hub-green)] text-[0.75rem] font-semibold flex items-center gap-2">
                  <Cloud className="w-4 h-4 shrink-0" />
                  <span className="truncate">Uploading to your Drive: {authUser.email}</span>
                </div>

                <label className="block">
                  <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">
                    Event Name
                  </span>
                  <input
                    type="text"
                    value={eventName}
                    onChange={(e) => setEventName(e.target.value)}
                    placeholder="e.g. Field Trip 2026, Freshers Reception, Lab Day"
                    className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                  />
                </label>

                <label className="block">
                  <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">
                    Caption (optional, applied to batch)
                  </span>
                  <input
                    type="text"
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="e.g. Group photo in front of greenhouse"
                    className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                  />
                </label>

                {folders.length > 0 && (
                  <label className="block">
                    <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">
                      Folder (optional)
                    </span>
                    <select
                      value={uploadFolder}
                      onChange={(e) => setUploadFolder(e.target.value)}
                      className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                    >
                      <option value="">No folder (Unfiled)</option>
                      {folders.map((f) => {
                        const isLocked = Boolean(f.isProtected && !unlockedSet.has(f.id));
                        return (
                          <option key={f.id} value={f.label} disabled={isLocked}>
                            {f.label}
                            {isLocked ? ' (Locked — unlock first)' : f.isProtected ? ' (Protected)' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                )}

                <p className="text-[0.7188rem] text-[var(--hub-text-muted)]">
                  All file types supported (photos, videos, PDFs, ZIPs, docs, and more). Uploads continue in the background even if you leave this page.
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  onChange={handleUploadFiles}
                  className="hidden"
                />

                <RippleButton
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-2.5 rounded-[10px] text-[0.8438rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)] disabled:opacity-60 inline-flex items-center justify-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  <span>{uploading ? progressLabel || 'Uploading...' : 'Select Photos or Files'}</span>
                </RippleButton>
              </div>
            )}

            {error && (
              <p className="text-[0.7813rem] font-medium text-[var(--hub-red)] bg-[var(--hub-red-soft)] px-3 py-2 rounded-[10px]">
                {error}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
          onClick={() => setLightbox(null)}
        >
          <div
            className="glass-popover w-full max-w-[820px] max-h-[92vh] overflow-hidden rounded-[16px] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[var(--hub-border-subtle)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                {lightbox.eventName && (
                  <span className="text-[0.6875rem] font-bold uppercase tracking-wide text-[var(--hub-accent)] block">
                    {lightbox.eventName}
                  </span>
                )}
                <h3 className="text-[0.9375rem] font-extrabold text-[var(--hub-text)] truncate">
                  {lightbox.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Close photo preview"
                className="cursor-pointer w-8 h-8 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-surface-soft)] text-[var(--hub-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-[260px] max-h-[62vh] bg-black/90 flex items-center justify-center overflow-hidden">
              {isImageItem(lightbox) && !brokenIds[lightbox.id] && (lightbox.thumbnailUrl || lightbox.driveFileId) ? (
                <img
                  src={
                    lightbox.driveFileId
                      ? buildDriveThumbnailUrl(lightbox.driveFileId, 1600)
                      : lightbox.thumbnailUrl
                  }
                  alt={lightbox.title}
                  referrerPolicy="no-referrer"
                  onError={() => setBrokenIds((prev) => ({ ...prev, [lightbox.id]: true }))}
                  className="max-w-full max-h-[62vh] object-contain"
                />
              ) : (
                <div className="text-center text-white/85 p-6 space-y-2">
                  {lightbox.fileType === 'VIDEO' ? (
                    <Video className="w-11 h-11 mx-auto opacity-85" />
                  ) : (
                    <FileIcon className="w-11 h-11 mx-auto opacity-85" />
                  )}
                  <p className="text-[0.9375rem] font-bold">{getFileExtLabel(lightbox)} File</p>
                  <p className="text-[0.8125rem] text-white/70">
                    Use Download or Open in Drive below to view this file.
                  </p>
                </div>
              )}
            </div>

            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-[var(--hub-surface-strong)]">
              <div className="text-[0.75rem] text-[var(--hub-text-muted)] flex flex-wrap items-center gap-x-2.5 gap-y-1">
                {onOpenUserProfile ? (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenUserProfile({
                        uid: lightbox.uploaderUid,
                        name: lightbox.uploaderName,
                        email: lightbox.uploaderEmail,
                        role: lightbox.uploaderName === 'Admin' ? 'admin' : 'student',
                        studentId: lightbox.studentId,
                      })
                    }
                    className="cursor-pointer font-semibold text-[var(--hub-text)] hover:text-[var(--hub-accent)] hover:underline"
                  >
                    {lightbox.uploaderName}
                  </button>
                ) : (
                  <span className="font-semibold text-[var(--hub-text)]">{lightbox.uploaderName}</span>
                )}
                {lightbox.uploaderEmail && <span>{lightbox.uploaderEmail}</span>}
                <span>{formatShortDate(lightbox.createdAt)}</span>
                <span className="tabular-nums">{lightbox.sizeLabel}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadPhoto(lightbox)}
                  className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[0.7813rem] font-semibold bg-[var(--hub-accent)] text-white"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Full Size</span>
                </button>
                <a
                  href={lightbox.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[0.7813rem] font-semibold bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in Drive</span>
                </a>
                {canDelete(lightbox) && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = lightbox;
                      setLightbox(null);
                      onDeleteItem(target);
                    }}
                    className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[0.7813rem] font-semibold bg-[var(--hub-red-soft)] text-[var(--hub-red)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete from My Drive</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Password prompt before deleting a locked protected folder (non-admin) */}
      {deleteAuthFolder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => {
            if (!deleteAuthBusy) setDeleteAuthFolder(null);
          }}
        >
          <form
            onSubmit={(e) => void handleConfirmDeleteProtectedFolder(e)}
            onClick={(e) => e.stopPropagation()}
            className="glass-popover w-full max-w-[400px] rounded-[16px] p-5 border border-[var(--hub-border)] shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <h3 className="text-[0.9688rem] font-extrabold text-[var(--hub-text)] flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-[var(--hub-red)]" />
                  <span>Delete Protected Folder</span>
                </h3>
                <p className="text-[0.7813rem] text-[var(--hub-text-muted)]">
                  Enter the PIN for &ldquo;{deleteAuthFolder.label}&rdquo; to delete it. Photos inside will stay unfiled.
                </p>
              </div>
              <button
                type="button"
                disabled={deleteAuthBusy}
                onClick={() => setDeleteAuthFolder(null)}
                aria-label="Close delete prompt"
                className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={deleteAuthPassword}
              onChange={(e) => setDeleteAuthPassword(e.target.value)}
              placeholder="Folder PIN"
              className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8438rem] tabular-nums tracking-[0.16em] text-[var(--hub-text)] outline-none focus:border-[var(--hub-accent)]"
            />
            {deleteAuthError && (
              <p className="text-[0.75rem] font-medium text-[var(--hub-red)] bg-[var(--hub-red-soft)] px-3 py-2 rounded-[10px]">
                {deleteAuthError}
              </p>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleteAuthBusy}
                onClick={() => setDeleteAuthFolder(null)}
                className="cursor-pointer px-3.5 py-1.5 rounded-[10px] text-[0.8125rem] font-semibold border border-[var(--hub-border)] bg-[var(--hub-surface-soft)] text-[var(--hub-text)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deleteAuthBusy || !deleteAuthPassword}
                className="cursor-pointer px-3.5 py-1.5 rounded-[10px] text-[0.8125rem] font-semibold bg-[#dc2626] text-white hover:bg-[#b91c1c] disabled:opacity-50"
              >
                {deleteAuthBusy ? 'Verifying…' : 'Delete Folder'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Confirmation modal for creator/Admin permanently unlocking (removing PIN from) a vault folder */}
      {removePinFolder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => setRemovePinFolder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-popover w-full max-w-[400px] rounded-[16px] p-5 border border-[var(--hub-border)] shadow-2xl space-y-4"
          >
            <div className="space-y-1">
              <h3 className="text-[0.9688rem] font-extrabold text-[var(--hub-text)] flex items-center gap-1.5">
                <LockOpen className="w-4 h-4 text-amber-500" />
                <span>Remove PIN from Folder?</span>
              </h3>
              <p className="text-[0.7813rem] text-[var(--hub-text-muted)] leading-relaxed">
                This will permanently unlock &ldquo;{removePinFolder.label}&rdquo; and turn it back into a normal folder visible to everyone without a PIN.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRemovePinFolder(null)}
                className="cursor-pointer px-3.5 py-1.5 rounded-[10px] text-[0.8125rem] font-semibold border border-[var(--hub-border)] bg-[var(--hub-surface-soft)] text-[var(--hub-text)]"
              >
                Keep Locked
              </button>
              <button
                type="button"
                onClick={handleConfirmRemovePin}
                className="cursor-pointer px-3.5 py-1.5 rounded-[10px] text-[0.8125rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)]"
              >
                Remove PIN
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Camera,
  Cloud,
  Download,
  ExternalLink,
  Folder,
  HardDrive,
  Image as ImageIcon,
  Mail,
  Search,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { CustomTabDef, HubItem, NoticeAttachment, UserRole } from '../types';
import { formatShortDate } from '../utils/hubLogic';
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
  onCreateItem: (item: Omit<HubItem, 'id' | 'createdAt'>) => Promise<HubItem | void>;
  onUpdateItem?: (item: HubItem) => Promise<void> | void;
  onDeleteItem: (item: HubItem) => void;
  onDownloadItem?: (item: HubItem) => void;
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
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
  onDownloadItem,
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

  const activeFolderLabel = useMemo(() => {
    if (activeFolderId === 'all' || activeFolderId === '__unfiled__') return undefined;
    return folders.find((f) => f.id === activeFolderId)?.label;
  }, [activeFolderId, folders]);

  const photos = useMemo(
    () =>
      items
        .filter((it) => !it.deleted && it.kind === 'photo')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [items]
  );

  const sectionStats = useMemo(() => computeSectionFileStats(photos), [photos]);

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
    () => (authUser ? photos.filter((p) => isMyUpload(p)).length : 0),
    [photos, authUser]
  );

  const recentUploads = useMemo(
    () => photos.filter((p) => recentUploadIds.includes(p.id)),
    [photos, recentUploadIds]
  );

  const eventNames = useMemo(() => {
    const set = new Set<string>();
    for (const p of photos) {
      if (p.eventName?.trim()) set.add(p.eventName.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [photos]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return photos.filter((p) => {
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
  }, [photos, scopeFilter, eventFilter, activeFolderId, folders, query, authUser]);

  const handleMoveToFolder = (p: HubItem, folderLabel: string | undefined) => {
    if (!onUpdateItem) return;
    void onUpdateItem({ ...p, folderName: folderLabel });
    onToast(folderLabel ? `Moved "${p.title}" to "${folderLabel}".` : `Removed "${p.title}" from folder.`);
  };

  const handleCreateFolderAndMove = (p: HubItem, folderLabel: string) => {
    const exists = folders.find((f) => f.label.trim().toLowerCase() === folderLabel.toLowerCase());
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

    setUploading(true);
    let successCount = 0;
    const createdIds: string[] = [];

    try {
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        if (!file.type.startsWith('image/')) {
          setError(`Skipped ${file.name} (only image files allowed).`);
          continue;
        }
        if (file.size > maxDriveFileMb * 1024 * 1024) {
          setError(`Skipped ${file.name} (exceeds ${maxDriveFileMb} MB limit).`);
          continue;
        }
        setProgressLabel(`Uploading ${i + 1} of ${fileList.length}: ${file.name}`);
        const att = await onUploadDriveFile(file, (pct) => {
          setProgressLabel(`Uploading ${i + 1}/${fileList.length} (${pct}%)`);
        });
        const thumb = att.driveFileId ? buildDriveThumbnailUrl(att.driveFileId, 1000) : att.url;

        const created = await onCreateItem({
          kind: 'photo',
          semesterId: currentSemesterId,
          title: (caption.trim() || file.name.replace(/\.[^.]+$/, '')).slice(0, 180),
          description: caption.trim().slice(0, 600),
          fileType: 'IMG',
          sizeLabel: att.sizeLabel,
          url: att.url,
          downloadUrl: att.driveFileId ? buildDriveDownloadUrl(att.driveFileId) : att.downloadUrl,
          driveFileId: att.driveFileId,
          thumbnailUrl: thumb,
          storageProvider: 'drive',
          fileName: file.name,
          mimeType: file.type,
          eventName: cleanEvent,
          folderName: uploadFolder || activeFolderLabel || undefined,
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
        onToast(`Shared ${successCount} event photo${successCount > 1 ? 's' : ''} from your Google Drive!`);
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

  const canDelete = (it: HubItem) =>
    isAdmin || isRealAdmin || (Boolean(authUser?.uid) && it.uploaderUid === authUser?.uid);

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
              setUploadFolder(activeFolderLabel || '');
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
                <button
                  type="button"
                  onClick={() => onDeleteItem(p)}
                  className="cursor-pointer inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] bg-[var(--hub-red-soft)] text-[var(--hub-red)] font-semibold hover:brightness-95"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Delete</span>
                </button>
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
              All Events ({photos.length})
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
          <div className="pt-2 border-t border-[var(--hub-border)]">
            <FolderBar
              folders={folders}
              activeFolderId={activeFolderId}
              items={photos}
              onSelectFolder={setActiveFolderId}
              onUpdateFolders={onUpdateFolders}
              onFolderDeleted={handleFolderDeleted}
              onToast={onToast}
            />
          </div>
        )}
      </div>

      {/* Gallery */}
      {filtered.length === 0 ? (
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
                  {imgSrc && !broken ? (
                    <img
                      src={imgSrc}
                      alt={p.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() => setBrokenIds((prev) => ({ ...prev, [p.id]: true }))}
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-[var(--hub-text-muted)] p-3 text-center">
                      <ImageIcon className="w-7 h-7 opacity-60 mb-1" />
                      <span className="text-[0.6875rem] font-medium">Preview on Drive</span>
                    </div>
                  )}

                  <div
                    className="absolute bottom-2 right-2 flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {onUpdateFolders && onUpdateItem && (
                      <MoveToFolderButton
                        currentFolder={p.folderName}
                        folders={folders}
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
                    <span className="truncate">{p.uploaderName}</span>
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
                      {folders.map((f) => (
                        <option key={f.id} value={f.label}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <p className="text-[0.7188rem] text-[var(--hub-text-muted)]">
                  After uploading, you can find your photos under <strong className="text-[var(--hub-text)]">My Uploads</strong> and delete them from both the gallery and your Google Drive anytime.
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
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
                  <span>{uploading ? progressLabel || 'Uploading...' : 'Select Photos to Upload'}</span>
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
              {!brokenIds[lightbox.id] && (lightbox.thumbnailUrl || lightbox.driveFileId) ? (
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
                <div className="text-center text-white/80 p-6">
                  <ImageIcon className="w-10 h-10 mx-auto mb-2 opacity-70" />
                  <p className="text-[0.875rem]">Preview unavailable here — open or download from Drive below.</p>
                </div>
              )}
            </div>

            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-[var(--hub-surface-strong)]">
              <div className="text-[0.75rem] text-[var(--hub-text-muted)] flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="font-semibold text-[var(--hub-text)]">{lightbox.uploaderName}</span>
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
    </div>
  );
}

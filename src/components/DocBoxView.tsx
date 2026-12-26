import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  ArrowUpDown,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Folder,
  FolderUp,
  HardDrive,
  Link2,
  Presentation,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import type { CustomTabDef, HubItem, NoticeAttachment, UserRole } from '../types';
import { MAX_INLINE_FILE_BYTES } from '../firebase';
import {
  FILE_SORT_OPTIONS,
  type FileSortOption,
  formatBytes,
  formatShortDate,
  inferFileType,
  isSafeHttpUrl,
  normalizeUrl,
  sortFiles,
} from '../utils/hubLogic';
import { uploadStudentFileViaBridge } from '../utils/googleDrive';
import { computeSectionFileStats } from '../utils/fileHash';
import { ResourceTypeBadge, downloadResourceItem } from './Icons';
import type { FilePreviewTarget } from './FilePreviewModal';
import { RippleButton } from './Ripple';
import {
  FolderBar,
  MoveToFolderButton,
  createFolderId,
  matchesFolderFilter,
} from './FolderBar';

interface DocBoxViewProps {
  role: UserRole;
  isRealAdmin: boolean;
  authUser: { uid: string; email: string | null; displayName: string | null } | null;
  items: HubItem[];
  currentSemesterId: string;
  driveConnected?: boolean;
  maxDriveFileMb?: number;
  studentUploadEndpoint?: string;
  folders?: CustomTabDef[];
  onUpdateFolders?: (next: CustomTabDef[]) => void;
  onSignIn?: () => Promise<void>;
  onConnectDrive?: () => Promise<void>;
  onUploadDriveFile?: (file: File, onProgress: (pct: number) => void) => Promise<NoticeAttachment>;
  onCreateItem: (item: Omit<HubItem, 'id' | 'createdAt'>) => Promise<HubItem | void>;
  onUpdateItem?: (item: HubItem) => Promise<void> | void;
  onDeleteItem: (item: HubItem) => void;
  onDownloadItem?: (item: HubItem) => void;
  onPreviewFile?: (file: FilePreviewTarget) => void;
  onToast: (msg: string) => void;
}

export function DocBoxView({
  role,
  isRealAdmin,
  authUser,
  items,
  currentSemesterId,
  driveConnected = false,
  maxDriveFileMb = 150,
  studentUploadEndpoint = '',
  folders = [],
  onUpdateFolders,
  onSignIn,
  onConnectDrive,
  onUploadDriveFile,
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
  onDownloadItem,
  onPreviewFile,
  onToast,
}: DocBoxViewProps) {
  const isAdmin = role === 'admin';
  const hasBridge = Boolean(studentUploadEndpoint.trim().startsWith('https://'));

  const [dragging, setDragging] = useState(false);
  const [title, setTitle] = useState('');
  const [uploaderName, setUploaderName] = useState(authUser?.displayName || '');
  const [linkUrl, setLinkUrl] = useState('');
  const [sortBy, setSortBy] = useState<FileSortOption>('newest');
  const [activeFolderId, setActiveFolderId] = useState<string>('all');
  const [onlyMine, setOnlyMine] = useState(false);
  const [recentUploadIds, setRecentUploadIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeFolderLabel = useMemo(() => {
    if (activeFolderId === 'all' || activeFolderId === '__unfiled__') return undefined;
    return folders.find((f) => f.id === activeFolderId)?.label;
  }, [activeFolderId, folders]);

  const allDocs = useMemo(
    () => items.filter((it) => !it.deleted && it.kind === 'docbox'),
    [items]
  );

  const isMyDoc = (it: HubItem) =>
    Boolean(authUser?.uid) && it.uploaderUid === authUser?.uid;

  const myDocsCount = useMemo(
    () => (authUser ? allDocs.filter((d) => isMyDoc(d)).length : 0),
    [allDocs, authUser]
  );

  const docs = useMemo(() => {
    const mineBase = onlyMine && authUser ? allDocs.filter((d) => isMyDoc(d)) : allDocs;
    const folderBase = mineBase.filter((d) => matchesFolderFilter(d.folderName, activeFolderId, folders));
    return sortFiles(folderBase, sortBy);
  }, [allDocs, onlyMine, authUser, activeFolderId, folders, sortBy]);

  const handleMoveToFolder = (it: HubItem, folderLabel: string | undefined) => {
    if (!onUpdateItem) return;
    void onUpdateItem({ ...it, folderName: folderLabel });
    onToast(folderLabel ? `Moved "${it.title}" to "${folderLabel}".` : `Removed "${it.title}" from folder.`);
  };

  const handleCreateFolderAndMove = (it: HubItem, folderLabel: string) => {
    const exists = folders.find((f) => f.label.trim().toLowerCase() === folderLabel.toLowerCase());
    if (!exists && onUpdateFolders) {
      onUpdateFolders([...folders, { id: createFolderId(folderLabel), label: folderLabel, tone: 'amber' }]);
    }
    handleMoveToFolder(it, exists ? exists.label : folderLabel);
  };

  const handleFolderDeleted = (folderLabel: string) => {
    if (!onUpdateItem) return;
    const low = folderLabel.trim().toLowerCase();
    for (const d of allDocs) {
      if ((d.folderName || '').trim().toLowerCase() === low) {
        void onUpdateItem({ ...d, folderName: undefined });
      }
    }
  };

  const recentUploads = useMemo(
    () => allDocs.filter((d) => recentUploadIds.includes(d.id)),
    [allDocs, recentUploadIds]
  );

  const canDelete = (it: HubItem) =>
    isAdmin || isRealAdmin || (Boolean(authUser?.uid) && it.uploaderUid === authUser?.uid);

  const uploadAndPublish = async (file: File) => {
    setError('');
    setUploading(true);
    setUploadPct(0);
    const labelTitle = (title.trim() || file.name.replace(/\.[^.]+$/, '')).slice(0, 180);
    const sender = (uploaderName.trim() || authUser?.displayName || 'Presenter').slice(0, 80);

    try {
      let att: NoticeAttachment;
      if (driveConnected && onUploadDriveFile) {
        if (file.size > maxDriveFileMb * 1024 * 1024) {
          setError(`File exceeds ${maxDriveFileMb} MB Drive upload limit.`);
          return;
        }
        att = await onUploadDriveFile(file, (pct) => setUploadPct(pct));
      } else if (hasBridge) {
        if (file.size > maxDriveFileMb * 1024 * 1024) {
          setError(`File exceeds the ${maxDriveFileMb} MB limit. Paste a share link below for larger files.`);
          return;
        }
        try {
          const res = await uploadStudentFileViaBridge(studentUploadEndpoint, file, {
            studentName: sender,
            studentId: 'DOCBOX',
          });
          att = {
            id: `doc-${Date.now()}`,
            title: file.name,
            fileType: res.fileType,
            sizeLabel: res.sizeLabel,
            url: res.viewUrl,
            downloadUrl: res.downloadUrl,
            driveFileId: res.fileId,
            storageProvider: 'drive',
            fileName: file.name,
            mimeType: res.mimeType,
          };
        } catch (bridgeErr) {
          if (file.size <= MAX_INLINE_FILE_BYTES) {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
              reader.onerror = () => reject(new Error('Could not read file.'));
              reader.readAsDataURL(file);
            });
            att = {
              id: `doc-${Date.now()}`,
              title: file.name,
              fileType: inferFileType(file.name),
              sizeLabel: formatBytes(file.size),
              url: '#inline-docbox',
              storageProvider: 'inline',
              dataContent: dataUrl,
              fileName: file.name,
              mimeType: file.type || 'application/octet-stream',
            };
          } else {
            throw bridgeErr;
          }
        }
      } else if (file.size <= MAX_INLINE_FILE_BYTES) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.onerror = () => reject(new Error('Could not read file.'));
          reader.readAsDataURL(file);
        });
        att = {
          id: `doc-${Date.now()}`,
          title: file.name,
          fileType: inferFileType(file.name),
          sizeLabel: formatBytes(file.size),
          url: '#inline-docbox',
          storageProvider: 'inline',
          dataContent: dataUrl,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
        };
      } else {
        setError(
          'Without login, direct upload supports up to 450 KB. For larger files (150 MB+), paste a share link (Google Drive, OneDrive, Dropbox, etc.) below.'
        );
        return;
      }

      const created = await onCreateItem({
        kind: 'docbox',
        semesterId: currentSemesterId,
        title: labelTitle,
        description: 'Instant classroom share',
        fileType: att.fileType,
        sizeLabel: att.sizeLabel,
        url: att.url,
        downloadUrl: att.downloadUrl,
        driveFileId: att.driveFileId,
        storageProvider: att.storageProvider,
        dataContent: att.dataContent,
        fileName: att.fileName,
        mimeType: att.mimeType,
        folderName: activeFolderLabel,
        uploaderName: sender,
        uploaderEmail: authUser?.email || undefined,
        uploaderUid: authUser?.uid || 'guest',
      });
      if (created && typeof created === 'object' && 'id' in created && canDelete(created)) {
        setRecentUploadIds((prev) => [created.id, ...prev].slice(0, 8));
      }

      setTitle('');
      onToast(`${file.name} is ready in the Document Box!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      setUploadPct(0);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void uploadAndPublish(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void uploadAndPublish(file);
  };

  const handlePasteLink = async () => {
    setError('');
    const cleanUrl = normalizeUrl(linkUrl.trim());
    if (!cleanUrl || !isSafeHttpUrl(cleanUrl)) {
      setError('Enter a valid http/https link to share on the projector.');
      return;
    }
    setUploading(true);
    try {
      const created = await onCreateItem({
        kind: 'docbox',
        semesterId: currentSemesterId,
        title: (title.trim() || 'Projector Link').slice(0, 180),
        description: 'Instant classroom link',
        fileType: inferFileType(cleanUrl),
        sizeLabel: 'Link',
        url: cleanUrl,
        storageProvider: 'link',
        folderName: activeFolderLabel,
        uploaderName: (uploaderName.trim() || authUser?.displayName || 'Presenter').slice(0, 80),
        uploaderEmail: authUser?.email || undefined,
        uploaderUid: authUser?.uid || 'guest',
      });
      if (created && typeof created === 'object' && 'id' in created && canDelete(created)) {
        setRecentUploadIds((prev) => [created.id, ...prev].slice(0, 8));
      }
      setTitle('');
      setLinkUrl('');
      onToast('Link added to Document Box!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save link.');
    } finally {
      setUploading(false);
    }
  };

  const handleOpen = (it: HubItem) => {
    const status = downloadResourceItem({
      title: it.title,
      url: it.url,
      downloadUrl: it.downloadUrl,
      driveFileId: it.driveFileId,
      dataContent: it.dataContent,
      fileName: it.fileName,
      mimeType: it.mimeType,
    });
    if (status === 'downloaded' || status === 'opened') {
      onDownloadItem?.(it);
      onToast(`Opening ${it.fileName || it.title}`);
    }
  };

  const sectionStats = useMemo(
    () => computeSectionFileStats(items.filter((it) => !it.deleted && it.kind === 'docbox')),
    [items]
  );

  const handleCopyProjectorLink = async (it: HubItem) => {
    const target = it.url && !it.url.startsWith('#') ? it.url : `${window.location.origin}${window.location.pathname}#/docbox`;
    try {
      await navigator.clipboard.writeText(target);
      onToast('Projector link copied!');
    } catch {
      onToast('Could not copy link.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="glass-card px-4 py-3.5 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Presentation className="w-5 h-5 text-[var(--hub-accent)] shrink-0" />
            <h2 className="text-[1.125rem] font-extrabold tracking-[-0.02em] text-[var(--hub-text)] truncate">
              Instant Document Box
            </h2>
          </div>
          <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-0.5">
            Drop slides or PDFs here and open them instantly on the classroom projector — delete your uploads anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] text-[0.7188rem] font-semibold tabular-nums">
            <HardDrive className="w-3 h-3" />
            {sectionStats.label}
          </span>
          {driveConnected ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--hub-green-soft)] text-[var(--hub-green)] text-[0.7188rem] font-semibold">
              <Cloud className="w-3.5 h-3.5" />
              Drive ready ({maxDriveFileMb} MB)
            </span>
          ) : hasBridge ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.7188rem] font-semibold">
              <Cloud className="w-3.5 h-3.5" />
              No login: 450 KB direct · link for 150 MB+
            </span>
          ) : (
            isRealAdmin &&
            !driveConnected &&
            onConnectDrive && (
              <button
                type="button"
                onClick={onConnectDrive}
                className="cursor-pointer px-3 py-1.5 rounded-[10px] text-[0.75rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]"
              >
                Connect Google Drive
              </button>
            )
          )}
        </div>
      </div>

      {/* Drop Zone */}
      <div className="glass-card p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Label (optional, e.g. Group 3 Slides)"
            className="h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)] sm:col-span-2"
          />
          <input
            type="text"
            value={uploaderName}
            onChange={(e) => setUploaderName(e.target.value)}
            placeholder="Your name (optional)"
            className="h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
          />
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => {
            if (!uploading) fileInputRef.current?.click();
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (!uploading && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`cursor-pointer border-2 border-dashed rounded-[14px] p-6 text-center transition-colors ${
            dragging
              ? 'border-[var(--hub-accent)] bg-[var(--hub-accent-soft)]'
              : 'border-[var(--hub-border)] bg-[var(--hub-surface-soft)] hover:border-[var(--hub-accent)]'
          }`}
        >
          <input ref={fileInputRef} type="file" onChange={handleFileChange} className="hidden" />
          <FolderUp className="w-8 h-8 text-[var(--hub-accent)] mx-auto mb-2" />
          <p className="text-[0.9375rem] font-bold text-[var(--hub-text)]">
            {uploading
              ? `Uploading${uploadPct > 0 ? ` ${uploadPct}%` : '...'}`
              : 'Drop PPTX, PDF, DOCX, or Image here'}
          </p>
          <p className="text-[0.75rem] text-[var(--hub-text-muted)] mt-1">
            {driveConnected
              ? `Uploads straight to your Google Drive (up to ${maxDriveFileMb} MB) and shares instantly.`
              : hasBridge
                ? `No login: up to 450 KB uploads directly (up to ${maxDriveFileMb} MB via Admin bridge when active, or paste a 150 MB+ share link).`
                : 'No login limit: up to 450 KB direct upload. For larger files (150 MB+), paste a share link below.'}
          </p>
        </div>

        {/* Quick paste link row */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-1">
          <div className="relative flex-1 min-w-[200px]">
            <Link2 className="w-3.5 h-3.5 text-[var(--hub-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="Or paste a Google Slides / Drive / Canva link..."
              className="w-full h-9 pl-8 pr-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
            />
          </div>
          <RippleButton
            disabled={uploading || !linkUrl.trim()}
            onClick={handlePasteLink}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[10px] text-[0.7813rem] font-semibold bg-[var(--hub-accent)] text-white disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Drop Link</span>
          </RippleButton>
        </div>

        {error && (
          <p className="text-[0.7813rem] font-medium text-[var(--hub-red)] bg-[var(--hub-red-soft)] px-3 py-2 rounded-[10px]">
            {error}
          </p>
        )}
      </div>

      {/* Recently Uploaded Banner with instant Delete action */}
      {recentUploads.length > 0 && (
        <div className="glass-card p-3.5 border-[1.5px] border-[var(--hub-green)]/40 bg-[var(--hub-green-soft)]/35 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[0.8125rem] font-bold text-[var(--hub-text)]">
              Your recent uploads ({recentUploads.length})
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
            {recentUploads.map((it) => (
              <div
                key={it.id}
                className="inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1 rounded-[10px] bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[0.75rem]"
              >
                <span className="font-semibold text-[var(--hub-text)] max-w-[180px] truncate">
                  {it.title}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteItem(it)}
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

      {/* Live Queue */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[0.875rem] font-extrabold text-[var(--hub-text)]">
              Active Projector Files ({docs.length})
            </h3>
            {authUser && (
              <button
                type="button"
                onClick={() => setOnlyMine((v) => !v)}
                className={`cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[0.7188rem] font-semibold border transition-colors ${
                  onlyMine
                    ? 'bg-[var(--hub-accent)] border-[var(--hub-accent)] text-white'
                    : 'bg-[var(--hub-surface-soft)] border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                }`}
              >
                <User className="w-3 h-3" />
                <span>My Uploads ({myDocsCount})</span>
              </button>
            )}
          </div>

          <label className="inline-flex items-center gap-1.5 text-[0.75rem] text-[var(--hub-text-muted)]">
            <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as FileSortOption)}
              aria-label="Sort projector files"
              className="h-8 px-2.5 rounded-[10px] bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[0.75rem] font-semibold text-[var(--hub-text)]"
            >
              {FILE_SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {onUpdateFolders && (
          <div className="glass-card px-3.5 py-2.5">
            <FolderBar
              folders={folders}
              activeFolderId={activeFolderId}
              items={allDocs}
              onSelectFolder={setActiveFolderId}
              onUpdateFolders={onUpdateFolders}
              onFolderDeleted={handleFolderDeleted}
              onToast={onToast}
            />
          </div>
        )}

        {docs.length === 0 ? (
          <div className="glass-card p-8 text-center">
            <Presentation className="w-8 h-8 text-[var(--hub-text-muted)] mx-auto mb-2 opacity-60" />
            <p className="text-[0.9375rem] font-bold text-[var(--hub-text)]">
              {onlyMine ? 'You have no uploads in Document Box' : 'Document Box is empty'}
            </p>
            <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-1">
              {onlyMine
                ? 'Files you upload while signed in appear here so you can manage or delete them.'
                : 'Drop a presentation above to pull it up on the projector right away.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 hub-cv-auto">
            {docs.map((it) => {
              const allowDel = canDelete(it);
              return (
                <div
                  key={it.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleOpen(it)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleOpen(it);
                    }
                  }}
                  className="glass-card p-3.5 flex items-center gap-3 cursor-pointer hover:bg-[var(--hub-hover-tint)] transition-colors"
                >
                  <ResourceTypeBadge type={it.fileType} size="sm" />

                  <div className="min-w-0 flex-1">
                    <h4 className="text-[0.875rem] font-bold text-[var(--hub-text)] truncate">
                      {it.title}
                    </h4>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[0.7188rem] text-[var(--hub-text-muted)] tabular-nums">
                      {it.folderName && activeFolderId === 'all' && (
                        <>
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--hub-text)]">
                            <Folder className="w-3 h-3 text-amber-500" />
                            {it.folderName}
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>{it.uploaderName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{it.sizeLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatShortDate(it.createdAt)}</span>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {onUpdateFolders && onUpdateItem && (
                      <MoveToFolderButton
                        currentFolder={it.folderName}
                        folders={folders}
                        onMove={(label) => handleMoveToFolder(it, label)}
                        onCreateAndMove={(label) => handleCreateFolderAndMove(it, label)}
                      />
                    )}
                    {onPreviewFile && it.fileType !== 'LINK' && (
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewFile({
                            title: it.title,
                            fileType: it.fileType,
                            url: it.url,
                            downloadUrl: it.downloadUrl,
                            driveFileId: it.driveFileId,
                            dataContent: it.dataContent,
                            fileName: it.fileName,
                            mimeType: it.mimeType,
                            sizeLabel: it.sizeLabel,
                          })
                        }
                        title="Preview"
                        aria-label={`Preview ${it.title}`}
                        className="cursor-pointer w-8 h-8 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-accent)] hover:border-[var(--hub-accent)]/45"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpen(it)}
                      title="Open / Download"
                      aria-label={`Open ${it.title}`}
                      className="cursor-pointer w-8 h-8 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]"
                    >
                      {it.storageProvider === 'link' ? (
                        <ExternalLink className="w-3.5 h-3.5" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyProjectorLink(it)}
                      title="Copy projector link"
                      aria-label={`Copy link for ${it.title}`}
                      className="cursor-pointer w-8 h-8 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {allowDel && (
                      <button
                        type="button"
                        onClick={() => onDeleteItem(it)}
                        title="Delete from Document Box"
                        aria-label={`Delete ${it.title}`}
                        className="cursor-pointer w-8 h-8 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-red-soft)] text-[var(--hub-red)] hover:brightness-95"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import QRCode from 'qrcode';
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
  Maximize2,
  Presentation,
  QrCode,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { ContributorProfileTarget, CustomTabDef, HubItem, NoticeAttachment, UserRole } from '../types';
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
import { addOwnedDocBoxId, loadOwnedDocBoxIds } from '../utils/preferencesStorage';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ResourceTypeBadge, downloadResourceItem } from './Icons';
import type { FilePreviewTarget } from './FilePreviewModal';
import { RippleButton } from './Ripple';
import { UploadErrorAlert } from './UploadErrorAlert';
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
  onOpenUserProfile?: (target: ContributorProfileTarget) => void;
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
  onOpenUserProfile,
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
  const [ownedIds, setOwnedIds] = useState<string[]>(() => loadOwnedDocBoxIds());
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrExpanded, setQrExpanded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const docBoxUrl = useMemo(() => {
    if (typeof window === 'undefined') return '#/docbox';
    return `${window.location.origin}${window.location.pathname}#/docbox`;
  }, []);

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(docBoxUrl, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [docBoxUrl]);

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
    isAdmin ||
    (Boolean(authUser?.uid) && it.uploaderUid === authUser?.uid) ||
    ownedIds.includes(it.id);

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
          !authUser
            ? 'Files over 450 KB require Google Drive upload. Please log in with Google to upload large files, or paste a share link below.'
            : 'Connect Google Drive to upload files over 450 KB, or paste a share link below.'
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
      if (created && typeof created === 'object' && 'id' in created) {
        setOwnedIds(addOwnedDocBoxId(created.id));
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
      if (created && typeof created === 'object' && 'id' in created) {
        setOwnedIds(addOwnedDocBoxId(created.id));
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
          {!authUser && onSignIn && (
            <GoogleSignInButton
              compact
              label="Log in"
              onClick={() => void onSignIn()}
            />
          )}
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

      {/* Direct QR Code Access Card */}
      <div className="glass-card p-3.5 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3.5">
        <div className="flex items-center gap-3.5 min-w-0 w-full sm:w-auto">
          {qrDataUrl ? (
            <button
              type="button"
              onClick={() => setQrExpanded(true)}
              aria-label="Enlarge Document Box QR Code"
              title="Click to enlarge QR code for projector"
              className="cursor-pointer shrink-0 rounded-xl bg-white p-1.5 border border-[var(--hub-border)] shadow-sm hover:scale-[1.03] transition-transform"
            >
              <img
                src={qrDataUrl}
                alt="QR code to open Document Box"
                className="w-[72px] h-[72px] sm:w-[80px] sm:h-[80px] block"
              />
            </button>
          ) : (
            <span className="w-[76px] h-[76px] rounded-xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] flex items-center justify-center shrink-0 text-[var(--hub-accent)]">
              <QrCode className="w-8 h-8" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5 text-[0.875rem] font-bold text-[var(--hub-text)]">
              <QrCode className="w-4 h-4 text-[var(--hub-accent)] shrink-0" />
              <span>Scan to Open Document Box</span>
            </div>
            <p className="text-[0.75rem] text-[var(--hub-text-muted)] mt-0.5 leading-snug">
              Scan this QR code from any phone camera to jump straight to this page and drop your slides.
            </p>
            <p className="text-[0.6875rem] text-[var(--hub-text-subtle)] mt-1 truncate font-mono">
              {docBoxUrl}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(docBoxUrl);
              onToast('Document Box link copied!');
            }}
            className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-[0.75rem] font-semibold bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] hover:text-[var(--hub-accent)]"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy Link</span>
          </button>
          {qrDataUrl && (
            <button
              type="button"
              onClick={() => setQrExpanded(true)}
              className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-[0.75rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] hover:brightness-95"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Enlarge QR</span>
            </button>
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
              : 'Drop any file here (slides, PDF, video, ZIP, image, etc.)'}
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

        <UploadErrorAlert
          message={error}
          showSignIn={!authUser && /log in|sign in|450 KB|Drive/i.test(error)}
          onSignIn={onSignIn}
        />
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
                {canDelete(it) && (
                  <button
                    type="button"
                    onClick={() => onDeleteItem(it)}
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
                      {onOpenUserProfile ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenUserProfile({
                              uid: it.uploaderUid,
                              name: it.uploaderName,
                              email: it.uploaderEmail,
                              studentId: it.studentId,
                              role: it.uploaderName === 'Admin' ? 'admin' : 'student',
                            });
                          }}
                          className="cursor-pointer font-semibold text-[var(--hub-accent)] hover:underline"
                        >
                          {it.uploaderName}
                        </button>
                      ) : (
                        <span>{it.uploaderName}</span>
                      )}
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

      {/* Fullscreen Projector QR Modal */}
      {qrExpanded && qrDataUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Document Box QR Code"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQrExpanded(false);
          }}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="glass-card w-full max-w-sm rounded-[24px] p-5 text-center space-y-3 border border-[var(--hub-border)] shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-[0.9375rem] font-extrabold text-[var(--hub-text)]">
                <QrCode className="w-4 h-4 text-[var(--hub-accent)]" />
                <span>Document Box QR Code</span>
              </div>
              <button
                type="button"
                onClick={() => setQrExpanded(false)}
                aria-label="Close QR modal"
                className="cursor-pointer w-8 h-8 rounded-full flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-hover-tint)] hover:text-[var(--hub-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-white rounded-2xl p-4 inline-block border border-[var(--hub-border)] shadow-sm">
              <img
                src={qrDataUrl}
                alt="Large QR code to open Document Box"
                className="w-64 h-64 block"
              />
            </div>
            <p className="text-[0.8125rem] text-[var(--hub-text-muted)] leading-relaxed">
              Scan to open Instant Document Box directly on your phone.
            </p>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(docBoxUrl);
                onToast('Document Box link copied!');
              }}
              className="cursor-pointer w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:brightness-95"
            >
              <Copy className="w-4 h-4" />
              <span>Copy Document Box Link</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

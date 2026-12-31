import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  ArrowUpDown,
  Clock,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Folder,
  HardDrive,
  Infinity as InfinityIcon,
  Info,
  Link2,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  Course,
  CustomTabDef,
  NoticeAttachment,
  ResourceFileType,
  ResourceItem,
  ThemeMode,
  UserRole,
} from '../types';
import { MAX_INLINE_FILE_BYTES } from '../firebase';
import {
  FILE_SORT_OPTIONS,
  type FileSortOption,
  formatBytes,
  formatShortDate,
  getToneStyles,
  inferFileType,
  normalizeUrl,
  sortFiles,
} from '../utils/hubLogic';
import { uploadStudentFileViaBridge } from '../utils/googleDrive';
import { computeSectionFileStats } from '../utils/fileHash';
import { addOwnedQuickShareId, loadOwnedQuickShareIds } from '../utils/preferencesStorage';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ResourceTypeBadge, downloadResourceItem } from './Icons';
import type { FilePreviewTarget } from './FilePreviewModal';
import { LiveCountdown } from './LiveCountdown';
import { RippleButton } from './Ripple';
import { UploadErrorAlert } from './UploadErrorAlert';
import {
  FolderBar,
  MoveToFolderButton,
  createFolderId,
  matchesFolderFilter,
} from './FolderBar';

interface QuickShareViewProps {
  role: UserRole;
  isRealAdmin: boolean;
  authUser: { uid: string; email: string | null; displayName: string | null } | null;
  themeMode: ThemeMode;
  courses: Course[];
  resources: ResourceItem[];
  currentSemesterId: string;
  driveConnected?: boolean;
  maxDriveFileMb?: number;
  studentUploadEndpoint?: string;
  folders?: CustomTabDef[];
  onUpdateFolders?: (next: CustomTabDef[]) => void;
  onSignIn?: () => Promise<void>;
  onConnectDrive?: () => Promise<void>;
  onUploadDriveFile?: (file: File, onProgress: (pct: number) => void) => Promise<NoticeAttachment>;
  onCreateResource: (res: Omit<ResourceItem, 'id' | 'uploadedAt'>) => ResourceItem | void;
  onUpdateResource?: (res: ResourceItem) => void;
  onSubmitForApproval: (payload: {
    entityType: 'resource';
    title: string;
    summary: string;
    submittedBy: string;
    studentId?: string;
    courseId?: string;
    url?: string;
    downloadUrl?: string;
    driveFileId?: string;
    storageProvider?: 'inline' | 'drive' | 'link';
    fileName?: string;
    fileType?: ResourceFileType;
    sizeLabel?: string;
    mimeType?: string;
    dataContent?: string;
  }) => void;
  onOpenResource: (res: ResourceItem) => void;
  onSoftDeleteResource: (id: string) => void;
  onPreviewFile?: (file: FilePreviewTarget) => void;
  onDownloadResource?: (res: ResourceItem) => void;
  onToast: (msg: string) => void;
}

export function QuickShareView({
  role,
  isRealAdmin,
  authUser,
  themeMode,
  courses,
  resources,
  currentSemesterId,
  driveConnected = false,
  maxDriveFileMb = 150,
  studentUploadEndpoint = '',
  folders = [],
  onUpdateFolders,
  onSignIn,
  onConnectDrive,
  onUploadDriveFile,
  onCreateResource,
  onUpdateResource,
  onSubmitForApproval,
  onOpenResource,
  onSoftDeleteResource,
  onPreviewFile,
  onDownloadResource,
  onToast,
}: QuickShareViewProps) {
  const isAdmin = role === 'admin';
  const hasBridge = Boolean(studentUploadEndpoint.trim().startsWith('https://'));

  const [dragging, setDragging] = useState(false);
  const [sortBy, setSortBy] = useState<FileSortOption>('newest');
  const [activeFolderId, setActiveFolderId] = useState<string>('all');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [courseId, setCourseId] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [senderName, setSenderName] = useState(authUser?.displayName || '');
  const [studentId, setStudentId] = useState('');
  const [autoDelete24h, setAutoDelete24h] = useState(true);
  const [ownedIds, setOwnedIds] = useState<string[]>(() => loadOwnedQuickShareIds());
  const [pendingUpload, setPendingUpload] = useState<NoticeAttachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canDeleteFile = (res: ResourceItem) =>
    isAdmin ||
    (Boolean(authUser?.uid) && res.uploaderUid === authUser?.uid) ||
    ownedIds.includes(res.id);

  const activeFolderLabel = useMemo(() => {
    if (activeFolderId === 'all' || activeFolderId === '__unfiled__') return undefined;
    return folders.find((f) => f.id === activeFolderId)?.label;
  }, [activeFolderId, folders]);

  const baseSharedFiles = useMemo(() => {
    const now = Date.now();
    return resources.filter((r) => {
      if (r.deleted) return false;
      if (r.quickShare && r.expiresAt) {
        const expMs = Date.parse(r.expiresAt);
        if (Number.isFinite(expMs) && expMs <= now) return false;
      }
      return r.quickShare || !r.courseId || r.storageProvider === 'drive';
    });
  }, [resources]);

  const sharedFiles = useMemo(
    () =>
      sortFiles(
        baseSharedFiles.filter((r) => matchesFolderFilter(r.folderName, activeFolderId, folders)),
        sortBy
      ),
    [baseSharedFiles, activeFolderId, folders, sortBy]
  );

  const handleMoveToFolder = (res: ResourceItem, folderLabel: string | undefined) => {
    if (!onUpdateResource) return;
    onUpdateResource({ ...res, folderName: folderLabel });
    onToast(folderLabel ? `Moved "${res.title}" to "${folderLabel}".` : `Removed "${res.title}" from folder.`);
  };

  const handleCreateFolderAndMove = (res: ResourceItem, folderLabel: string) => {
    const exists = folders.find((f) => f.label.trim().toLowerCase() === folderLabel.toLowerCase());
    if (!exists && onUpdateFolders) {
      onUpdateFolders([...folders, { id: createFolderId(folderLabel), label: folderLabel, tone: 'amber' }]);
    }
    handleMoveToFolder(res, exists ? exists.label : folderLabel);
  };

  const handleFolderDeleted = (folderLabel: string) => {
    if (!onUpdateResource) return;
    const low = folderLabel.trim().toLowerCase();
    for (const r of baseSharedFiles) {
      if ((r.folderName || '').trim().toLowerCase() === low) {
        onUpdateResource({ ...r, folderName: undefined });
      }
    }
  };

  const courseById = useMemo(() => {
    const map = new Map<string, Course>();
    for (const c of courses) map.set(c.id, c);
    return map;
  }, [courses]);

  const processFile = async (file: File) => {
    setError('');

    if (authUser && driveConnected && onUploadDriveFile) {
      if (file.size > maxDriveFileMb * 1024 * 1024) {
        setError(`File exceeds the ${maxDriveFileMb} MB Drive upload limit.`);
        return;
      }
      setUploading(true);
      setUploadPct(6);
      try {
        const uploaded = await onUploadDriveFile(file, setUploadPct);
        setPendingUpload(uploaded);
        if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));
        onToast(`Uploaded "${file.name}" to your Google Drive. Auto-deletes in 24 hours.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Google Drive upload failed.');
      } finally {
        setUploading(false);
        setUploadPct(0);
      }
      return;
    }

    if (hasBridge) {
      if (file.size > maxDriveFileMb * 1024 * 1024) {
        setError(`Direct uploads support up to ${maxDriveFileMb} MB. Paste a share link below for bigger files.`);
        return;
      }
      setUploading(true);
      setUploadPct(35);
      try {
        const res = await uploadStudentFileViaBridge(studentUploadEndpoint.trim(), file, {
          studentName: authUser?.displayName || senderName.trim() || 'Quick Share',
          studentId: studentId.trim() || undefined,
        });
        setUploadPct(100);
        setPendingUpload({
          id: 'tmp',
          title: res.fileName.replace(/\.[^.]+$/, ''),
          fileType: res.fileType,
          sizeLabel: res.sizeLabel,
          url: res.viewUrl,
          downloadUrl: res.downloadUrl,
          driveFileId: res.fileId,
          storageProvider: 'drive',
          fileName: res.fileName,
          mimeType: res.mimeType,
        });
        if (!title.trim()) setTitle(res.fileName.replace(/\.[^.]+$/, ''));
        onToast(`Uploaded "${file.name}" to Admin storage. Auto-deletes in 24 hours.`);
        return;
      } catch (err) {
        if (file.size <= MAX_INLINE_FILE_BYTES) {
          // Smooth fallback: keep small files working directly without login
          setError('');
        } else {
          setError(
            err instanceof Error
              ? err.message
              : 'Upload bridge is unreachable. Without login, files up to 450 KB upload directly — paste a share link for larger files.'
          );
          return;
        }
      } finally {
        setUploading(false);
        setUploadPct(0);
      }
    }

    if (file.size <= MAX_INLINE_FILE_BYTES) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) return;
        const inferred = inferFileType(file.name);
        setPendingUpload({
          id: 'tmp',
          title: file.name.replace(/\.[^.]+$/, ''),
          fileType: inferred === 'LINK' ? 'DOCX' : inferred,
          sizeLabel: formatBytes(file.size),
          url: '',
          storageProvider: 'inline',
          dataContent: dataUrl,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
        });
        if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));
        setError('');
      };
      reader.readAsDataURL(file);
      return;
    }

    setError(
      !authUser
        ? 'Files over 450 KB require Google Drive upload. Please log in with Google to upload large files, or paste a share link below.'
        : `Connect Google Drive for files up to ${maxDriveFileMb} MB, or paste a share link below.`
    );
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void processFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  const handlePublish = () => {
    setError('');
    const normalized = normalizeUrl(linkUrl);
    if (!pendingUpload && !normalized) {
      setError('Drop/select a file or paste a share link first.');
      return;
    }
    const cleanTitle =
      title.trim() || pendingUpload?.fileName?.replace(/\.[^.]+$/, '') || 'Shared File';
    const inferred = pendingUpload?.fileType || inferFileType(normalized || cleanTitle);

    const expiresAt = autoDelete24h
      ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      : undefined;
    const created = onCreateResource({
      semesterId: currentSemesterId,
      courseId: courseId || undefined,
      title: cleanTitle,
      description:
        note.trim() ||
        (autoDelete24h
          ? 'Shared via Quick Share (auto-deletes after 24 hours).'
          : 'Shared via Quick Share (kept permanently).'),
      fileType: inferred,
      sizeLabel: pendingUpload?.sizeLabel || (inferred === 'LINK' ? 'External Link' : 'Shared File'),
      url: pendingUpload?.url || normalized,
      downloadUrl: pendingUpload?.downloadUrl,
      driveFileId: pendingUpload?.driveFileId,
      storageProvider: pendingUpload?.storageProvider || 'link',
      dataContent: pendingUpload?.dataContent,
      fileName: pendingUpload?.fileName,
      mimeType: pendingUpload?.mimeType,
      folderName: activeFolderLabel,
      uploadedBy: senderName.trim() || authUser?.displayName || (isAdmin ? 'Admin' : 'Guest'),
      uploaderUid: authUser?.uid || 'guest',
      featured: false,
      quickShare: true,
      expiresAt,
    });
    if (created && created.id) {
      setOwnedIds(addOwnedQuickShareId(created.id));
    }
    onToast(
      autoDelete24h
        ? 'Shared directly! This file will automatically delete after 24 hours.'
        : 'Shared permanently! Auto-delete is turned off for this file.'
    );

    setTitle('');
    setNote('');
    setCourseId('');
    setLinkUrl('');
    setPendingUpload(null);
  };

  const handleRowDownload = (res: ResourceItem) => {
    const result = downloadResourceItem(res);
    if (result === 'downloaded') {
      onDownloadResource?.(res);
      onToast(`Downloaded ${res.fileName || res.title}`);
    } else if (result === 'opened') {
      onDownloadResource?.(res);
      onToast(`Opened ${res.title}`);
    } else {
      onOpenResource(res);
    }
  };

  const sectionStats = useMemo(
    () => computeSectionFileStats(resources.filter((r) => !r.deleted)),
    [resources]
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[1.5rem] md:text-[1.625rem] font-bold tracking-tight text-[var(--hub-text)]">
            Quick File Share
          </h1>
          <p className="text-[0.875rem] text-[var(--hub-text-muted)] mt-0.5">
            Share files quickly with no login (up to 450 KB direct upload, or 150 MB+ via share link). Choose 24-hour auto-delete or keep permanently, and delete your uploads anytime.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!authUser && onSignIn && (
            <GoogleSignInButton
              compact
              label="Log in"
              onClick={() => void onSignIn()}
            />
          )}
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] text-[0.75rem] font-semibold tabular-nums shrink-0">
            <HardDrive className="w-3.5 h-3.5" />
            {sectionStats.label}
          </span>
        </div>
      </div>

      {/* Upload Dropzone Card */}
      <section className="hub-card p-[var(--hub-card-pad)] space-y-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`cursor-pointer rounded-[22px] border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
            dragging
              ? 'border-[var(--hub-accent)] bg-[var(--hub-accent-soft)]'
              : 'border-[var(--hub-border)] bg-[var(--hub-surface-soft)] hover:border-[var(--hub-accent)]/55'
          }`}
        >
          <input ref={fileInputRef} type="file" onChange={handleFileInput} className="hidden" />
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] flex items-center justify-center mb-3">
            <Upload className="w-6 h-6" />
          </div>
          <p className="text-[0.9375rem] font-bold text-[var(--hub-text)]">
            {uploading
              ? `Uploading ${uploadPct}%...`
              : pendingUpload
                ? `Selected: ${pendingUpload.fileName || pendingUpload.title}`
                : 'Drop any file here, or tap to browse'}
          </p>
          <p className="text-[0.7813rem] text-[var(--hub-text-muted)] mt-1">
            {authUser && driveConnected
              ? `All file types supported · direct to your Google Drive (up to ${maxDriveFileMb} MB) · auto-deletes in 24h`
              : hasBridge
                ? `All file types supported · no login: up to 450 KB direct (larger files via Admin bridge when active, or paste a 150 MB+ link) · auto-deletes in 24h`
                : 'All file types supported · no login: up to 450 KB direct upload · paste a link for 150 MB+ files · auto-deletes in 24h'}
          </p>

          {uploading && (
            <div className="mt-3 max-w-xs mx-auto h-2 rounded-full bg-white/50 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[var(--hub-accent)] transition-all duration-200"
                style={{ width: `${uploadPct}%` }}
              />
            </div>
          )}
        </div>

        {isRealAdmin && !driveConnected && onConnectDrive && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-[var(--hub-amber-soft)] border border-[var(--hub-amber)]/30">
            <span className="text-[0.8125rem] text-[var(--hub-text)]">
              Connect Google Drive to unlock large direct uploads (up to {maxDriveFileMb} MB).
            </span>
            <RippleButton
              onClick={() => void onConnectDrive()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--hub-surface-strong)] text-[var(--hub-text)] text-[0.7813rem] font-semibold"
            >
              <Cloud className="w-3.5 h-3.5 text-[var(--hub-accent)]" />
              <span>Connect Drive</span>
            </RippleButton>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="File title (optional if file selected)"
            aria-label="File title"
            className="glass-input px-3.5 py-2.5 rounded-xl text-[0.8438rem]"
          />
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            aria-label="Course"
            className="glass-input px-3.5 py-2.5 rounded-xl text-[0.8438rem]"
          >
            <option value="">General (All Courses)</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>
          <div className="flex items-center gap-2 glass-input px-3.5 py-2 rounded-xl">
            <Link2 className="w-4 h-4 text-[var(--hub-accent)] shrink-0" />
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="Or paste Drive / file link..."
              aria-label="File link URL"
              className="w-full bg-transparent text-[0.8438rem] text-[var(--hub-text)] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Short note (optional)"
            aria-label="Short note"
            className="glass-input px-3.5 py-2.5 rounded-xl text-[0.8438rem] sm:col-span-3 lg:col-span-1"
          />
          {!isAdmin && (
            <>
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="Your name *"
                aria-label="Your name"
                className="glass-input px-3.5 py-2.5 rounded-xl text-[0.8438rem]"
              />
              <input
                type="text"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="Student ID (optional)"
                aria-label="Student ID (optional)"
                className="glass-input px-3.5 py-2.5 rounded-xl text-[0.8438rem]"
              />
            </>
          )}
        </div>

        <UploadErrorAlert
          message={error}
          showSignIn={!authUser && /log in|sign in|450 KB|Drive/i.test(error)}
          onSignIn={onSignIn}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
            <button
              type="button"
              onClick={() => setAutoDelete24h(true)}
              className={`cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[0.75rem] font-semibold transition-colors ${
                autoDelete24h
                  ? 'bg-[var(--hub-amber-soft)] text-[var(--hub-amber)] shadow-xs'
                  : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Auto-delete in 24h</span>
            </button>
            <button
              type="button"
              onClick={() => setAutoDelete24h(false)}
              className={`cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[0.75rem] font-semibold transition-colors ${
                !autoDelete24h
                  ? 'bg-[var(--hub-green-soft)] text-[var(--hub-green)] shadow-xs'
                  : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
              }`}
            >
              <InfinityIcon className="w-3.5 h-3.5" />
              <span>Do not auto-delete</span>
            </button>
          </div>

          <RippleButton
            disabled={uploading}
            onClick={handlePublish}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--hub-accent)] text-white text-[0.8438rem] font-semibold hover:bg-[var(--hub-accent-hover)] disabled:opacity-60"
          >
            <Share2 className="w-4 h-4" />
            <span>{autoDelete24h ? 'Upload & Share (24h)' : 'Upload & Share (Permanent)'}</span>
          </RippleButton>
        </div>
      </section>

      {/* Shared Files List — Tap Anywhere on Row to Download */}
      <section className="hub-card p-[var(--hub-card-pad)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[1.0625rem] font-bold text-[var(--hub-text)]">
              Shared Files ({sharedFiles.length})
            </h2>
            <span className="text-[0.75rem] text-[var(--hub-text-muted)]">
              Tap anywhere on a file row to download
            </span>
          </div>
          <label className="inline-flex items-center gap-1.5 text-[0.75rem] text-[var(--hub-text-muted)] shrink-0">
            <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as FileSortOption)}
              aria-label="Sort shared files"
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
          <div className="pt-2 border-t border-[var(--hub-border-subtle)]">
            <FolderBar
              folders={folders}
              activeFolderId={activeFolderId}
              items={baseSharedFiles}
              onSelectFolder={setActiveFolderId}
              onUpdateFolders={onUpdateFolders}
              onFolderDeleted={handleFolderDeleted}
              onToast={onToast}
            />
          </div>
        )}

        {sharedFiles.length === 0 ? (
          <p className="py-10 text-center text-[0.875rem] text-[var(--hub-text-muted)]">
            No shared files yet. Drop one above to get started.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--hub-border-subtle)]">
            {sharedFiles.map((res) => {
              const crs = res.courseId ? courseById.get(res.courseId) : undefined;
              const tone = getToneStyles(crs?.tone || 'blue', themeMode);
              return (
                <li
                  key={res.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleRowDownload(res)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleRowDownload(res);
                    }
                  }}
                  className="cursor-pointer group py-3 px-2 -mx-2 rounded-2xl hover:bg-[var(--hub-hover-tint)] transition-colors flex items-center gap-3"
                >
                  <ResourceTypeBadge type={res.fileType} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[0.9063rem] font-bold text-[var(--hub-text)] group-hover:text-[var(--hub-accent)] transition-colors truncate">
                      {res.title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.75rem] text-[var(--hub-text-muted)] tabular-nums">
                      <span
                        className="px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold border whitespace-nowrap"
                        style={{
                          backgroundColor: tone.bg,
                          color: tone.text,
                          borderColor: tone.softBorder,
                        }}
                      >
                        {crs ? crs.shortLabel : 'Quick Share'}
                      </span>
                      {res.folderName && activeFolderId === 'all' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-[var(--hub-amber-soft)] text-[var(--hub-amber)] whitespace-nowrap">
                          <Folder className="w-3 h-3" />
                          {res.folderName}
                        </span>
                      )}
                      <span>
                        {res.fileType} • {res.sizeLabel} • {formatShortDate(res.uploadedAt)}
                      </span>
                      {res.quickShare && (res.expiresAt ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-[var(--hub-amber-soft)] text-[var(--hub-amber)]">
                          <Clock className="w-3 h-3" />
                          <LiveCountdown expiresAt={res.expiresAt} prefix="Auto-deletes in" compact />
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-[var(--hub-green-soft)] text-[var(--hub-green)]">
                          <InfinityIcon className="w-3 h-3" />
                          <span>No auto-delete</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {onUpdateFolders && onUpdateResource && (
                      <MoveToFolderButton
                        currentFolder={res.folderName}
                        folders={folders}
                        onMove={(label) => handleMoveToFolder(res, label)}
                        onCreateAndMove={(label) => handleCreateFolderAndMove(res, label)}
                        className="!w-7 !h-7 !rounded-full"
                      />
                    )}
                    {onPreviewFile && res.fileType !== 'LINK' && (
                      <button
                        type="button"
                        title="Preview file"
                        aria-label={`Preview ${res.title}`}
                        onClick={() =>
                          onPreviewFile({
                            title: res.title,
                            fileType: res.fileType,
                            url: res.url,
                            downloadUrl: res.downloadUrl,
                            driveFileId: res.driveFileId,
                            dataContent: res.dataContent,
                            fileName: res.fileName,
                            mimeType: res.mimeType,
                            sizeLabel: res.sizeLabel,
                          })
                        }
                        className="cursor-pointer p-2 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-strong)] hover:text-[var(--hub-accent)]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      title="Copy share link"
                      aria-label={`Copy share link for ${res.title}`}
                      onClick={() => {
                        const target = res.downloadUrl || res.url || `${window.location.origin}${window.location.pathname}#/share`;
                        void navigator.clipboard?.writeText(target);
                        onToast('Link copied.');
                      }}
                      className="cursor-pointer p-2 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-strong)] hover:text-[var(--hub-accent)]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Details & comments"
                      aria-label={`Details for ${res.title}`}
                      onClick={() => onOpenResource(res)}
                      className="cursor-pointer p-2 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-strong)] hover:text-[var(--hub-accent)]"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                    {canDeleteFile(res) && (
                      <button
                        type="button"
                        title={isAdmin ? 'Move to Trashbox' : 'Delete your uploaded file'}
                        aria-label={isAdmin ? `Move ${res.title} to Trashbox` : `Delete ${res.title}`}
                        onClick={() => onSoftDeleteResource(res.id)}
                        className="cursor-pointer p-2 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-red-soft)] hover:text-[var(--hub-red)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={res.fileType === 'LINK' ? `Open ${res.title}` : `Download ${res.title}`}
                      onClick={() => handleRowDownload(res)}
                      className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] hover:bg-[var(--hub-accent)] hover:text-white transition-colors"
                    >
                      {res.fileType === 'LINK' ? (
                        <ExternalLink className="w-3.5 h-3.5" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span className="hidden sm:inline">{res.fileType === 'LINK' ? 'Open' : 'Get'}</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

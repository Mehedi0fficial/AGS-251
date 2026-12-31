import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowUpDown,
  BookmarkCheck,
  BookmarkPlus,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Folder,
  HardDrive,
  Info,
  Link2,
  Plus,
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
import { ResourceTypeBadge, downloadResourceItem } from './Icons';
import type { FilePreviewTarget } from './FilePreviewModal';
import { ModalSheet } from './ModalSheet';
import { RippleButton } from './Ripple';
import { UnderlineTabs } from './UnderlineTabs';
import { UploadErrorAlert } from './UploadErrorAlert';
import {
  FolderBar,
  MoveToFolderButton,
  createFolderId,
  matchesFolderFilter,
} from './FolderBar';

interface FrequentFilesViewProps {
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
  onCreateResource: (res: Omit<ResourceItem, 'id' | 'uploadedAt'>) => void;
  onUpdateResource?: (res: ResourceItem) => void;
  onToggleFrequent: (id: string) => void;
  onOpenResource: (res: ResourceItem) => void;
  onSoftDeleteResource: (id: string) => void;
  onOpenContribute: (defaultType: 'resource') => void;
  onPreviewFile?: (file: FilePreviewTarget) => void;
  onDownloadResource?: (res: ResourceItem) => void;
  onToast: (msg: string) => void;
}

export function FrequentFilesView({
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
  onToggleFrequent,
  onOpenResource,
  onSoftDeleteResource,
  onOpenContribute,
  onPreviewFile,
  onDownloadResource,
  onToast,
}: FrequentFilesViewProps) {
  const isAdmin = role === 'admin';
  const hasBridge = Boolean(studentUploadEndpoint.trim().startsWith('https://'));

  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [activeFolderId, setActiveFolderId] = useState<string>('all');
  const [sortBy, setSortBy] = useState<FileSortOption>('newest');
  const [addOpen, setAddOpen] = useState(false);
  const [pickExistingOpen, setPickExistingOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [courseId, setCourseId] = useState('');
  const [uploadFolder, setUploadFolder] = useState('');
  const [url, setUrl] = useState('');
  const [fileType, setFileType] = useState<ResourceFileType>('PDF');
  const [pendingUpload, setPendingUpload] = useState<NoticeAttachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeFolderLabel = useMemo(() => {
    if (activeFolderId === 'all' || activeFolderId === '__unfiled__') return undefined;
    return folders.find((f) => f.id === activeFolderId)?.label;
  }, [activeFolderId, folders]);

  const frequentResources = useMemo(
    () =>
      resources
        .filter((r) => r.frequent && !r.deleted)
        .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()),
    [resources]
  );

  const nonFrequentResources = useMemo(
    () => resources.filter((r) => !r.frequent && !r.deleted),
    [resources]
  );

  const courseById = useMemo(() => {
    const map = new Map<string, Course>();
    for (const c of courses) map.set(c.id, c);
    return map;
  }, [courses]);

  const generalCount = frequentResources.filter((r) => !r.courseId).length;
  const visible = useMemo(() => {
    const base =
      courseFilter === 'all'
        ? frequentResources
        : courseFilter === 'general'
          ? frequentResources.filter((r) => !r.courseId)
          : frequentResources.filter((r) => r.courseId === courseFilter);
    const folderFiltered = base.filter((r) => matchesFolderFilter(r.folderName, activeFolderId, folders));
    return sortFiles(folderFiltered, sortBy);
  }, [frequentResources, courseFilter, activeFolderId, folders, sortBy]);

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
    for (const r of frequentResources) {
      if ((r.folderName || '').trim().toLowerCase() === low) {
        onUpdateResource({ ...r, folderName: undefined });
      }
    }
  };

  const tabOptions = useMemo(() => {
    const opts: Array<{ id: string; label: string; count: number }> = [
      { id: 'all', label: 'All Frequent', count: frequentResources.length },
    ];
    if (generalCount > 0) {
      opts.push({ id: 'general', label: 'General', count: generalCount });
    }
    for (const c of courses) {
      const count = frequentResources.filter((r) => r.courseId === c.id).length;
      if (count > 0) opts.push({ id: c.id, label: c.shortLabel, count });
    }
    return opts;
  }, [courses, frequentResources, generalCount]);

  const resetForm = () => {
    setTitle('');
    setDesc('');
    setCourseId('');
    setUrl('');
    setFileType('PDF');
    setPendingUpload(null);
    setError('');
  };

  const handleFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');

    if (authUser && driveConnected && onUploadDriveFile) {
      if (file.size > maxDriveFileMb * 1024 * 1024) {
        setError(`File exceeds the ${maxDriveFileMb} MB Drive upload limit.`);
        return;
      }
      setUploading(true);
      setUploadPct(8);
      try {
        const uploaded = await onUploadDriveFile(file, setUploadPct);
        setPendingUpload(uploaded);
        setFileType(uploaded.fileType);
        if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));
        onToast(`Uploaded "${file.name}" to your Google Drive.`);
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
        setError(`Direct uploads support up to ${maxDriveFileMb} MB. Paste a share link below for larger files.`);
        return;
      }
      setUploading(true);
      setUploadPct(35);
      try {
        const res = await uploadStudentFileViaBridge(studentUploadEndpoint.trim(), file, {
          studentName: authUser?.displayName || authUser?.email || 'Frequent File',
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
        setFileType(res.fileType);
        if (!title.trim()) setTitle(res.fileName.replace(/\.[^.]+$/, ''));
        onToast(`Uploaded "${file.name}" directly to Admin storage.`);
        return;
      } catch (err) {
        if (file.size <= MAX_INLINE_FILE_BYTES) {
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
        setFileType(inferred === 'LINK' ? 'DOCX' : inferred);
        if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));
        setError('');
      };
      reader.readAsDataURL(file);
      return;
    }

    setError(
      !authUser
        ? 'Files over 450 KB require Google Drive upload. Please log in with Google to upload large files, or paste a share link below.'
        : hasBridge
          ? 'Upload failed to reach Admin storage bridge. Connect Google Drive, paste a share link below, or try a file under 450 KB.'
          : 'Connect Google Drive to upload files over 450 KB, or paste a share link below.'
    );
  };

  const handleSave = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Please enter a file title.');
      return;
    }
    const normalizedUrl = normalizeUrl(url);
    if (!pendingUpload && !normalizedUrl) {
      setError('Upload a file or paste a Google Drive / external URL.');
      return;
    }

    const inferred = pendingUpload?.fileType || (normalizedUrl ? inferFileType(normalizedUrl) : fileType);

    onCreateResource({
      semesterId: currentSemesterId,
      courseId: courseId || undefined,
      title: cleanTitle,
      description: desc.trim() || 'Frequently needed academic file.',
      fileType: inferred,
      sizeLabel: pendingUpload?.sizeLabel || (inferred === 'LINK' ? 'External Link' : 'Shared File'),
      url: pendingUpload?.url || normalizedUrl,
      downloadUrl: pendingUpload?.downloadUrl,
      driveFileId: pendingUpload?.driveFileId,
      storageProvider: pendingUpload?.storageProvider || 'link',
      dataContent: pendingUpload?.dataContent,
      fileName: pendingUpload?.fileName,
      mimeType: pendingUpload?.mimeType,
      folderName: uploadFolder || activeFolderLabel || undefined,
      uploadedBy: authUser?.displayName || (isAdmin ? 'Admin' : 'Student'),
      featured: false,
      frequent: true,
    });
    resetForm();
    setAddOpen(false);
  };

  const handleCardDownload = (res: ResourceItem) => {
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
    () => computeSectionFileStats(resources.filter((r) => !r.deleted && r.frequent)),
    [resources]
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.5rem] md:text-[1.625rem] font-bold tracking-tight text-[var(--hub-text)]">
            Frequent Files
          </h1>
          <p className="text-[0.875rem] text-[var(--hub-text-muted)] mt-0.5">
            Most frequently needed calendars, lab sheets, routines, and guides. Tap anywhere on a file to download.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] text-[0.75rem] font-semibold tabular-nums">
            <HardDrive className="w-3.5 h-3.5" />
            {sectionStats.label}
          </span>
          {isAdmin && nonFrequentResources.length > 0 && (
            <RippleButton
              onClick={() => setPickExistingOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[var(--hub-text)] text-[0.8125rem] font-semibold hover:bg-[var(--hub-hover-tint)] whitespace-nowrap"
            >
              <BookmarkPlus className="w-4 h-4 text-[var(--hub-accent)]" />
              <span>Pin Existing</span>
            </RippleButton>
          )}
          <RippleButton
            onClick={() => {
              setUploadFolder(activeFolderLabel || '');
              setAddOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8438rem] font-semibold hover:bg-[var(--hub-accent-hover)] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add File</span>
          </RippleButton>
        </div>
      </div>

      <section className="hub-card p-[var(--hub-card-pad)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            {tabOptions.length > 1 && (
              <UnderlineTabs<string>
                ariaLabel="Filter frequent files"
                value={courseFilter}
                onChange={setCourseFilter}
                options={tabOptions}
              />
            )}
          </div>
          <label className="inline-flex items-center gap-1.5 text-[0.75rem] text-[var(--hub-text-muted)] shrink-0 ml-auto">
            <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as FileSortOption)}
              aria-label="Sort frequent files"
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
              items={frequentResources}
              onSelectFolder={setActiveFolderId}
              onUpdateFolders={onUpdateFolders}
              onFolderDeleted={handleFolderDeleted}
              onToast={onToast}
            />
          </div>
        )}

        {visible.length === 0 ? (
          <div className="py-12 text-center">
            <BookmarkCheck className="w-9 h-9 mx-auto text-[var(--hub-text-muted)]/45 mb-2" />
            <p className="text-[0.9375rem] font-semibold text-[var(--hub-text)]">
              No frequent files yet
            </p>
            <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-1">
              {isAdmin
                ? 'Click "Add File" to upload directly or "Pin Existing" to feature an existing resource here.'
                : 'Frequently needed files added by Admin will show up here for one-tap download.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visible.map((res) => {
              const crs = res.courseId ? courseById.get(res.courseId) : undefined;
              const tone = getToneStyles(crs?.tone || 'blue', themeMode);
              return (
                <div
                  key={res.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleCardDownload(res)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleCardDownload(res);
                    }
                  }}
                  className="cursor-pointer group rounded-[20px] p-4 bg-[var(--hub-surface-soft)] border border-[var(--hub-border-subtle)] hover:border-[var(--hub-accent)]/45 hover:bg-[var(--hub-hover-tint)] transition-all flex flex-col gap-3 min-w-0"
                >
                  <div className="flex items-start gap-3">
                    <ResourceTypeBadge type={res.fileType} size="md" />
                    <div className="min-w-0 flex-1">
                      <h2 className="text-[0.9375rem] font-bold text-[var(--hub-text)] group-hover:text-[var(--hub-accent)] transition-colors leading-snug">
                        {res.title}
                      </h2>
                      <p className="mt-1 text-[0.8125rem] text-[var(--hub-text-muted)] line-clamp-2">
                        {res.description}
                      </p>
                    </div>
                    <span className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] shrink-0 group-hover:bg-[var(--hub-accent)] group-hover:text-white transition-colors">
                      {res.fileType === 'LINK' ? (
                        <ExternalLink className="w-4 h-4" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--hub-border-subtle)]">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[0.7188rem] font-semibold border whitespace-nowrap"
                        style={{
                          backgroundColor: tone.bg,
                          color: tone.text,
                          borderColor: tone.softBorder,
                        }}
                      >
                        {crs ? crs.shortLabel : 'General'}
                      </span>
                      {res.folderName && activeFolderId === 'all' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-[var(--hub-amber-soft)] text-[var(--hub-amber)] whitespace-nowrap">
                          <Folder className="w-3 h-3" />
                          {res.folderName}
                        </span>
                      )}
                      <span className="text-[0.7188rem] font-medium text-[var(--hub-text-muted)] tabular-nums whitespace-nowrap">
                        {res.fileType} • {res.sizeLabel} • {formatShortDate(res.uploadedAt)}
                      </span>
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
                          className="!w-7 !h-7"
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
                          className="cursor-pointer p-1.5 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-strong)] hover:text-[var(--hub-accent)]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        title="File details & comments"
                        aria-label={`Details for ${res.title}`}
                        onClick={() => onOpenResource(res)}
                        className="cursor-pointer p-1.5 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-strong)] hover:text-[var(--hub-accent)]"
                      >
                        <Info className="w-3.5 h-3.5" />
                      </button>
                      {(res.downloadUrl || res.url) && (
                        <button
                          type="button"
                          title="Copy link"
                          aria-label={`Copy link for ${res.title}`}
                          onClick={() => {
                            const link = res.downloadUrl || res.url;
                            void navigator.clipboard?.writeText(link);
                            onToast('Link copied.');
                          }}
                          className="cursor-pointer p-1.5 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-strong)] hover:text-[var(--hub-accent)]"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            title="Remove from Frequent Files"
                            aria-label={`Unpin ${res.title} from Frequent Files`}
                            onClick={() => onToggleFrequent(res.id)}
                            className="cursor-pointer p-1.5 rounded-full text-[var(--hub-accent)] hover:bg-[var(--hub-accent-soft)]"
                          >
                            <BookmarkCheck className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Move to Trashbox"
                            aria-label={`Move ${res.title} to Trashbox`}
                            onClick={() => onSoftDeleteResource(res.id)}
                            className="cursor-pointer p-1.5 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-red-soft)] hover:text-[var(--hub-red)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add Frequent File Modal */}
      <ModalSheet
        open={addOpen}
        onClose={() => {
          setAddOpen(false);
          resetForm();
        }}
        title="Add Frequently Needed File"
        subtitle="Upload directly to Google Drive, attach a file under 450 KB, or paste a share link."
        footer={
          <div className="flex justify-end gap-2">
            <RippleButton
              onClick={() => {
                setAddOpen(false);
                resetForm();
              }}
              className="px-4 py-2 rounded-full text-[0.8438rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)]"
            >
              Cancel
            </RippleButton>
            <RippleButton
              disabled={uploading}
              onClick={handleSave}
              className="px-5 py-2 rounded-full text-[0.8438rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)] disabled:opacity-60"
            >
              {uploading ? `Uploading ${uploadPct}%...` : 'Add to Frequent Files'}
            </RippleButton>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl p-3.5 bg-[var(--hub-surface-soft)] border border-[var(--hub-border-subtle)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">
                Upload File
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {isRealAdmin && !driveConnected && onConnectDrive && (
                  <RippleButton
                    onClick={() => void onConnectDrive()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-amber-soft)] text-[var(--hub-amber)]"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>Connect Drive</span>
                  </RippleButton>
                )}
                <RippleButton
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[0.7813rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] hover:brightness-95"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {uploading
                      ? `Uploading ${uploadPct}%...`
                      : authUser && driveConnected
                        ? `Upload to Drive (up to ${maxDriveFileMb} MB)`
                        : 'Choose File'}
                  </span>
                </RippleButton>
              </div>
              <input ref={fileInputRef} type="file" onChange={handleFileSelect} className="hidden" />
            </div>

            {authUser && driveConnected ? (
              <p className="text-[0.75rem] text-[var(--hub-green)] font-medium">
                Uploads go straight to your Google Drive (up to {maxDriveFileMb} MB).
              </p>
            ) : hasBridge ? (
              <p className="text-[0.75rem] text-[var(--hub-text-muted)]">
                No login: up to 450 KB uploads directly (larger files use Admin bridge when active, or paste a 150 MB+ share link).
              </p>
            ) : (
              <p className="text-[0.75rem] text-[var(--hub-text-muted)]">
                No login limit: up to 450 KB direct upload. Paste a share link below for 150 MB+ files.
              </p>
            )}

            {pendingUpload && (
              <div className="flex items-center gap-2.5 p-2 rounded-xl bg-[var(--hub-surface-strong)] border border-[var(--hub-border-subtle)]">
                <ResourceTypeBadge type={pendingUpload.fileType} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="text-[0.8125rem] font-semibold text-[var(--hub-text)] truncate">
                    {pendingUpload.fileName || pendingUpload.title}
                  </div>
                  <div className="text-[0.6875rem] text-[var(--hub-green)] font-medium">
                    Ready • {pendingUpload.sizeLabel}
                  </div>
                </div>
              </div>
            )}
          </div>

          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Title *</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Cover Page Template or Class Routine"
              className="mt-1 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem]"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Course (optional)</span>
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="mt-1 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
              >
                <option value="">General (All Courses)</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">File Type</span>
              <select
                value={fileType}
                onChange={(e) => setFileType(e.target.value as ResourceFileType)}
                className="mt-1 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
              >
                <option value="PDF">PDF</option>
                <option value="DOCX">DOCX</option>
                <option value="PPTX">PPTX</option>
                <option value="LINK">External Link</option>
              </select>
            </label>
          </div>

          {folders.length > 0 && (
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Folder (optional)</span>
              <select
                value={uploadFolder}
                onChange={(e) => setUploadFolder(e.target.value)}
                className="mt-1 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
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

          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)] inline-flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-[var(--hub-accent)]" />
              <span>Or paste Drive / external URL</span>
            </span>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
              className="mt-1 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem]"
            />
          </label>

          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Short Note</span>
            <textarea
              rows={2}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Brief note about when students need this file..."
              className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
            />
          </label>

          <UploadErrorAlert
            message={error}
            showSignIn={!authUser && /log in|sign in|450 KB|Drive/i.test(error)}
            onSignIn={onSignIn}
          />
        </div>
      </ModalSheet>

      {/* Pin Existing Resource Modal */}
      <ModalSheet
        open={pickExistingOpen}
        onClose={() => setPickExistingOpen(false)}
        title="Pin Existing Files"
        subtitle="Choose any existing resource to show inside Frequent Files."
      >
        <ul className="divide-y divide-[var(--hub-border-subtle)] max-h-[55vh] overflow-y-auto">
          {nonFrequentResources.map((res) => (
            <li key={res.id} className="py-2.5 flex items-center gap-3">
              <ResourceTypeBadge type={res.fileType} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="text-[0.875rem] font-semibold text-[var(--hub-text)] truncate">
                  {res.title}
                </div>
                <div className="text-[0.7188rem] text-[var(--hub-text-muted)]">
                  {res.fileType} • {res.sizeLabel}
                </div>
              </div>
              <RippleButton
                onClick={() => onToggleFrequent(res.id)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.75rem] font-semibold shrink-0"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Add</span>
              </RippleButton>
            </li>
          ))}
        </ul>
      </ModalSheet>
    </div>
  );
}

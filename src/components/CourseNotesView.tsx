import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowUpDown,
  BookOpenCheck,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FilePlus2,
  Folder,
  Lightbulb,
  Link2,
  NotebookPen,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ContributorProfileTarget,
  Course,
  CustomTabDef,
  HubItem,
  NoticeAttachment,
  PastelTone,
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
  isSafeHttpUrl,
  normalizeUrl,
  sortFiles,
} from '../utils/hubLogic';
import { uploadStudentFileViaBridge } from '../utils/googleDrive';
import { ResourceTypeBadge, downloadResourceItem } from './Icons';
import type { FilePreviewTarget } from './FilePreviewModal';
import { RippleButton } from './Ripple';
import { GoogleSignInButton } from './GoogleSignInButton';
import { TabManagerBar } from './TabManagerBar';
import { UploadErrorAlert } from './UploadErrorAlert';
import {
  FolderBar,
  MoveToFolderButton,
  createFolderId,
  matchesFolderFilter,
} from './FolderBar';

interface CourseNotesViewProps {
  role: UserRole;
  isRealAdmin: boolean;
  authUser: { uid: string; email: string | null; displayName: string | null } | null;
  themeMode: ThemeMode;
  courses: Course[];
  items: HubItem[];
  currentSemesterId: string;
  driveConnected?: boolean;
  maxDriveFileMb?: number;
  studentUploadEndpoint?: string;
  onSignIn?: () => Promise<void>;
  onConnectDrive?: () => Promise<void>;
  onUploadDriveFile?: (file: File, onProgress: (pct: number) => void) => Promise<NoticeAttachment>;
  onCreateItem: (item: Omit<HubItem, 'id' | 'createdAt'>) => Promise<void>;
  onDeleteItem: (item: HubItem) => void;
  onPreviewFile?: (file: FilePreviewTarget) => void;
  onSwitchTab?: (tab: 'notes' | 'questions') => void;
  onDownloadItem?: (item: HubItem) => void;
  onAddGlobalCourse?: (name: string, tone?: PastelTone) => Promise<string | null>;
  onDeleteCourse?: (courseId: string) => void;
  onReorderCourses?: (next: Course[]) => void;
  customTabs?: CustomTabDef[];
  onUpdateCustomTabs?: (next: CustomTabDef[]) => void;
  folders?: CustomTabDef[];
  onUpdateFolders?: (next: CustomTabDef[]) => void;
  onUpdateItem?: (item: HubItem) => Promise<void> | void;
  onOpenUserProfile?: (target: ContributorProfileTarget) => void;
  onToast: (msg: string) => void;
}

type KindFilter = 'all' | 'note' | 'suggestion';

export function CourseNotesView({
  role,
  isRealAdmin,
  authUser,
  themeMode,
  courses,
  items,
  currentSemesterId,
  driveConnected = false,
  maxDriveFileMb = 150,
  studentUploadEndpoint = '',
  onSignIn,
  onConnectDrive,
  onUploadDriveFile,
  onCreateItem,
  onDeleteItem,
  onPreviewFile,
  onSwitchTab,
  onDownloadItem,
  onAddGlobalCourse,
  onDeleteCourse,
  onReorderCourses,
  customTabs = [],
  onUpdateCustomTabs,
  folders = [],
  onUpdateFolders,
  onUpdateItem,
  onOpenUserProfile,
  onToast,
}: CourseNotesViewProps) {
  const isAdmin = role === 'admin';
  const hasBridge = Boolean(studentUploadEndpoint.trim().startsWith('https://'));

  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [activeFolderId, setActiveFolderId] = useState<string>('all');
  const [sortBy, setSortBy] = useState<FileSortOption>('newest');
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  // Form state
  const [submitKind, setSubmitKind] = useState<'note' | 'suggestion'>('note');
  const [courseId, setCourseId] = useState<string>(courses[0]?.id || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [uploaderName, setUploaderName] = useState(authUser?.displayName || '');
  const [studentId, setStudentId] = useState('');
  const [pendingUpload, setPendingUpload] = useState<NoticeAttachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const courseById = useMemo(() => {
    const m = new Map<string, Course>();
    for (const c of courses) m.set(c.id, c);
    return m;
  }, [courses]);

  const relevantItems = useMemo(
    () =>
      items
        .filter((it) => !it.deleted && (it.kind === 'note' || it.kind === 'suggestion'))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [items]
  );

  const questionCount = useMemo(
    () => items.filter((it) => !it.deleted && it.kind === 'question').length,
    [items]
  );

  const counts = useMemo(() => {
    let notes = 0;
    let suggestions = 0;
    for (const it of relevantItems) {
      if (it.kind === 'note') notes += 1;
      else suggestions += 1;
    }
    return { all: notes + suggestions, notes, suggestions };
  }, [relevantItems]);

  const activeFolderLabel = useMemo(() => {
    if (activeFolderId === 'all' || activeFolderId === '__unfiled__') return undefined;
    return folders.find((f) => f.id === activeFolderId)?.label;
  }, [activeFolderId, folders]);

  const handleMoveToFolder = (item: HubItem, folderLabel: string | undefined) => {
    onUpdateItem?.({ ...item, folderName: folderLabel });
    onToast(folderLabel ? `Moved to "${folderLabel}".` : 'Removed from folder.');
  };

  const handleCreateFolderAndMove = (item: HubItem, folderLabel: string) => {
    const existing = folders.find((f) => f.label.trim().toLowerCase() === folderLabel.toLowerCase());
    if (!existing && onUpdateFolders) {
      onUpdateFolders([...folders, { id: createFolderId(folderLabel), label: folderLabel, tone: 'blue' }]);
    }
    const targetLabel = existing ? existing.label : folderLabel;
    onUpdateItem?.({ ...item, folderName: targetLabel });
    onToast(`Moved to "${targetLabel}".`);
  };

  const handleFolderDeleted = (folderLabel: string) => {
    if (!onUpdateItem) return;
    const low = folderLabel.trim().toLowerCase();
    for (const it of relevantItems) {
      if ((it.folderName || '').trim().toLowerCase() === low) {
        onUpdateItem({ ...it, folderName: undefined });
      }
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = relevantItems.filter((it) => {
      if (kindFilter !== 'all' && it.kind !== kindFilter) return false;
      if (courseFilter !== 'all') {
        if (courseFilter === 'general') {
          if (it.courseId) return false;
        } else if (it.courseId !== courseFilter) {
          return false;
        }
      }
      if (!matchesFolderFilter(it.folderName, activeFolderId, folders)) return false;
      if (!q) return true;
      const crs = it.courseId ? courseById.get(it.courseId) : undefined;
      return (
        it.title.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        it.uploaderName.toLowerCase().includes(q) ||
        (it.folderName || '').toLowerCase().includes(q) ||
        (crs?.name.toLowerCase().includes(q) ?? false) ||
        (crs?.code.toLowerCase().includes(q) ?? false)
      );
    });
    return sortFiles(list, sortBy);
  }, [relevantItems, kindFilter, courseFilter, activeFolderId, folders, query, courseById, sortBy]);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setLinkUrl('');
    setPendingUpload(null);
    setUploadPct(0);
    setError('');
    setUploaderName(authUser?.displayName || '');
    setStudentId('');
  };

  const openModal = (presetKind: 'note' | 'suggestion' = 'note') => {
    resetForm();
    setSubmitKind(presetKind);
    setCourseId(courseFilter !== 'all' && courseFilter !== 'general' ? courseFilter : courses[0]?.id || '');
    setModalOpen(true);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploading(true);
    setUploadPct(0);
    try {
      if (driveConnected && onUploadDriveFile) {
        if (file.size > maxDriveFileMb * 1024 * 1024) {
          setError(`File exceeds ${maxDriveFileMb} MB Drive upload limit.`);
          return;
        }
        const att = await onUploadDriveFile(file, (pct) => setUploadPct(pct));
        setPendingUpload(att);
        if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));
        onToast(`Uploaded ${file.name} to Google Drive.`);
      } else if (hasBridge) {
        if (file.size > maxDriveFileMb * 1024 * 1024) {
          setError(`Upload bridge supports up to ${maxDriveFileMb} MB. Paste a share link for larger files.`);
          return;
        }
        try {
          const res = await uploadStudentFileViaBridge(studentUploadEndpoint, file, {
            studentName: uploaderName.trim() || authUser?.displayName || 'Student',
            studentId: studentId.trim(),
          });
          setPendingUpload({
            id: `att-${Date.now()}`,
            title: file.name,
            fileType: res.fileType,
            sizeLabel: res.sizeLabel,
            url: res.viewUrl,
            downloadUrl: res.downloadUrl,
            driveFileId: res.fileId,
            storageProvider: 'drive',
            fileName: file.name,
            mimeType: res.mimeType,
          });
          if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));
          onToast(`Uploaded ${file.name} to class Drive.`);
        } catch (bridgeErr) {
          if (file.size <= MAX_INLINE_FILE_BYTES) {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
              reader.onerror = () => reject(new Error('Could not read file.'));
              reader.readAsDataURL(file);
            });
            setPendingUpload({
              id: `att-${Date.now()}`,
              title: file.name,
              fileType: inferFileType(file.name),
              sizeLabel: formatBytes(file.size),
              url: '#inline-file',
              storageProvider: 'inline',
              dataContent: dataUrl,
              fileName: file.name,
              mimeType: file.type || 'application/octet-stream',
            });
            if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));
            onToast(`Attached ${file.name} (${formatBytes(file.size)}).`);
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
        setPendingUpload({
          id: `att-${Date.now()}`,
          title: file.name,
          fileType: inferFileType(file.name),
          sizeLabel: formatBytes(file.size),
          url: '#inline-file',
          storageProvider: 'inline',
          dataContent: dataUrl,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
        });
        if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));
        onToast(`Attached ${file.name} (${formatBytes(file.size)}).`);
      } else {
        setError('Files over 450 KB require Google Drive upload. Please log in with Google to upload large files, or paste a share link below.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    setError('');
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Please enter a title.');
      return;
    }
    const cleanUrl = linkUrl.trim() ? normalizeUrl(linkUrl.trim()) : '';
    if (cleanUrl && !isSafeHttpUrl(cleanUrl)) {
      setError('Please enter a valid http/https link.');
      return;
    }
    if (submitKind === 'note' && !pendingUpload && !cleanUrl) {
      setError('Attach a file or paste a share link for your note.');
      return;
    }
    const finalName = (uploaderName.trim() || authUser?.displayName || 'Student').slice(0, 80);

    setSaving(true);
    try {
      await onCreateItem({
        kind: submitKind,
        semesterId: currentSemesterId,
        courseId: courseId || undefined,
        folderName: activeFolderLabel,
        title: cleanTitle.slice(0, 180),
        description: description.trim().slice(0, 1500),
        fileType: pendingUpload
          ? pendingUpload.fileType
          : cleanUrl
            ? inferFileType(cleanUrl)
            : 'DOCX',
        sizeLabel: pendingUpload ? pendingUpload.sizeLabel : cleanUrl ? 'Link' : 'Note',
        url: pendingUpload ? pendingUpload.url : cleanUrl || '#suggestion',
        downloadUrl: pendingUpload?.downloadUrl,
        driveFileId: pendingUpload?.driveFileId,
        storageProvider: pendingUpload
          ? pendingUpload.storageProvider
          : cleanUrl
            ? 'link'
            : 'inline',
        dataContent: pendingUpload?.dataContent,
        fileName: pendingUpload?.fileName,
        mimeType: pendingUpload?.mimeType,
        uploaderName: finalName,
        uploaderEmail: authUser?.email || undefined,
        uploaderUid: authUser?.uid || 'guest',
        studentId: studentId.trim().slice(0, 40) || undefined,
      });
      setModalOpen(false);
      resetForm();
      onToast(
        submitKind === 'note'
          ? 'Note submitted for your batch.'
          : 'Suggestion posted for your batch.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save submission.');
    } finally {
      setSaving(false);
    }
  };

  const canDelete = (_it: HubItem) => isAdmin;

  const handleOpenItem = (it: HubItem) => {
    if (!it.dataContent && (!it.url || it.url === '#suggestion')) {
      onToast('No attached file on this suggestion.');
      return;
    }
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
      onToast(`Downloading ${it.fileName || it.title}`);
    }
  };

  const handleCopy = async (it: HubItem) => {
    const target = it.downloadUrl || it.url;
    if (!target || target.startsWith('#')) {
      onToast('Inline file has no external link to copy.');
      return;
    }
    try {
      await navigator.clipboard.writeText(target);
      onToast('Link copied to clipboard.');
    } catch {
      onToast('Could not copy link.');
    }
  };

  return (
    <div className="space-y-4">
      {onSwitchTab && (
        <div
          role="tablist"
          aria-label="Course study resources"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[14px] bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] shadow-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={true}
            className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-[0.8125rem] font-bold bg-[var(--hub-accent)] text-white whitespace-nowrap"
          >
            <NotebookPen className="w-3.5 h-3.5" />
            <span>Notes &amp; Suggestions</span>
            <span className="px-1.5 py-0.5 rounded-full text-[0.6875rem] bg-white/20 tabular-nums">
              {relevantItems.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={false}
            onClick={() => onSwitchTab('questions')}
            className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-[0.8125rem] font-semibold text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)] transition-colors whitespace-nowrap"
          >
            <BookOpenCheck className="w-3.5 h-3.5" />
            <span>Question Bank</span>
            <span className="px-1.5 py-0.5 rounded-full text-[0.6875rem] bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)] tabular-nums">
              {questionCount}
            </span>
          </button>
        </div>
      )}

      {/* Header */}
      <div className="glass-card px-4 py-3.5 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <NotebookPen className="w-5 h-5 text-[var(--hub-accent)] shrink-0" />
            <h2 className="text-[1.125rem] font-extrabold tracking-[-0.02em] text-[var(--hub-text)] truncate">
              Course Notes & Suggestions
            </h2>
          </div>
          <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-0.5">
            Share lecture notes, lab write-ups, and study suggestions course by course.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <RippleButton
            onClick={() => openModal('suggestion')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[0.7813rem] font-semibold bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)]"
          >
            <Lightbulb className="w-3.5 h-3.5 text-[var(--hub-amber)]" />
            <span>Add Suggestion</span>
          </RippleButton>
          <RippleButton
            onClick={() => openModal('note')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-[0.7813rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)]"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Submit Note</span>
          </RippleButton>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1 p-1 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
            {([
              { id: 'all', label: `All (${counts.all})` },
              { id: 'note', label: `Notes (${counts.notes})` },
              { id: 'suggestion', label: `Suggestions (${counts.suggestions})` },
            ] as const).map((tab) => {
              const active = kindFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setKindFilter(tab.id)}
                  className={`cursor-pointer px-3 py-1 rounded-[8px] text-[0.75rem] font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--hub-accent)] text-white'
                      : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <label className="inline-flex items-center gap-1.5 text-[0.75rem] text-[var(--hub-text-muted)] shrink-0">
              <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as FileSortOption)}
                aria-label="Sort notes and suggestions"
                className="h-8 px-2.5 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.75rem] font-semibold text-[var(--hub-text)]"
              >
                {FILE_SORT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="relative flex-1 min-w-[180px] max-w-[300px]">
              <Search className="w-3.5 h-3.5 text-[var(--hub-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search notes or suggestions..."
                className="w-full h-8 pl-8 pr-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)] placeholder:text-[var(--hub-text-muted)] focus:outline-none focus:border-[var(--hub-accent)]"
              />
            </div>
          </div>
        </div>

        {/* Customizable Course Tabs (add / delete / reorder synced globally) */}
        <TabManagerBar
          compact
          showDots
          allLabel="All Courses"
          allId="all"
          allCount={relevantItems.length}
          activeId={courseFilter}
          onSelect={setCourseFilter}
          tabs={[
            { id: 'general', label: 'General', tone: 'blue' },
            ...courses.map((c) => ({
              id: c.id,
              label: c.shortLabel || c.name,
              tone: c.tone,
            })),
            ...customTabs,
          ]}
          counts={{
            general: relevantItems.filter((it) => !it.courseId).length,
            ...Object.fromEntries(
              courses.map((c) => [c.id, relevantItems.filter((it) => it.courseId === c.id).length])
            ),
          }}
          protectedIds={['general']}
          addPlaceholder="New course tab…"
          addButtonLabel="Add course tab"
          onAddTab={
            onAddGlobalCourse
              ? (label, tone) => {
                  void onAddGlobalCourse(label, tone).then((id) => {
                    if (id) setCourseFilter(id);
                  });
                }
              : onUpdateCustomTabs
                ? (label, tone) => {
                    onUpdateCustomTabs([
                      ...customTabs,
                      { id: `note-tab-${Date.now().toString(36)}`, label, tone },
                    ]);
                  }
                : undefined
          }
          onDeleteTab={
            onUpdateCustomTabs || onDeleteCourse
              ? (id) => {
                  if (customTabs.some((t) => t.id === id)) {
                    onUpdateCustomTabs?.(customTabs.filter((t) => t.id !== id));
                  } else {
                    onDeleteCourse?.(id);
                  }
                  if (courseFilter === id) setCourseFilter('all');
                }
              : undefined
          }
          onReorderTabs={
            onUpdateCustomTabs || onReorderCourses
              ? (next) => {
                  const courseIds = new Set(courses.map((c) => c.id));
                  const nextCourses: Course[] = [];
                  const nextCustom: CustomTabDef[] = [];
                  for (const item of next) {
                    if (item.id === 'general') continue;
                    if (courseIds.has(item.id)) {
                      const found = courses.find((c) => c.id === item.id);
                      if (found) nextCourses.push(found);
                    } else {
                      nextCustom.push(item);
                    }
                  }
                  if (onReorderCourses && nextCourses.length === courses.length) {
                    onReorderCourses(nextCourses.map((c, i) => ({ ...c, order: i })));
                  }
                  if (onUpdateCustomTabs && nextCustom.length !== 0) {
                    onUpdateCustomTabs(nextCustom);
                  }
                }
              : undefined
          }
        />
        {onUpdateFolders && (
          <div className="pt-2 border-t border-[var(--hub-border)]">
            <FolderBar
              folders={folders}
              activeFolderId={activeFolderId}
              items={relevantItems}
              onSelectFolder={setActiveFolderId}
              onUpdateFolders={onUpdateFolders}
              onFolderDeleted={handleFolderDeleted}
              onToast={onToast}
            />
          </div>
        )}
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="glass-card p-8 text-center">
          <NotebookPen className="w-8 h-8 text-[var(--hub-text-muted)] mx-auto mb-2 opacity-60" />
          <p className="text-[0.9375rem] font-bold text-[var(--hub-text)]">No notes or suggestions yet</p>
          <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-1">
            Be the first to share a course note or exam suggestion for this filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 hub-cv-auto">
          {filtered.map((it) => {
            const course = it.courseId ? courseById.get(it.courseId) : undefined;
            const tone = getToneStyles(course?.tone || (it.kind === 'suggestion' ? 'amber' : 'blue'), themeMode);
            const hasDownload = Boolean(it.dataContent || (it.url && !it.url.startsWith('#')));
            const allowDel = canDelete(it);

            return (
              <div
                key={it.id}
                role={hasDownload ? 'button' : undefined}
                tabIndex={hasDownload ? 0 : undefined}
                onClick={() => {
                  if (hasDownload) handleOpenItem(it);
                }}
                onKeyDown={(e) => {
                  if (hasDownload && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleOpenItem(it);
                  }
                }}
                className={`glass-card p-3.5 flex items-start gap-3 transition-colors ${
                  hasDownload ? 'cursor-pointer hover:bg-[var(--hub-hover-tint)]' : ''
                }`}
              >
                {it.kind === 'suggestion' && !hasDownload ? (
                  <span
                    className="w-9 h-10 shrink-0 rounded-[9px] inline-flex items-center justify-center"
                    style={{ backgroundColor: tone.bg, color: tone.text }}
                  >
                    <Lightbulb className="w-4 h-4" />
                  </span>
                ) : (
                  <ResourceTypeBadge type={it.fileType} size="sm" />
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[0.875rem] font-bold text-[var(--hub-text)] leading-snug line-clamp-2">
                      {it.title}
                    </h3>
                    <span
                      className="shrink-0 px-2 py-0.5 rounded-full text-[0.6563rem] font-bold uppercase tracking-wide"
                      style={{ backgroundColor: tone.bg, color: tone.text }}
                    >
                      {it.kind === 'suggestion' ? 'Suggestion' : 'Note'}
                    </span>
                  </div>

                  {it.description && (
                    <p className="text-[0.7813rem] text-[var(--hub-text-muted)] mt-1 line-clamp-2">
                      {it.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-2 text-[0.7188rem] text-[var(--hub-text-muted)]">
                    {course && (
                      <span className="font-semibold text-[var(--hub-text)]">
                        {course.shortLabel || course.name} ({course.code})
                      </span>
                    )}
                    {it.folderName && activeFolderId === 'all' && (
                      <span className="inline-flex items-center gap-1 text-[var(--hub-amber)] font-semibold">
                        <Folder className="w-3 h-3" />
                        <span>{it.folderName}</span>
                      </span>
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
                    {it.studentId && <span className="opacity-80">ID: {it.studentId}</span>}
                    <span>{formatShortDate(it.createdAt)}</span>
                    {hasDownload && <span className="font-medium">{it.sizeLabel}</span>}
                  </div>
                </div>

                <div
                  className="flex flex-col sm:flex-row items-center gap-1 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  {hasDownload && (
                    <>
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
                          className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-accent)] hover:border-[var(--hub-accent)]/45"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenItem(it)}
                        title="Download / Open"
                        aria-label={`Download ${it.title}`}
                        className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-accent)] hover:bg-[var(--hub-accent-soft)]"
                      >
                        {it.storageProvider === 'link' ? (
                          <ExternalLink className="w-3.5 h-3.5" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {!it.url.startsWith('#') && (
                        <button
                          type="button"
                          onClick={() => handleCopy(it)}
                          title="Copy link"
                          aria-label={`Copy link for ${it.title}`}
                          className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  )}
                  {onUpdateItem && (
                    <MoveToFolderButton
                      currentFolder={it.folderName}
                      folders={folders}
                      onMove={(folderLabel) => handleMoveToFolder(it, folderLabel)}
                      onCreateAndMove={(folderLabel) => handleCreateFolderAndMove(it, folderLabel)}
                      className="w-7 h-7"
                    />
                  )}
                  {allowDel && (
                    <button
                      type="button"
                      onClick={() => onDeleteItem(it)}
                      title="Delete"
                      aria-label={`Delete ${it.title}`}
                      className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-red-soft)] text-[var(--hub-red)] hover:brightness-95"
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

      {/* Submit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="glass-popover w-full max-w-[520px] max-h-[90vh] overflow-y-auto p-5 rounded-[16px] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[1rem] font-extrabold text-[var(--hub-text)]">
                {submitKind === 'note' ? 'Submit Course Note' : 'Post Study Suggestion'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
              <button
                type="button"
                onClick={() => setSubmitKind('note')}
                className={`cursor-pointer flex-1 py-1.5 rounded-[8px] text-[0.7813rem] font-semibold ${
                  submitKind === 'note' ? 'bg-[var(--hub-accent)] text-white' : 'text-[var(--hub-text-muted)]'
                }`}
              >
                Course Note
              </button>
              <button
                type="button"
                onClick={() => setSubmitKind('suggestion')}
                className={`cursor-pointer flex-1 py-1.5 rounded-[8px] text-[0.7813rem] font-semibold ${
                  submitKind === 'suggestion' ? 'bg-[var(--hub-accent)] text-white' : 'text-[var(--hub-text-muted)]'
                }`}
              >
                Suggestion / Topic List
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">Course</span>
                  <select
                    value={courseId}
                    onChange={(e) => setCourseId(e.target.value)}
                    className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                  >
                    <option value="">General (All courses)</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.shortLabel || c.name} — {c.code}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">Your Name</span>
                  <input
                    type="text"
                    value={uploaderName}
                    onChange={(e) => setUploaderName(e.target.value)}
                    placeholder="e.g. Rafiul Hasan"
                    className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block sm:col-span-2">
                  <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">Title *</span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      submitKind === 'note'
                        ? 'e.g. Soil Fertility Lecture 1–5 Handnote'
                        : 'e.g. Midterm Important Topics & Short Questions'
                    }
                    className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">
                  {submitKind === 'suggestion' ? 'Suggestion Details / Topics' : 'Short Description (optional)'}
                </span>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Write chapter topics, exam tips, or a short summary..."
                  className="w-full p-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)] resize-y"
                />
              </label>

              {/* Upload or Link */}
              <div className="p-3 rounded-[12px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-[var(--hub-accent)]" />
                    Attach File {submitKind === 'suggestion' ? '(optional)' : ''}
                  </span>
                  {driveConnected ? (
                    <span className="text-[0.6875rem] font-semibold text-[var(--hub-green)] inline-flex items-center gap-1">
                      <Cloud className="w-3 h-3" /> Drive Connected ({maxDriveFileMb} MB)
                    </span>
                  ) : hasBridge ? (
                    <span className="text-[0.6875rem] font-semibold text-[var(--hub-accent)]">
                      Class Drive Bridge (25 MB)
                    </span>
                  ) : (
                    <span className="text-[0.6875rem] text-[var(--hub-text-muted)]">
                      Inline up to 450 KB or connect Drive
                    </span>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="cursor-pointer px-3 py-1.5 rounded-[8px] text-[0.75rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] hover:brightness-95 disabled:opacity-60"
                  >
                    {uploading ? `Uploading ${uploadPct}%...` : pendingUpload ? 'Replace File' : 'Choose File'}
                  </button>
                  {!authUser && onSignIn && (
                    <GoogleSignInButton onClick={onSignIn} label="Sign in for Drive" compact />
                  )}
                  {authUser && !driveConnected && onConnectDrive && (
                    <button
                      type="button"
                      onClick={onConnectDrive}
                      className="cursor-pointer px-2.5 py-1.5 rounded-[8px] text-[0.7188rem] font-semibold border border-[var(--hub-border)] text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)]"
                    >
                      Connect Google Drive
                    </button>
                  )}
                </div>

                {pendingUpload && (
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[8px] bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[0.75rem]">
                    <span className="truncate font-semibold text-[var(--hub-text)]">
                      {pendingUpload.fileName || pendingUpload.title} ({pendingUpload.sizeLabel})
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingUpload(null)}
                      className="cursor-pointer text-[var(--hub-red)] font-semibold shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                )}

                <label className="block pt-1">
                  <span className="text-[0.7188rem] font-medium text-[var(--hub-text-muted)] inline-flex items-center gap-1 mb-1">
                    <Link2 className="w-3 h-3" /> Or paste Google Drive / web link
                  </span>
                  <input
                    type="url"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="w-full h-8 px-2.5 rounded-[8px] bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[0.7813rem] text-[var(--hub-text)]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">Student ID (optional)</span>
                <input
                  type="text"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="e.g. 251-40-123"
                  className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                />
              </label>

              <UploadErrorAlert
                message={error}
                showSignIn={!authUser && /log in|sign in|450 KB|Drive/i.test(error)}
                onSignIn={onSignIn}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--hub-border-subtle)]">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="cursor-pointer px-3.5 py-1.5 rounded-[10px] text-[0.8125rem] font-semibold bg-[var(--hub-surface-soft)] text-[var(--hub-text)]"
              >
                Cancel
              </button>
              <RippleButton
                disabled={saving || uploading}
                onClick={handleSubmit}
                className="px-4 py-1.5 rounded-[10px] text-[0.8125rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)] disabled:opacity-60"
              >
                {saving ? 'Posting...' : submitKind === 'note' ? 'Submit Note' : 'Post Suggestion'}
              </RippleButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowUpDown,
  BookOpenCheck,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Folder,
  Link2,
  NotebookPen,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ContributorProfileTarget,
  Course,
  CustomTabDef,
  ExamType,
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

const EXAM_TYPES: ExamType[] = ['Midterm', 'Final', 'Quiz', 'Lab Exam', 'Other'];

interface QuestionBankViewProps {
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

export function QuestionBankView({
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
}: QuestionBankViewProps) {
  const isAdmin = role === 'admin';
  const hasBridge = Boolean(studentUploadEndpoint.trim().startsWith('https://'));

  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [examFilter, setExamFilter] = useState<ExamType | 'all'>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [activeFolderId, setActiveFolderId] = useState<string>('all');
  const [sortBy, setSortBy] = useState<FileSortOption>('newest');
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  // Upload form
  const [courseId, setCourseId] = useState(courses[0]?.id || '');
  const [title, setTitle] = useState('');
  const [examType, setExamType] = useState<ExamType>('Midterm');
  const [examYear, setExamYear] = useState(String(new Date().getFullYear()));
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

  const questions = useMemo(
    () =>
      items
        .filter((it) => !it.deleted && it.kind === 'question')
        .sort((a, b) => {
          const ya = Number(a.examYear || 0);
          const yb = Number(b.examYear || 0);
          if (yb !== ya) return yb - ya;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }),
    [items]
  );

  const notesCount = useMemo(
    () =>
      items.filter((it) => !it.deleted && (it.kind === 'note' || it.kind === 'suggestion')).length,
    [items]
  );

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    for (const q of questions) {
      if (q.examYear) set.add(q.examYear);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [questions]);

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
      onUpdateFolders([...folders, { id: createFolderId(folderLabel), label: folderLabel, tone: 'purple' }]);
    }
    const targetLabel = existing ? existing.label : folderLabel;
    onUpdateItem?.({ ...item, folderName: targetLabel });
    onToast(`Moved to "${targetLabel}".`);
  };

  const handleFolderDeleted = (folderLabel: string) => {
    if (!onUpdateItem) return;
    const low = folderLabel.trim().toLowerCase();
    for (const it of questions) {
      if ((it.folderName || '').trim().toLowerCase() === low) {
        onUpdateItem({ ...it, folderName: undefined });
      }
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = questions.filter((it) => {
      if (courseFilter !== 'all') {
        if (courseFilter === 'general') {
          if (it.courseId) return false;
        } else if (it.courseId !== courseFilter) {
          return false;
        }
      }
      if (examFilter !== 'all' && it.examType !== examFilter) return false;
      if (yearFilter !== 'all' && it.examYear !== yearFilter) return false;
      if (!matchesFolderFilter(it.folderName, activeFolderId, folders)) return false;
      if (!q) return true;
      const crs = it.courseId ? courseById.get(it.courseId) : undefined;
      return (
        it.title.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        (it.examYear || '').toLowerCase().includes(q) ||
        (it.examType || '').toLowerCase().includes(q) ||
        (it.folderName || '').toLowerCase().includes(q) ||
        it.uploaderName.toLowerCase().includes(q) ||
        (crs?.name.toLowerCase().includes(q) ?? false) ||
        (crs?.code.toLowerCase().includes(q) ?? false)
      );
    });
    return sortFiles(list, sortBy);
  }, [questions, courseFilter, examFilter, yearFilter, activeFolderId, folders, query, courseById, sortBy]);

  const openModal = () => {
    setTitle('');
    setDescription('');
    setLinkUrl('');
    setPendingUpload(null);
    setUploadPct(0);
    setError('');
    setUploaderName(authUser?.displayName || '');
    setStudentId('');
    setExamYear(String(new Date().getFullYear()));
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
            onToast(`Attached ${file.name}.`);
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
        onToast(`Attached ${file.name}.`);
      } else {
        setError('Files over 450 KB require Google Drive upload. Please log in with Google to upload large files, or paste a share link below.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    setError('');
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Please enter a question paper title.');
      return;
    }
    const cleanUrl = linkUrl.trim() ? normalizeUrl(linkUrl.trim()) : '';
    if (cleanUrl && !isSafeHttpUrl(cleanUrl)) {
      setError('Please enter a valid http/https link.');
      return;
    }
    if (!pendingUpload && !cleanUrl) {
      setError('Upload a question PDF/photo or paste a Drive link.');
      return;
    }

    setSaving(true);
    try {
      await onCreateItem({
        kind: 'question',
        semesterId: currentSemesterId,
        courseId: courseId || undefined,
        folderName: activeFolderLabel,
        title: cleanTitle.slice(0, 180),
        description: description.trim().slice(0, 1000),
        fileType: pendingUpload ? pendingUpload.fileType : inferFileType(cleanUrl),
        sizeLabel: pendingUpload ? pendingUpload.sizeLabel : 'Link',
        url: pendingUpload ? pendingUpload.url : cleanUrl,
        downloadUrl: pendingUpload?.downloadUrl,
        driveFileId: pendingUpload?.driveFileId,
        storageProvider: pendingUpload ? pendingUpload.storageProvider : 'link',
        dataContent: pendingUpload?.dataContent,
        fileName: pendingUpload?.fileName,
        mimeType: pendingUpload?.mimeType,
        examType,
        examYear: examYear.trim().slice(0, 12),
        uploaderName: (uploaderName.trim() || authUser?.displayName || 'Student').slice(0, 80),
        uploaderEmail: authUser?.email || undefined,
        uploaderUid: authUser?.uid || 'guest',
        studentId: studentId.trim().slice(0, 40) || undefined,
      });
      setModalOpen(false);
      onToast('Previous question uploaded to Question Bank.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save question.');
    } finally {
      setSaving(false);
    }
  };

  const canDelete = (_it: HubItem) => isAdmin;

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
      onToast(`Downloading ${it.fileName || it.title}`);
    }
  };

  const handleCopy = async (it: HubItem) => {
    const target = it.downloadUrl || it.url;
    if (!target || target.startsWith('#')) return;
    try {
      await navigator.clipboard.writeText(target);
      onToast('Link copied.');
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
            aria-selected={false}
            onClick={() => onSwitchTab('notes')}
            className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-[0.8125rem] font-semibold text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)] transition-colors whitespace-nowrap"
          >
            <NotebookPen className="w-3.5 h-3.5" />
            <span>Notes &amp; Suggestions</span>
            <span className="px-1.5 py-0.5 rounded-full text-[0.6875rem] bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)] tabular-nums">
              {notesCount}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={true}
            className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-[0.8125rem] font-bold bg-[var(--hub-accent)] text-white whitespace-nowrap"
          >
            <BookOpenCheck className="w-3.5 h-3.5" />
            <span>Question Bank</span>
            <span className="px-1.5 py-0.5 rounded-full text-[0.6875rem] bg-white/20 tabular-nums">
              {questions.length}
            </span>
          </button>
        </div>
      )}

      <div className="glass-card px-4 py-3.5 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="w-5 h-5 text-[var(--hub-accent)] shrink-0" />
            <h2 className="text-[1.125rem] font-extrabold tracking-[-0.02em] text-[var(--hub-text)] truncate">
              Previous Question Bank
            </h2>
          </div>
          <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-0.5">
            Past midterms, finals, quizzes, and lab exams organized by course and year.
          </p>
        </div>

        <RippleButton
          onClick={openModal}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-[0.7813rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Upload Question</span>
        </RippleButton>
      </div>

      {/* Filters */}
      <div className="glass-card p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value as ExamType | 'all')}
            aria-label="Filter by exam type"
            className="h-8 px-2.5 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.7813rem] font-semibold text-[var(--hub-text)]"
          >
            <option value="all">All Exam Types</option>
            {EXAM_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            aria-label="Filter by year"
            className="h-8 px-2.5 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.7813rem] font-semibold text-[var(--hub-text)]"
          >
            <option value="all">All Years</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-[0.75rem] text-[var(--hub-text-muted)] shrink-0">
            <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as FileSortOption)}
              aria-label="Sort question papers"
              className="h-8 px-2.5 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.75rem] font-semibold text-[var(--hub-text)]"
            >
              {FILE_SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <div className="relative flex-1 min-w-[180px] max-w-[300px] ml-auto">
            <Search className="w-3.5 h-3.5 text-[var(--hub-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search question papers..."
              className="w-full h-8 pl-8 pr-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)] placeholder:text-[var(--hub-text-muted)] focus:outline-none focus:border-[var(--hub-accent)]"
            />
          </div>
        </div>

        <TabManagerBar
          compact
          showDots
          allLabel="All Courses"
          allId="all"
          allCount={questions.length}
          activeId={courseFilter}
          onSelect={setCourseFilter}
          tabs={[
            ...courses.map((c) => ({
              id: c.id,
              label: c.shortLabel || c.name,
              tone: c.tone,
            })),
            ...customTabs,
          ]}
          counts={Object.fromEntries(
            courses.map((c) => [c.id, questions.filter((it) => it.courseId === c.id).length])
          )}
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
                      { id: `q-tab-${Date.now().toString(36)}`, label, tone },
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
              items={questions}
              onSelectFolder={setActiveFolderId}
              onUpdateFolders={onUpdateFolders}
              onFolderDeleted={handleFolderDeleted}
              onToast={onToast}
            />
          </div>
        )}
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="glass-card p-8 text-center">
          <BookOpenCheck className="w-8 h-8 text-[var(--hub-text-muted)] mx-auto mb-2 opacity-60" />
          <p className="text-[0.9375rem] font-bold text-[var(--hub-text)]">No question papers uploaded yet</p>
          <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-1">
            Upload previous midterm, final, or quiz papers to help everyone prepare.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 hub-cv-auto">
          {filtered.map((it) => {
            const course = it.courseId ? courseById.get(it.courseId) : undefined;
            const tone = getToneStyles(
              it.examType === 'Final' ? 'red' : it.examType === 'Midterm' ? 'blue' : it.examType === 'Lab Exam' ? 'green' : 'purple',
              themeMode
            );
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
                className="glass-card p-3.5 flex items-start gap-3 cursor-pointer hover:bg-[var(--hub-hover-tint)] transition-colors"
              >
                <ResourceTypeBadge type={it.fileType} size="sm" />

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[0.875rem] font-bold text-[var(--hub-text)] leading-snug line-clamp-2">
                      {it.title}
                    </h3>
                    <div className="flex items-center gap-1 shrink-0">
                      {it.examType && (
                        <span
                          className="px-2 py-0.5 rounded-full text-[0.6563rem] font-bold whitespace-nowrap"
                          style={{ backgroundColor: tone.bg, color: tone.text }}
                        >
                          {it.examType}
                        </span>
                      )}
                      {it.examYear && (
                        <span className="px-2 py-0.5 rounded-full text-[0.6563rem] font-bold bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] tabular-nums">
                          {it.examYear}
                        </span>
                      )}
                    </div>
                  </div>

                  {it.description && (
                    <p className="text-[0.7813rem] text-[var(--hub-text-muted)] mt-1 line-clamp-1">
                      {it.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-2 text-[0.7188rem] text-[var(--hub-text-muted)]">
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
                    <span>{it.sizeLabel}</span>
                    <span>{formatShortDate(it.createdAt)}</span>
                  </div>
                </div>

                <div
                  className="flex flex-col sm:flex-row items-center gap-1 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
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
                    onClick={() => handleOpen(it)}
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

      {/* Upload Modal */}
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
                Upload Previous Question
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="block sm:col-span-3">
                  <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">Course</span>
                  <select
                    value={courseId}
                    onChange={(e) => setCourseId(e.target.value)}
                    className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                  >
                    <option value="">General</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.shortLabel || c.name} — {c.code}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block sm:col-span-2">
                  <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">Exam Type</span>
                  <select
                    value={examType}
                    onChange={(e) => setExamType(e.target.value as ExamType)}
                    className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                  >
                    {EXAM_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">Year</span>
                  <input
                    type="text"
                    value={examYear}
                    onChange={(e) => setExamYear(e.target.value)}
                    placeholder="2025"
                    className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)] tabular-nums"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">Title *</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Fall 2025 Midterm Set A Question"
                  className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                />
              </label>

              <div className="p-3 rounded-[12px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-[var(--hub-accent)]" />
                    Question File (PDF / Image / Doc)
                  </span>
                  {driveConnected ? (
                    <span className="text-[0.6875rem] font-semibold text-[var(--hub-green)] inline-flex items-center gap-1">
                      <Cloud className="w-3 h-3" /> Drive ({maxDriveFileMb} MB)
                    </span>
                  ) : hasBridge ? (
                    <span className="text-[0.6875rem] font-semibold text-[var(--hub-accent)]">
                      Class Drive Bridge
                    </span>
                  ) : (
                    <span className="text-[0.6875rem] text-[var(--hub-text-muted)]">Up to 450 KB inline</span>
                  )}
                </div>

                <input ref={fileInputRef} type="file" onChange={handleFileChange} className="hidden" />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="cursor-pointer px-3 py-1.5 rounded-[8px] text-[0.75rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]"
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
                      className="cursor-pointer px-2.5 py-1.5 rounded-[8px] text-[0.7188rem] font-semibold border border-[var(--hub-border)] text-[var(--hub-text)]"
                    >
                      Connect Drive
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
                  <span className="text-[0.7188rem] text-[var(--hub-text-muted)] inline-flex items-center gap-1 mb-1">
                    <Link2 className="w-3 h-3" /> Or paste Google Drive / URL link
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">Your Name</span>
                  <input
                    type="text"
                    value={uploaderName}
                    onChange={(e) => setUploaderName(e.target.value)}
                    placeholder="Student name"
                    className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                  />
                </label>
                <label className="block">
                  <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">Student ID (optional)</span>
                  <input
                    type="text"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="251-40-123"
                    className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">Note (optional)</span>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Teacher name, section, or answer key note"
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
                {saving ? 'Uploading...' : 'Publish Question'}
              </RippleButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

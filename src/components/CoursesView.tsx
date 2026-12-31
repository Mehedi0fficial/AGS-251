import { useState, type ChangeEvent } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Bell,
  BookOpen,
  Building2,
  CalendarPlus,
  ChevronRight,
  Clock,
  Cloud,
  Download,
  ExternalLink,
  Eye,
  Folder,
  GraduationCap,
  Lightbulb,
  Link2,
  Mail,
  Pencil,
  Phone,
  Plus,
  Settings2,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  Course,
  CustomTabDef,
  HubItem,
  Notice,
  PastelTone,
  ResourceFileType,
  ResourceItem,
  Semester,
  ThemeMode,
  TipGuide,
  UsefulLink,
  UserRole,
} from '../types';
import { MAX_INLINE_FILE_BYTES } from '../firebase';
import {
  FILE_SORT_OPTIONS,
  type FileSortOption,
  formatBytes,
  formatCountdown,
  formatShortDate,
  getToneStyles,
  inferFileType,
  normalizeUrl,
  sortFiles,
} from '../utils/hubLogic';
import type { DriveUploadResult } from '../utils/googleDrive';
import type { FilePreviewTarget } from './FilePreviewModal';
import { LeafAccent, ResourceTypeBadge, UsefulLinkIcon, downloadResourceItem } from './Icons';
import { LiveCountdown } from './LiveCountdown';
import { ModalSheet } from './ModalSheet';
import { RippleButton } from './Ripple';
import { TabManagerBar } from './TabManagerBar';
import { UploadErrorAlert } from './UploadErrorAlert';
import {
  FolderBar,
  MoveToFolderButton,
  createFolderId,
  matchesFolderFilter,
} from './FolderBar';

interface CoursesViewProps {
  role: UserRole;
  authUser?: { uid: string; email: string | null; displayName: string | null } | null;
  themeMode: ThemeMode;
  semesters: Semester[];
  currentSemesterId: string;
  courses: Course[];
  notices: Notice[];
  resources: ResourceItem[];
  tips: TipGuide[];
  links: UsefulLink[];
  teachers?: HubItem[];
  nowMs: number;
  selectedCourseId: string | null;
  driveConnected?: boolean;
  maxDriveFileMb?: number;
  allowStudentContributions?: boolean;
  onSignIn?: () => Promise<void> | void;
  onConnectDrive?: () => Promise<void>;
  onUploadDriveFile?: (file: File, onProgress: (pct: number) => void) => Promise<DriveUploadResult>;
  onSelectCourse: (courseId: string | null) => void;
  onSwitchSemester: (semesterId: string) => void;
  onCreateSemester: (
    name: string,
    batchCoursesText: string,
    archiveCurrent: boolean,
    archiveCourseNotices?: boolean
  ) => void;
  onCreateCourse?: (course: Omit<Course, 'id'>) => void;
  onUpdateCourse?: (course: Course) => void;
  onDeleteCourse?: (courseId: string) => void;
  onUpdateSemester?: (semester: Semester) => void;
  onDeleteSemester?: (semesterId: string) => void;
  onReorderSemesters?: (next: Semester[]) => void;
  onToggleArchiveSemester?: (semesterId: string) => void;
  onReorderCourses?: (next: Course[]) => void;
  onAddGlobalCourse?: (name: string, tone?: PastelTone) => Promise<string | null>;
  customResourceTabs?: CustomTabDef[];
  onUpdateCustomResourceTabs?: (next: CustomTabDef[]) => void;
  folders?: CustomTabDef[];
  onUpdateFolders?: (next: CustomTabDef[]) => void;
  onUpdateResource?: (resource: ResourceItem) => void;
  onAddResource: (resource: Omit<ResourceItem, 'id' | 'uploadedAt'>) => void;
  onOpenNotice: (notice: Notice) => void;
  onOpenResource: (resource: ResourceItem) => void;
  onPreviewFile?: (file: FilePreviewTarget) => void;
  onOpenTip: (tip: TipGuide) => void;
  onOpenTeachers?: () => void;
  onOpenContribute: (defaultType?: 'resource' | 'tip' | 'link', courseId?: string) => void;
  onDownloadResource?: (resource: ResourceItem) => void;
  onToast: (msg: string) => void;
}

export function CoursesView({
  role,
  authUser,
  themeMode,
  semesters,
  currentSemesterId,
  courses,
  notices,
  resources,
  tips,
  links,
  teachers = [],
  nowMs,
  selectedCourseId,
  driveConnected = false,
  maxDriveFileMb = 150,
  allowStudentContributions = true,
  onSignIn,
  onConnectDrive,
  onUploadDriveFile,
  onSelectCourse,
  onSwitchSemester,
  onCreateSemester,
  onCreateCourse,
  onUpdateCourse,
  onDeleteCourse,
  onUpdateSemester,
  onDeleteSemester,
  onReorderSemesters,
  onToggleArchiveSemester,
  onReorderCourses,
  onAddGlobalCourse,
  customResourceTabs = [],
  onUpdateCustomResourceTabs,
  folders = [],
  onUpdateFolders,
  onUpdateResource,
  onAddResource,
  onOpenNotice,
  onOpenResource,
  onPreviewFile,
  onOpenTip,
  onOpenTeachers,
  onOpenContribute,
  onDownloadResource,
  onToast,
}: CoursesViewProps) {
  const [newSemOpen, setNewSemOpen] = useState(false);
  const [manageSemesters, setManageSemesters] = useState(false);
  const [manageCourses, setManageCourses] = useState(false);
  const [semName, setSemName] = useState('');
  const [batchText, setBatchText] = useState('');
  const [archiveCurrent, setArchiveCurrent] = useState(true);
  const [archiveCourseNotices, setArchiveCourseNotices] = useState(true);
  const [semError, setSemError] = useState('');

  // Add Course modal
  const [newCourseOpen, setNewCourseOpen] = useState(false);
  const [crsName, setCrsName] = useState('');
  const [crsCode, setCrsCode] = useState('');
  const [crsInstructor, setCrsInstructor] = useState('');
  const [crsCredits, setCrsCredits] = useState(3);
  const [crsTone, setCrsTone] = useState<PastelTone>('green');
  const [crsDesc, setCrsDesc] = useState('');

  // Admin Edit Semester / Course modals
  const [editingSem, setEditingSem] = useState<Semester | null>(null);
  const [editSemName, setEditSemName] = useState('');
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [editCrsName, setEditCrsName] = useState('');
  const [editCrsCode, setEditCrsCode] = useState('');
  const [editCrsInstructor, setEditCrsInstructor] = useState('');
  const [editCrsCredits, setEditCrsCredits] = useState(3);
  const [editCrsTone, setEditCrsTone] = useState<PastelTone>('green');
  const [editCrsDesc, setEditCrsDesc] = useState('');

  const [detailTab, setDetailTab] = useState<'resources' | 'notices' | 'tips' | 'teachers' | 'links'>('resources');
  const [resourceFilter, setResourceFilter] = useState<string>('all');
  const [activeFolderId, setActiveFolderId] = useState<string>('all');
  const [resourceSort, setResourceSort] = useState<FileSortOption>('newest');

  // Add resource modal
  const [addResOpen, setAddResOpen] = useState(false);
  const [resTitle, setResTitle] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resDownloadUrl, setResDownloadUrl] = useState<string | undefined>(undefined);
  const [resDriveFileId, setResDriveFileId] = useState<string | undefined>(undefined);
  const [resType, setResType] = useState<ResourceFileType>('PDF');
  const [resCourseId, setResCourseId] = useState('');
  const [resData, setResData] = useState<string | undefined>(undefined);
  const [resFileName, setResFileName] = useState<string | undefined>(undefined);
  const [resMimeType, setResMimeType] = useState<string | undefined>(undefined);
  const [resSize, setResSize] = useState('External Link');
  const [resError, setResError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);

  const sortedSemesters = [...semesters].sort(
    (a, b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name)
  );
  const currentSem = sortedSemesters.find((s) => s.id === currentSemesterId) || sortedSemesters[0];
  const semCourses = courses
    .filter((c) => c.semesterId === currentSemesterId)
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name));
  const semResources = resources.filter((r) => r.semesterId === currentSemesterId);
  const activeCourse = selectedCourseId ? courses.find((c) => c.id === selectedCourseId) : undefined;

  const moveSemester = (index: number, delta: -1 | 1) => {
    if (!onReorderSemesters) return;
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= sortedSemesters.length) return;
    const next = [...sortedSemesters];
    const [moved] = next.splice(index, 1);
    next.splice(nextIdx, 0, moved);
    onReorderSemesters(next.map((s, i) => ({ ...s, order: i })));
  };

  const moveCourse = (index: number, delta: -1 | 1) => {
    if (!onReorderCourses) return;
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= semCourses.length) return;
    const next = [...semCourses];
    const [moved] = next.splice(index, 1);
    next.splice(nextIdx, 0, moved);
    onReorderCourses(next.map((c, i) => ({ ...c, order: i })));
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (driveConnected && onUploadDriveFile) {
      if (file.size > maxDriveFileMb * 1024 * 1024) {
        setResError(`File must be ${maxDriveFileMb} MB or smaller.`);
        return;
      }
      setResError('');
      setUploading(true);
      setUploadPct(5);
      try {
        const uploaded = await onUploadDriveFile(file, setUploadPct);
        setResFileName(uploaded.fileName);
        setResMimeType(uploaded.mimeType);
        setResSize(uploaded.sizeLabel);
        setResType(uploaded.fileType);
        setResUrl(uploaded.viewUrl);
        setResDownloadUrl(uploaded.downloadUrl);
        setResDriveFileId(uploaded.fileId);
        setResData(undefined);
        if (!resTitle.trim()) {
          setResTitle(uploaded.fileName.replace(/\.[^.]+$/, ''));
        }
        onToast(`Uploaded "${file.name}" to Google Drive.`);
      } catch (err) {
        setResError(err instanceof Error ? err.message : 'Google Drive upload failed.');
      } finally {
        setUploading(false);
        setUploadPct(0);
      }
      return;
    }

    if (file.size > MAX_INLINE_FILE_BYTES) {
      setResError(
        !authUser
          ? 'Files over 450 KB require Google Drive upload. Please log in with Google to upload large files, or paste a share link below.'
          : `Connect Google Drive to upload big files (up to ${maxDriveFileMb} MB), or upload a file under 450 KB / paste a share link below.`
      );
      return;
    }

    setResError('');
    setResFileName(file.name);
    setResMimeType(file.type || 'application/octet-stream');
    setResSize(formatBytes(file.size));
    setResType(inferFileType(file.name));
    setResDriveFileId(undefined);
    setResDownloadUrl(undefined);
    if (!resTitle.trim()) {
      setResTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setResData(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateSemesterSubmit = () => {
    if (!semName.trim()) {
      setSemError('Please enter a semester name (e.g., Spring 2027).');
      return;
    }
    setSemError('');
    onCreateSemester(
      semName.trim(),
      batchText,
      archiveCurrent,
      archiveCurrent ? archiveCourseNotices : false
    );
    setSemName('');
    setBatchText('');
    setNewSemOpen(false);
  };

  const handleCreateCourseSubmit = () => {
    if (!crsName.trim() || !onCreateCourse) return;
    const words = crsName.trim().split(/\s+/);
    onCreateCourse({
      semesterId: currentSemesterId,
      name: crsName.trim(),
      code: crsCode.trim() || `AGRI-${100 + semCourses.length + 1}`,
      shortLabel: words.length > 2 ? words.slice(0, 2).join(' ') : crsName.trim(),
      tone: crsTone,
      instructor: crsInstructor.trim() || 'Department Faculty',
      credits: Number(crsCredits) || 3,
      description: crsDesc.trim() || `Course materials and updates for ${crsName.trim()}.`,
    });
    setCrsName('');
    setCrsCode('');
    setCrsInstructor('');
    setCrsDesc('');
    setNewCourseOpen(false);
  };

  const openEditSemesterModal = (sem: Semester) => {
    setEditingSem(sem);
    setEditSemName(sem.name);
  };

  const handleSaveEditSemester = () => {
    if (!editingSem || !onUpdateSemester || !editSemName.trim()) return;
    onUpdateSemester({ ...editingSem, name: editSemName.trim() });
    setEditingSem(null);
  };

  const openEditCourseModal = (crs: Course) => {
    setEditingCourse(crs);
    setEditCrsName(crs.name);
    setEditCrsCode(crs.code);
    setEditCrsInstructor(crs.instructor);
    setEditCrsCredits(crs.credits);
    setEditCrsTone(crs.tone);
    setEditCrsDesc(crs.description);
  };

  const handleSaveEditCourse = () => {
    if (!editingCourse || !onUpdateCourse || !editCrsName.trim()) return;
    const cleanName = editCrsName.trim();
    const words = cleanName.split(/\s+/);
    onUpdateCourse({
      ...editingCourse,
      name: cleanName,
      code: editCrsCode.trim() || editingCourse.code,
      shortLabel: words.length > 2 ? words.slice(0, 2).join(' ') : cleanName,
      instructor: editCrsInstructor.trim() || 'Department Faculty',
      credits: Number(editCrsCredits) || 3,
      tone: editCrsTone,
      description: editCrsDesc.trim() || editingCourse.description,
    });
    setEditingCourse(null);
  };

  const handleAddResourceSubmit = () => {
    if (uploading) return;
    if (!resTitle.trim()) {
      setResError('Please enter a resource title.');
      return;
    }
    if (!resData && !resUrl.trim()) {
      setResError('Upload a file or paste an external Drive/OneDrive link.');
      return;
    }
    const activeFolderLabel =
      activeFolderId !== 'all' && activeFolderId !== '__unfiled__'
        ? folders.find((f) => f.id === activeFolderId)?.label
        : undefined;
    onAddResource({
      semesterId: currentSemesterId,
      courseId: resCourseId || activeCourse?.id || undefined,
      folderName: activeFolderLabel,
      title: resTitle.trim(),
      description: resDesc.trim() || 'Uploaded course resource.',
      fileType:
        resData || resDriveFileId
          ? resType
          : inferFileType(resUrl) === 'LINK'
            ? resType
            : inferFileType(resUrl),
      sizeLabel: resData || resDriveFileId ? resSize : resUrl.trim() ? 'External Link' : resSize,
      url: resUrl.trim() ? normalizeUrl(resUrl) : '',
      downloadUrl: resDownloadUrl,
      driveFileId: resDriveFileId,
      storageProvider: resDriveFileId ? 'drive' : resData ? 'inline' : 'link',
      dataContent: resData,
      fileName: resFileName,
      mimeType: resMimeType,
      uploadedBy: role === 'admin' ? 'Admin' : 'Student',
      featured: false,
    });
    setResTitle('');
    setResDesc('');
    setResUrl('');
    setResDownloadUrl(undefined);
    setResDriveFileId(undefined);
    setResData(undefined);
    setResFileName(undefined);
    setResMimeType(undefined);
    setResSize('External Link');
    setResError('');
    setAddResOpen(false);
  };

  const handleMoveToFolder = (res: ResourceItem, folderLabel: string | undefined) => {
    onUpdateResource?.({ ...res, folderName: folderLabel });
    onToast(folderLabel ? `Moved to "${folderLabel}".` : 'Removed from folder.');
  };

  const handleCreateFolderAndMove = (res: ResourceItem, folderLabel: string) => {
    const existing = folders.find((f) => f.label.trim().toLowerCase() === folderLabel.toLowerCase());
    if (!existing && onUpdateFolders) {
      onUpdateFolders([...folders, { id: createFolderId(folderLabel), label: folderLabel, tone: 'blue' }]);
    }
    const targetLabel = existing ? existing.label : folderLabel;
    onUpdateResource?.({ ...res, folderName: targetLabel });
    onToast(`Moved to "${targetLabel}".`);
  };

  const handleFolderDeleted = (folderLabel: string) => {
    if (!onUpdateResource) return;
    const low = folderLabel.trim().toLowerCase();
    for (const r of resources) {
      if ((r.folderName || '').trim().toLowerCase() === low) {
        onUpdateResource({ ...r, folderName: undefined });
      }
    }
  };

  // --- COURSE DETAIL PAGE ---
  if (activeCourse) {
    const courseSem = semesters.find((s) => s.id === activeCourse.semesterId);
    const isArchivedCourseSem = courseSem?.status === 'archived';
    const courseResAll = resources.filter((r) => r.courseId === activeCourse.id);
    const courseRes = sortFiles(
      courseResAll.filter((r) => matchesFolderFilter(r.folderName, activeFolderId, folders)),
      resourceSort
    );
    const courseNotices = notices.filter(
      (n) => !n.deleted && n.courseId === activeCourse.id && (isArchivedCourseSem || !n.archived)
    );
    const courseTips = tips.filter((t) => t.courseId === activeCourse.id);
    const courseTeachers = teachers.filter((t) => !t.deleted && t.courseId === activeCourse.id);
    const courseLinks = links.filter((l) => l.courseId === activeCourse.id || l.category === 'Research');

    const categoryCards: Array<{
      id: 'resources' | 'notices' | 'tips' | 'teachers' | 'links';
      label: string;
      count: number;
      tone: 'blue' | 'green' | 'amber' | 'purple' | 'red';
      icon: typeof BookOpen;
    }> = [
      { id: 'resources', label: 'Resources', count: courseResAll.length, tone: 'blue', icon: BookOpen },
      { id: 'notices', label: 'Notices', count: courseNotices.length, tone: 'green', icon: Bell },
      { id: 'tips', label: 'Tips & Guides', count: courseTips.length, tone: 'amber', icon: Lightbulb },
      { id: 'teachers', label: 'Teachers', count: courseTeachers.length, tone: 'purple', icon: GraduationCap },
      { id: 'links', label: 'Links', count: courseLinks.length, tone: 'red', icon: Link2 },
    ];

    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <RippleButton
            onClick={() => onSelectCourse(null)}
            className="inline-flex items-center gap-1.5 text-[0.8438rem] font-semibold text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] px-3 py-1.5 -ml-3 rounded-full hover:bg-[var(--hub-hover-tint)] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Courses</span>
          </RippleButton>
          <div className="flex flex-wrap items-center gap-2">
            {role === 'admin' && onUpdateCourse && (
              <RippleButton
                onClick={() => openEditCourseModal(activeCourse)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.75rem] font-semibold hover:brightness-95"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Course</span>
              </RippleButton>
            )}
            {onDeleteCourse && (
              <RippleButton
                onClick={() => {
                  onDeleteCourse(activeCourse.id);
                  onSelectCourse(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--hub-red-soft)] text-[var(--hub-red)] text-[0.75rem] font-semibold hover:brightness-95"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Course</span>
              </RippleButton>
            )}
          </div>
        </div>

        {/* Botanical / Green Glass Course Banner */}
        <section
          className="hub-stagger relative overflow-hidden rounded-[26px] p-6 md:p-8 text-white border border-white/25 shadow-[0_18px_40px_-14px_rgba(22,101,52,0.42)]"
          style={{
            background:
              themeMode === 'dark'
                ? 'linear-gradient(125deg, rgba(16, 78, 42, 0.92) 0%, rgba(22, 128, 62, 0.85) 58%, rgba(45, 138, 86, 0.78) 100%)'
                : 'linear-gradient(125deg, #166534 0%, #1d9a4a 58%, #3aa866 100%)',
          }}
        >
          <div className="relative z-10 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[0.7813rem] font-semibold bg-white/18 backdrop-blur-md border border-white/25 px-3 py-1 rounded-full tabular-nums">
              <span>{activeCourse.code}</span>
              <span aria-hidden="true">·</span>
              <span>{activeCourse.credits} Credits</span>
            </div>
            <h1 className="mt-3 text-[1.625rem] md:text-[2rem] font-bold tracking-tight leading-tight">
              {activeCourse.name}
            </h1>
            <p className="mt-2 text-[0.9063rem] text-white/90 leading-relaxed max-w-xl">
              {activeCourse.description}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3 text-[0.8125rem] text-white/90">
              <span>Instructor: <strong className="text-white">{activeCourse.instructor}</strong></span>
              <span aria-hidden="true">·</span>
              <span>{semesters.find((s) => s.id === activeCourse.semesterId)?.name}</span>
            </div>
          </div>
          <LeafAccent className="w-40 h-32 absolute -bottom-3 right-3 opacity-70 pointer-events-none" />
        </section>

        {/* 5 Translucent Frosted Category Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {categoryCards.map((c, idx) => {
            const Icon = c.icon;
            const active = detailTab === c.id;
            const tStyle = getToneStyles(c.tone, themeMode);
            return (
              <RippleButton
                key={c.id}
                onClick={() => setDetailTab(c.id)}
                style={{
                  backgroundColor: tStyle.bg,
                  borderColor: active ? 'var(--hub-accent)' : tStyle.softBorder,
                  boxShadow: 'var(--hub-shadow-card)',
                  ['--stagger' as string]: idx + 1,
                }}
                className={`hub-stagger hub-card-hover backdrop-blur-xl rounded-[18px] p-3.5 text-left border transition-all ${
                  active ? 'ring-2 ring-[var(--hub-accent)]/30' : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="w-9 h-9 rounded-[12px] flex items-center justify-center"
                    style={{ backgroundColor: tStyle.iconBg, color: tStyle.text }}
                  >
                    <Icon className="w-4.5 h-4.5" />
                  </span>
                  <span className="text-[1.125rem] font-bold text-[var(--hub-text)] tabular-nums">{c.count}</span>
                </div>
                <div className="mt-2.5 text-[0.875rem] font-bold text-[var(--hub-text)]">{c.label}</div>
              </RippleButton>
            );
          })}
        </div>

        {/* Active Section Body */}
        <section className="hub-card rounded-[22px] p-[var(--hub-card-pad)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h2 className="text-[1.0625rem] font-bold text-[var(--hub-text)]">
              {categoryCards.find((c) => c.id === detailTab)?.label}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {detailTab === 'resources' && courseRes.length > 0 && (
                <label className="inline-flex items-center gap-1.5 text-[0.75rem] text-[var(--hub-text-muted)] shrink-0">
                  <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                  <select
                    value={resourceSort}
                    onChange={(e) => setResourceSort(e.target.value as FileSortOption)}
                    aria-label="Sort course files"
                    className="h-8 px-2.5 rounded-[10px] bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[0.75rem] font-semibold text-[var(--hub-text)]"
                  >
                    {FILE_SORT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <RippleButton
                onClick={() => {
                  if (detailTab === 'teachers' && onOpenTeachers) {
                    onOpenTeachers();
                  } else if (detailTab === 'resources') {
                    setResCourseId(activeCourse.id);
                    setAddResOpen(true);
                  } else {
                    onOpenContribute(
                      detailTab === 'tips' ? 'tip' : detailTab === 'links' ? 'link' : 'resource',
                      activeCourse.id
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)] transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {detailTab === 'teachers'
                    ? 'Add / View Directory'
                    : detailTab === 'resources'
                      ? 'Upload Resource'
                      : 'Contribute'}
                </span>
              </RippleButton>
            </div>
          </div>

          {detailTab === 'resources' && (
            <div className="space-y-3">
              {onUpdateFolders && (
                <FolderBar
                  folders={folders}
                  activeFolderId={activeFolderId}
                  items={courseResAll}
                  onSelectFolder={setActiveFolderId}
                  onUpdateFolders={onUpdateFolders}
                  onFolderDeleted={handleFolderDeleted}
                  onToast={onToast}
                />
              )}
              {courseRes.length === 0 ? (
                <p className="py-8 text-center text-[0.875rem] text-[var(--hub-text-muted)]">
                  {activeFolderId === 'all'
                    ? `No files uploaded for ${activeCourse.name} yet.`
                    : 'No files in this folder yet.'}
                </p>
              ) : (
                <ul className="divide-y divide-[var(--hub-border)]">
                  {courseRes.map((res) => (
                    <li key={res.id} className="py-3 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenResource(res)}
                        className="cursor-pointer flex items-center gap-3 min-w-0 flex-1 text-left group"
                      >
                        <ResourceTypeBadge type={res.fileType} />
                        <div className="min-w-0">
                          <div className="text-[0.9063rem] font-bold text-[var(--hub-text)] truncate group-hover:text-[var(--hub-accent)]">
                            {res.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 text-[0.75rem] text-[var(--hub-text-muted)] tabular-nums">
                            <span>{res.fileType} • {res.sizeLabel} • {formatShortDate(res.uploadedAt)}</span>
                            {res.folderName && activeFolderId === 'all' && (
                              <span className="inline-flex items-center gap-1 text-[var(--hub-amber)] font-semibold">
                                <Folder className="w-3 h-3" />
                                <span>{res.folderName}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                      {onUpdateResource && (
                        <MoveToFolderButton
                          currentFolder={res.folderName}
                          folders={folders}
                          onMove={(folderLabel) => handleMoveToFolder(res, folderLabel)}
                          onCreateAndMove={(folderLabel) => handleCreateFolderAndMove(res, folderLabel)}
                        />
                      )}
                      {onPreviewFile && res.fileType !== 'LINK' && (
                        <RippleButton
                          aria-label={`Preview ${res.title}`}
                          title="Preview file"
                          onClick={() =>
                            onPreviewFile({
                              title: res.title,
                              fileType: res.fileType,
                              sizeLabel: res.sizeLabel,
                              url: res.url,
                              downloadUrl: res.downloadUrl,
                              driveFileId: res.driveFileId,
                              dataContent: res.dataContent,
                              fileName: res.fileName,
                              mimeType: res.mimeType,
                            })
                          }
                          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)] hover:text-[var(--hub-accent)]"
                        >
                          <Eye className="w-4 h-4" />
                        </RippleButton>
                      )}
                      <RippleButton
                        aria-label={`Download ${res.title}`}
                        onClick={() => {
                          const r = downloadResourceItem(res);
                          if (r === 'downloaded') {
                            onDownloadResource?.(res);
                            onToast(`Downloaded ${res.fileName || res.title}`);
                          } else if (r === 'opened') {
                            onDownloadResource?.(res);
                            onToast(`Opened ${res.title}`);
                          }
                        }}
                        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]"
                      >
                        {res.fileType === 'LINK' ? <ExternalLink className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                      </RippleButton>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {detailTab === 'notices' && (
            courseNotices.length === 0 ? (
              <p className="py-8 text-center text-[0.875rem] text-[var(--hub-text-muted)]">
                No {isArchivedCourseSem ? 'recorded' : 'active'} notices for {activeCourse.name}.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--hub-border)]">
                {courseNotices.map((n) => {
                  const cd = !n.archived ? formatCountdown(n.expiresAt, nowMs) : null;
                  return (
                    <li key={n.id}>
                      <RippleButton
                        onClick={() => onOpenNotice(n)}
                        className="w-full text-left py-3 px-2 -mx-2 rounded-xl hover:bg-[var(--hub-hover-tint)] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-[0.9063rem] font-bold text-[var(--hub-text)]">{n.title}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.75rem] text-[var(--hub-text-muted)] tabular-nums">
                            <span>{formatShortDate(n.publishedAt)}</span>
                            {n.archived && (
                              <span className="font-semibold text-[var(--hub-text-muted)]">
                                · Archived
                              </span>
                            )}
                            {n.deadlineAt && !n.archived && (
                              <LiveCountdown expiresAt={n.deadlineAt} prefix="Due in" compact />
                            )}
                            {cd && !cd.expired && (
                              <span
                                className="inline-flex items-center gap-1 font-semibold"
                                style={{ color: 'var(--hub-amber)' }}
                              >
                                <Clock className="w-3 h-3" /> {cd.label}
                              </span>
                            )}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[var(--hub-text-muted)] shrink-0" />
                      </RippleButton>
                    </li>
                  );
                })}
              </ul>
            )
          )}

          {detailTab === 'tips' && (
            courseTips.length === 0 ? (
              <p className="py-8 text-center text-[0.875rem] text-[var(--hub-text-muted)]">
                No tips posted for {activeCourse.name} yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {courseTips.map((t) => {
                  const tone = getToneStyles(t.tone, themeMode);
                  return (
                    <RippleButton
                      key={t.id}
                      onClick={() => onOpenTip(t)}
                      style={{
                        backgroundColor: tone.bg,
                        borderColor: tone.softBorder,
                      }}
                      className="rounded-[20px] p-4 text-left border backdrop-blur-lg hover:brightness-[1.02] transition"
                    >
                      <div className="text-[0.75rem] font-semibold" style={{ color: tone.text }}>
                        {t.category}
                      </div>
                      <div className="mt-1 text-[0.9375rem] font-bold text-[var(--hub-text)]">{t.title}</div>
                      <p className="mt-1 text-[0.8125rem] text-[var(--hub-text-muted)] line-clamp-2">{t.summary}</p>
                    </RippleButton>
                  );
                })}
              </div>
            )
          )}

          {detailTab === 'teachers' && (
            courseTeachers.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-[0.875rem] text-[var(--hub-text-muted)]">
                  No teacher contact details added for {activeCourse.name} yet.
                </p>
                {onOpenTeachers && (
                  <RippleButton
                    onClick={onOpenTeachers}
                    className="mt-3 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.8125rem] font-semibold"
                  >
                    <GraduationCap className="w-4 h-4" />
                    <span>Open Teachers Directory</span>
                  </RippleButton>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-[var(--hub-border)]">
                {courseTeachers.map((t) => (
                  <li key={t.id} className="py-3 flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-[0.9375rem] font-bold text-[var(--hub-text)]">{t.title}</span>
                      {t.designation && (
                        <span className="text-[0.7813rem] font-semibold text-[var(--hub-accent)]">{t.designation}</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.7813rem] text-[var(--hub-text-muted)]">
                      {t.email && (
                        <a href={`mailto:${t.email}`} className="inline-flex items-center gap-1 text-[var(--hub-accent)] hover:underline">
                          <Mail className="w-3.5 h-3.5" /> {t.email}
                        </a>
                      )}
                      {t.phone && (
                        <a href={`tel:${t.phone}`} className="inline-flex items-center gap-1 tabular-nums text-[var(--hub-text)] hover:text-[var(--hub-accent)]">
                          <Phone className="w-3.5 h-3.5" /> {t.phone}
                        </a>
                      )}
                      {t.officeRoom && (
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5" /> {t.officeRoom}
                        </span>
                      )}
                      {t.officeHours && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> {t.officeHours}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )
          )}

          {detailTab === 'links' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {courseLinks.map((lnk) => {
                const tone = getToneStyles(lnk.tone, themeMode);
                return (
                  <a
                    key={lnk.id}
                    href={lnk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col items-center gap-2.5 p-3 rounded-2xl hover:bg-[var(--hub-hover-tint)] transition-colors group"
                  >
                    <div
                      className="w-16 h-16 rounded-[20px] flex items-center justify-center border shadow-sm group-hover:-translate-y-0.5 transition-transform"
                      style={{ backgroundColor: tone.bg, color: tone.text, borderColor: tone.softBorder }}
                    >
                      <UsefulLinkIcon iconKey={lnk.iconKey} className="w-7 h-7" />
                    </div>
                    <span className="text-[0.8125rem] font-semibold text-center text-[var(--hub-text)] leading-snug">
                      {lnk.name}
                    </span>
                  </a>
                );
              })}
            </div>
          )}
        </section>

        {/* Upload Resource Modal */}
        <ModalSheet
          open={addResOpen}
          onClose={() => setAddResOpen(false)}
          title="Add Course Resource"
          subtitle={
            driveConnected
              ? `Upload directly to Google Drive (up to ${maxDriveFileMb} MB) or paste a link.`
              : 'Upload files up to 450 KB directly with no login, or paste a share link for larger files (150 MB+).'
          }
          footer={
            <div className="flex justify-end gap-2.5">
              <RippleButton
                onClick={() => setAddResOpen(false)}
                className="px-4 py-2 rounded-full text-[0.8438rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)]"
              >
                Cancel
              </RippleButton>
              <RippleButton
                disabled={uploading}
                onClick={handleAddResourceSubmit}
                className="px-5 py-2 rounded-full text-[0.8438rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)] disabled:opacity-60"
              >
                {uploading ? `Uploading ${uploadPct}%...` : 'Save Resource'}
              </RippleButton>
            </div>
          }
        >
          <div className="flex flex-col gap-4">
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Title *</span>
              <input
                type="text"
                value={resTitle}
                onChange={(e) => setResTitle(e.target.value)}
                placeholder="e.g., Lab 3 — Soil Texture Sheet"
                className="mt-1.5 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem] focus:outline-none focus:ring-2 focus:ring-[var(--hub-accent)]/35"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Course</span>
                <select
                  value={resCourseId || activeCourse.id}
                  onChange={(e) => setResCourseId(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
                >
                  <option value="">General (All Courses)</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Type</span>
                <select
                  value={resType}
                  onChange={(e) => setResType(e.target.value as ResourceFileType)}
                  className="mt-1.5 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
                >
                  <option value="PDF">PDF</option>
                  <option value="PPTX">PPTX</option>
                  <option value="DOCX">DOCX</option>
                  <option value="LINK">External Link</option>
                </select>
              </label>
            </div>
            <label className="block">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">
                  {driveConnected ? `Upload File to Google Drive (up to ${maxDriveFileMb} MB)` : 'Upload File'}
                </span>
                {role === 'admin' && !driveConnected && onConnectDrive && (
                  <button
                    type="button"
                    onClick={() => void onConnectDrive()}
                    className="cursor-pointer inline-flex items-center gap-1 text-[0.75rem] font-semibold text-[var(--hub-accent)] hover:underline"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>Connect Drive for Big Files</span>
                  </button>
                )}
              </div>
              <div className="mt-1.5 flex items-center gap-3 p-3 rounded-xl border border-dashed border-[var(--hub-border)] bg-[var(--hub-surface-soft)]">
                <Upload className="w-5 h-5 text-[var(--hub-accent)] shrink-0" />
                <input type="file" disabled={uploading} onChange={handleFileChange} className="text-[0.8125rem] flex-1 min-w-0" />
              </div>
              {uploading && (
                <div className="mt-2 w-full h-2 rounded-full bg-[var(--hub-surface-soft)] overflow-hidden">
                  <div className="h-full bg-[var(--hub-accent)] transition-all" style={{ width: `${uploadPct}%` }} />
                </div>
              )}
              {resFileName && (
                <p className="mt-1 text-[0.75rem] text-[var(--hub-green)] font-medium">
                  Attached: {resFileName} ({resSize}){resDriveFileId ? ' · Google Drive' : ''}
                </p>
              )}
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">External URL (Drive / OneDrive)</span>
              <input
                type="url"
                value={resUrl}
                onChange={(e) => setResUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="mt-1.5 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem] focus:outline-none focus:ring-2 focus:ring-[var(--hub-accent)]/35"
              />
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Short Description</span>
              <textarea
                rows={2}
                value={resDesc}
                onChange={(e) => setResDesc(e.target.value)}
                placeholder="Notes about what is inside this file..."
                className="mt-1.5 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem] focus:outline-none focus:ring-2 focus:ring-[var(--hub-accent)]/35"
              />
            </label>
            {resError && <p className="text-[0.8125rem] text-[var(--hub-red)] font-medium">{resError}</p>}
          </div>
        </ModalSheet>

        {/* Admin Edit Course Modal (detail view) */}
        <ModalSheet
          open={Boolean(editingCourse)}
          onClose={() => setEditingCourse(null)}
          title="Edit Course"
          subtitle="Update course name, code, instructor, credits, or color tone."
          footer={
            <div className="flex justify-end gap-2.5">
              <RippleButton
                onClick={() => setEditingCourse(null)}
                className="px-4 py-2 rounded-full text-[0.8438rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)]"
              >
                Cancel
              </RippleButton>
              <RippleButton
                onClick={handleSaveEditCourse}
                className="px-5 py-2 rounded-full text-[0.8438rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)]"
              >
                Save Changes
              </RippleButton>
            </div>
          }
        >
          <div className="flex flex-col gap-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Course Name *</span>
                <input
                  type="text"
                  value={editCrsName}
                  onChange={(e) => setEditCrsName(e.target.value)}
                  className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
                />
              </label>
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Course Code</span>
                <input
                  type="text"
                  value={editCrsCode}
                  onChange={(e) => setEditCrsCode(e.target.value)}
                  className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Instructor</span>
                <input
                  type="text"
                  value={editCrsInstructor}
                  onChange={(e) => setEditCrsInstructor(e.target.value)}
                  className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
                />
              </label>
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Credits</span>
                <input
                  type="number"
                  min={0}
                  max={12}
                  value={editCrsCredits}
                  onChange={(e) => setEditCrsCredits(Number(e.target.value))}
                  className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
                />
              </label>
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Color Tone</span>
                <select
                  value={editCrsTone}
                  onChange={(e) => setEditCrsTone(e.target.value as PastelTone)}
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.875rem]"
                >
                  <option value="green">Green</option>
                  <option value="blue">Blue</option>
                  <option value="amber">Amber</option>
                  <option value="purple">Purple</option>
                  <option value="red">Red</option>
                </select>
              </label>
            </div>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Description</span>
              <textarea
                rows={2}
                value={editCrsDesc}
                onChange={(e) => setEditCrsDesc(e.target.value)}
                className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
              />
            </label>
          </div>
        </ModalSheet>
      </div>
    );
  }

  // --- COURSES & RESOURCES OVERVIEW ---
  const filteredResources = sortFiles(
    (resourceFilter === 'all'
      ? semResources
      : resourceFilter === 'general'
        ? semResources.filter((r) => !r.courseId)
        : semResources.filter((r) => r.courseId === resourceFilter)
    ).filter((r) => matchesFolderFilter(r.folderName, activeFolderId, folders)),
    resourceSort
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Header & Semester Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[1.5rem] md:text-[1.625rem] font-bold tracking-tight text-[var(--hub-text)]">
            Courses & Files
          </h1>
          <p className="text-[0.875rem] text-[var(--hub-text-muted)] mt-0.5 flex flex-wrap items-center gap-1.5">
            <span>{currentSem?.name} • {semCourses.length} courses {currentSem?.status === 'archived' ? '(Archived)' : ''}</span>
            {role === 'admin' && currentSem && onUpdateSemester && (
              <button
                type="button"
                onClick={() => openEditSemesterModal(currentSem)}
                title={`Rename ${currentSem.name}`}
                aria-label={`Rename ${currentSem.name}`}
                className="cursor-pointer inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.7188rem] font-semibold hover:brightness-95"
              >
                <Pencil className="w-3 h-3" />
                <span>Rename Semester</span>
              </button>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-full hub-card">
            {sortedSemesters.map((s, idx) => {
              const active = s.id === currentSemesterId;
              if (manageSemesters) {
                return (
                  <div
                    key={s.id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.75rem]"
                  >
                    {s.status === 'archived' && <Archive className="w-3 h-3 text-[var(--hub-text-muted)]" />}
                    <button
                      type="button"
                      onClick={() => onSwitchSemester(s.id)}
                      className="font-semibold text-[var(--hub-text)] whitespace-nowrap"
                    >
                      {s.name}
                    </button>
                    {onReorderSemesters && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveSemester(idx, -1)}
                          title="Move semester left"
                          className="p-0.5 rounded-full hover:bg-[var(--hub-hover-tint)] disabled:opacity-30"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sortedSemesters.length - 1}
                          onClick={() => moveSemester(idx, 1)}
                          title="Move semester right"
                          className="p-0.5 rounded-full hover:bg-[var(--hub-hover-tint)] disabled:opacity-30"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </>
                    )}
                    {role === 'admin' && onUpdateSemester && (
                      <button
                        type="button"
                        onClick={() => openEditSemesterModal(s)}
                        title={`Rename ${s.name}`}
                        className="cursor-pointer p-0.5 rounded-full text-[var(--hub-accent)] hover:bg-[var(--hub-accent-soft)]"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}
                    {onToggleArchiveSemester && (
                      <button
                        type="button"
                        onClick={() => onToggleArchiveSemester(s.id)}
                        title={s.status === 'archived' ? 'Unarchive semester' : 'Archive semester'}
                        className="p-0.5 rounded-full text-[var(--hub-accent)] hover:bg-[var(--hub-accent-soft)]"
                      >
                        {s.status === 'archived' ? (
                          <ArchiveRestore className="w-3 h-3" />
                        ) : (
                          <Archive className="w-3 h-3" />
                        )}
                      </button>
                    )}
                    {onDeleteSemester && sortedSemesters.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteSemester(s.id)}
                        title={`Delete ${s.name}`}
                        className="p-0.5 rounded-full text-[var(--hub-red)] hover:bg-[var(--hub-red-soft)]"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              }
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSwitchSemester(s.id)}
                  className={`cursor-pointer px-3.5 py-1.5 rounded-full text-[0.8125rem] font-semibold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    active
                      ? 'glass-active-pill text-[var(--hub-accent)]'
                      : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                  }`}
                >
                  {s.status === 'archived' && <Archive className="w-3.5 h-3.5" />}
                  <span>{s.name}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setManageSemesters((v) => !v)}
              title="Manage semesters (reorder, archive, delete)"
              className={`cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[0.75rem] font-semibold transition-colors whitespace-nowrap ${
                manageSemesters
                  ? 'bg-[var(--hub-accent)] text-white'
                  : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{manageSemesters ? 'Done' : 'Edit'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(onCreateCourse || onAddGlobalCourse) && (
              <RippleButton
                onClick={() => setNewCourseOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.8438rem] font-semibold hover:brightness-95 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add Course</span>
              </RippleButton>
            )}
            <RippleButton
              onClick={() => setNewSemOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8438rem] font-semibold hover:bg-[var(--hub-accent-hover)] transition-colors whitespace-nowrap shrink-0"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>Start New Semester</span>
            </RippleButton>
          </div>
        </div>
      </div>

      {/* Compact Courses List View */}
      {semCourses.length === 0 ? (
        <div className="hub-card rounded-[20px] p-10 text-center">
          <p className="text-[0.9375rem] font-semibold text-[var(--hub-text)]">No courses in {currentSem?.name} yet</p>
          <p className="text-[0.8438rem] text-[var(--hub-text-muted)] mt-1">
            Use Add Course or Start New Semester to add courses quickly.
          </p>
        </div>
      ) : (
        <section className="hub-card rounded-[20px] overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--hub-border)] bg-[var(--hub-surface-soft)]/50">
            <span className="text-[0.75rem] font-bold uppercase tracking-wider text-[var(--hub-text-muted)]">
              Courses ({semCourses.length})
            </span>
            <button
              type="button"
              onClick={() => setManageCourses((v) => !v)}
              className={`cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[0.7188rem] font-semibold transition-colors ${
                manageCourses
                  ? 'bg-[var(--hub-accent)] text-white'
                  : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)]'
              }`}
            >
              <Settings2 className="w-3 h-3" />
              <span>{manageCourses ? 'Done' : role === 'admin' ? 'Edit / Reorder / Delete' : 'Reorder'}</span>
            </button>
          </div>
          <ul className="divide-y divide-[var(--hub-border)]">
            {semCourses.map((course, idx) => {
              const tone = getToneStyles(course.tone, themeMode);
              const fileCount = resources.filter((r) => r.courseId === course.id).length;
              const isArchivedSem = currentSem?.status === 'archived';
              const ntcCount = notices.filter(
                (n) => !n.deleted && n.courseId === course.id && (isArchivedSem || !n.archived)
              ).length;
              const teacherCount = teachers.filter(
                (t) => !t.deleted && t.courseId === course.id
              ).length;

              return (
                <li key={course.id} className="flex items-center">
                  <RippleButton
                    onClick={() => {
                      setDetailTab('resources');
                      onSelectCourse(course.id);
                    }}
                    className="flex-1 min-w-0 px-4 py-3 text-left flex items-center gap-3 hover:bg-[var(--hub-hover-tint)] transition-colors group"
                  >
                    <span
                      className="w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0 border"
                      style={{ backgroundColor: tone.bg, color: tone.text, borderColor: tone.softBorder }}
                    >
                      <BookOpen className="w-4 h-4" />
                    </span>

                    <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-[0.9375rem] font-bold text-[var(--hub-text)] group-hover:text-[var(--hub-accent)] transition-colors truncate">
                            {course.name}
                          </span>
                          <span className="text-[0.75rem] font-semibold text-[var(--hub-text-muted)] tabular-nums shrink-0">
                            {course.code}
                          </span>
                        </div>
                        <div className="text-[0.75rem] text-[var(--hub-text-muted)] truncate">
                          {course.instructor} · {course.credits} cr
                        </div>
                      </div>

                      <div className="flex items-center gap-3 text-[0.75rem] font-medium text-[var(--hub-text-muted)] tabular-nums shrink-0 whitespace-nowrap">
                        <span>{fileCount} files</span>
                        <span>·</span>
                        <span>{ntcCount} notices</span>
                        {teacherCount > 0 && (
                          <>
                            <span className="hidden md:inline">·</span>
                            <span className="hidden md:inline">{teacherCount} teachers</span>
                          </>
                        )}
                      </div>
                    </div>

                    {!manageCourses && (
                      <ChevronRight className="w-4 h-4 text-[var(--hub-text-muted)] group-hover:text-[var(--hub-accent)] shrink-0" />
                    )}
                  </RippleButton>
                  {manageCourses && (
                    <div className="flex items-center gap-1 pr-3 shrink-0">
                      {role === 'admin' && onUpdateCourse && (
                        <button
                          type="button"
                          onClick={() => openEditCourseModal(course)}
                          title={`Edit ${course.name}`}
                          className="cursor-pointer p-1.5 rounded-full text-[var(--hub-accent)] hover:bg-[var(--hub-accent-soft)]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onReorderCourses && (
                        <>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveCourse(idx, -1)}
                            title="Move up"
                            className="p-1.5 rounded-full hover:bg-[var(--hub-surface-soft)] disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === semCourses.length - 1}
                            onClick={() => moveCourse(idx, 1)}
                            title="Move down"
                            className="p-1.5 rounded-full hover:bg-[var(--hub-surface-soft)] disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {onDeleteCourse && (
                        <button
                          type="button"
                          onClick={() => onDeleteCourse(course.id)}
                          title={`Delete ${course.name}`}
                          className="p-1.5 rounded-full text-[var(--hub-red)] hover:bg-[var(--hub-red-soft)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Course Files / Resources Section with Segmented Glass Filter Tabs */}
      <section className="hub-card rounded-[26px] p-[var(--hub-card-pad)]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <h2 className="text-[1.1875rem] font-bold text-[var(--hub-text)]">Course Files & Resources</h2>
          {(role === 'admin' || allowStudentContributions || true) && (
            <RippleButton
              onClick={() => {
                setResCourseId('');
                setAddResOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.8125rem] font-semibold hover:brightness-95 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Upload / Add Link</span>
            </RippleButton>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1 space-y-2">
            <TabManagerBar
              compact
              showDots
              allLabel="All Files"
              allId="all"
              allCount={semResources.length}
              activeId={resourceFilter}
              onSelect={setResourceFilter}
              tabs={[
                { id: 'general', label: 'General', tone: 'blue' },
                ...semCourses.map((c) => ({
                  id: c.id,
                  label: c.shortLabel || c.name,
                  tone: c.tone,
                })),
                ...customResourceTabs,
              ]}
              counts={{
                general: semResources.filter((r) => !r.courseId).length,
                ...Object.fromEntries(
                  semCourses.map((c) => [c.id, semResources.filter((r) => r.courseId === c.id).length])
                ),
              }}
              protectedIds={['general']}
              addPlaceholder="New course tab…"
              addButtonLabel="Add course tab"
              onAddTab={
                onAddGlobalCourse
                  ? (label, tone) => {
                      void onAddGlobalCourse(label, tone).then((id) => {
                        if (id) setResourceFilter(id);
                      });
                    }
                  : onUpdateCustomResourceTabs
                    ? (label, tone) => {
                        const nextId = `tab-${Date.now().toString(36)}`;
                        onUpdateCustomResourceTabs([
                          ...customResourceTabs,
                          { id: nextId, label, tone },
                        ]);
                      }
                    : undefined
              }
              onDeleteTab={
                onUpdateCustomResourceTabs || onDeleteCourse
                  ? (id) => {
                      if (customResourceTabs.some((t) => t.id === id)) {
                        onUpdateCustomResourceTabs?.(customResourceTabs.filter((t) => t.id !== id));
                        if (resourceFilter === id) setResourceFilter('all');
                      } else {
                        onDeleteCourse?.(id);
                        if (resourceFilter === id) setResourceFilter('all');
                      }
                    }
                  : undefined
              }
              onReorderTabs={
                onUpdateCustomResourceTabs || onReorderCourses
                  ? (next) => {
                      const courseIds = new Set(semCourses.map((c) => c.id));
                      const nextCourses: Course[] = [];
                      const nextCustom: CustomTabDef[] = [];
                      for (const item of next) {
                        if (item.id === 'general') continue;
                        if (courseIds.has(item.id)) {
                          const found = semCourses.find((c) => c.id === item.id);
                          if (found) nextCourses.push(found);
                        } else {
                          nextCustom.push(item);
                        }
                      }
                      if (onReorderCourses && nextCourses.length === semCourses.length) {
                        onReorderCourses(nextCourses.map((c, i) => ({ ...c, order: i })));
                      }
                      if (onUpdateCustomResourceTabs && nextCustom.length !== 0) {
                        onUpdateCustomResourceTabs(nextCustom);
                      }
                    }
                  : undefined
              }
            />
          </div>
          <label className="inline-flex items-center gap-1.5 text-[0.75rem] text-[var(--hub-text-muted)] shrink-0 ml-auto">
            <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
            <select
              value={resourceSort}
              onChange={(e) => setResourceSort(e.target.value as FileSortOption)}
              aria-label="Sort course files"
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
          <div className="pt-2 border-t border-[var(--hub-border)]">
            <FolderBar
              folders={folders}
              activeFolderId={activeFolderId}
              items={semResources}
              onSelectFolder={setActiveFolderId}
              onUpdateFolders={onUpdateFolders}
              onFolderDeleted={handleFolderDeleted}
              onToast={onToast}
            />
          </div>
        )}

        {filteredResources.length === 0 ? (
          <p className="py-10 text-center text-[0.875rem] text-[var(--hub-text-muted)]">
            No resources match this filter yet.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--hub-border)] mt-1">
            {filteredResources.map((res) => {
              const crs = courses.find((c) => c.id === res.courseId);
              return (
                <li key={res.id} className="py-3 flex items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => onOpenResource(res)}
                    className="cursor-pointer flex items-center gap-3.5 min-w-0 flex-1 text-left group"
                  >
                    <ResourceTypeBadge type={res.fileType} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[0.9063rem] font-bold text-[var(--hub-text)] truncate group-hover:text-[var(--hub-accent)] transition-colors">
                        {res.title}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[0.75rem] text-[var(--hub-text-muted)] tabular-nums">
                        <span>{crs ? crs.name : 'General'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{res.fileType}</span>
                        <span aria-hidden="true">·</span>
                        <span>{res.sizeLabel}</span>
                        {res.folderName && activeFolderId === 'all' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-[var(--hub-amber)] font-semibold">
                              <Folder className="w-3 h-3" />
                              <span>{res.folderName}</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onUpdateResource && (
                      <MoveToFolderButton
                        currentFolder={res.folderName}
                        folders={folders}
                        onMove={(folderLabel) => handleMoveToFolder(res, folderLabel)}
                        onCreateAndMove={(folderLabel) => handleCreateFolderAndMove(res, folderLabel)}
                      />
                    )}
                    {onPreviewFile && res.fileType !== 'LINK' && (
                      <RippleButton
                        aria-label={`Preview ${res.title}`}
                        title="Preview file"
                        onClick={() =>
                          onPreviewFile({
                            title: res.title,
                            fileType: res.fileType,
                            sizeLabel: res.sizeLabel,
                            url: res.url,
                            downloadUrl: res.downloadUrl,
                            driveFileId: res.driveFileId,
                            dataContent: res.dataContent,
                            fileName: res.fileName,
                            mimeType: res.mimeType,
                          })
                        }
                        className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)] hover:text-[var(--hub-accent)] transition-colors shrink-0"
                      >
                        <Eye className="w-4 h-4" />
                      </RippleButton>
                    )}
                    <RippleButton
                      aria-label={res.fileType === 'LINK' ? `Open ${res.title}` : `Download ${res.title}`}
                      onClick={() => {
                        const r = downloadResourceItem(res);
                        if (r === 'downloaded') {
                          onDownloadResource?.(res);
                          onToast(`Downloaded ${res.fileName || res.title}`);
                        } else if (r === 'opened') {
                          onDownloadResource?.(res);
                          onToast(`Opened ${res.title}`);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[0.7813rem] font-semibold text-[var(--hub-accent)] bg-[var(--hub-accent-soft)] hover:brightness-95 transition-colors shrink-0"
                    >
                      {res.fileType === 'LINK' ? (
                        <>
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Open</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Download</span>
                        </>
                      )}
                    </RippleButton>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Start New Semester Modal */}
      <ModalSheet
        open={newSemOpen}
        onClose={() => setNewSemOpen(false)}
        title="Start New Semester"
        subtitle="Create a new semester and batch-add courses (one per line: Name, Code)."
        footer={
          <div className="flex justify-end gap-2.5">
            <RippleButton
              onClick={() => setNewSemOpen(false)}
              className="px-4 py-2 rounded-full text-[0.8438rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)]"
            >
              Cancel
            </RippleButton>
            <RippleButton
              onClick={handleCreateSemesterSubmit}
              className="px-5 py-2 rounded-full text-[0.8438rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)]"
            >
              Create Semester
            </RippleButton>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Semester Name *</span>
            <input
              type="text"
              value={semName}
              onChange={(e) => setSemName(e.target.value)}
              placeholder="e.g., Spring 2027"
              className="mt-1.5 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem] focus:outline-none focus:ring-2 focus:ring-[var(--hub-accent)]/35"
            />
          </label>
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">
              Batch Add Courses (Name, Code per line)
            </span>
            <textarea
              rows={5}
              value={batchText}
              onChange={(e) => setBatchText(e.target.value)}
              placeholder={`Crop Physiology, 0811-2203\nEntomology, 0813-2211\nAgricultural Economics, 0814-2109`}
              className="mt-1.5 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--hub-accent)]/35"
            />
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={archiveCurrent}
              onChange={(e) => setArchiveCurrent(e.target.checked)}
              className="w-4 h-4 accent-[var(--hub-accent)] rounded"
            />
            <span className="text-[0.8438rem] text-[var(--hub-text)]">
              Archive current active semester ({currentSem?.name}) — all records stay saved
            </span>
          </label>
          <label
            className={`flex items-center gap-2.5 select-none pl-6 ${
              archiveCurrent ? 'cursor-pointer' : 'opacity-50 pointer-events-none'
            }`}
          >
            <input
              type="checkbox"
              checked={archiveCourseNotices}
              disabled={!archiveCurrent}
              onChange={(e) => setArchiveCourseNotices(e.target.checked)}
              className="w-4 h-4 accent-[var(--hub-accent)] rounded"
            />
            <span className="text-[0.8125rem] text-[var(--hub-text-muted)]">
              Also archive previous semester&apos;s course notices (keep General notices active)
            </span>
          </label>
          {semError && <p className="text-[0.8125rem] text-[var(--hub-red)] font-medium">{semError}</p>}
        </div>
      </ModalSheet>

      {/* Upload Resource Modal (overview) */}
      <ModalSheet
        open={addResOpen}
        onClose={() => setAddResOpen(false)}
        title="Add Course Resource"
        subtitle={
          driveConnected
            ? `Upload directly to Google Drive (up to ${maxDriveFileMb} MB) or paste a link.`
            : 'Upload files up to 450 KB directly with no login, or paste a share link for larger files (150 MB+).'
        }
        footer={
          <div className="flex justify-end gap-2.5">
            <RippleButton
              onClick={() => setAddResOpen(false)}
              className="px-4 py-2 rounded-full text-[0.8438rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)]"
            >
              Cancel
            </RippleButton>
            <RippleButton
              disabled={uploading}
              onClick={handleAddResourceSubmit}
              className="px-5 py-2 rounded-full text-[0.8438rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)] disabled:opacity-60"
            >
              {uploading ? `Uploading ${uploadPct}%...` : 'Save Resource'}
            </RippleButton>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Title *</span>
            <input
              type="text"
              value={resTitle}
              onChange={(e) => setResTitle(e.target.value)}
              placeholder="e.g., Soil Science II — Midterm Formula Sheet"
              className="mt-1.5 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem] focus:outline-none focus:ring-2 focus:ring-[var(--hub-accent)]/35"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Course</span>
              <select
                value={resCourseId}
                onChange={(e) => setResCourseId(e.target.value)}
                className="mt-1.5 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
              >
                <option value="">General (All Courses)</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">File Type</span>
              <select
                value={resType}
                onChange={(e) => setResType(e.target.value as ResourceFileType)}
                className="mt-1.5 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
              >
                <option value="PDF">PDF</option>
                <option value="PPTX">PPTX</option>
                <option value="DOCX">DOCX</option>
                <option value="LINK">External Link</option>
              </select>
            </label>
          </div>
          <label className="block">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">
                {driveConnected ? `Upload File to Google Drive (up to ${maxDriveFileMb} MB)` : 'Upload File'}
              </span>
              {role === 'admin' && !driveConnected && onConnectDrive && (
                <button
                  type="button"
                  onClick={() => void onConnectDrive()}
                  className="cursor-pointer inline-flex items-center gap-1 text-[0.75rem] font-semibold text-[var(--hub-accent)] hover:underline"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span>Connect Drive for Big Files</span>
                </button>
              )}
            </div>
            <div className="mt-1.5 flex items-center gap-3 p-3 rounded-xl border border-dashed border-[var(--hub-border)] bg-[var(--hub-surface-soft)]">
              <Upload className="w-5 h-5 text-[var(--hub-accent)] shrink-0" />
              <input type="file" disabled={uploading} onChange={handleFileChange} className="text-[0.8125rem] flex-1 min-w-0" />
            </div>
            {uploading && (
              <div className="mt-2 w-full h-2 rounded-full bg-[var(--hub-surface-soft)] overflow-hidden">
                <div className="h-full bg-[var(--hub-accent)] transition-all" style={{ width: `${uploadPct}%` }} />
              </div>
            )}
            {resFileName && (
              <p className="mt-1 text-[0.75rem] text-[var(--hub-green)] font-medium">
                Attached: {resFileName} ({resSize}){resDriveFileId ? ' · Google Drive' : ''}
              </p>
            )}
          </label>
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">External URL (Drive / OneDrive)</span>
            <input
              type="url"
              value={resUrl}
              onChange={(e) => setResUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
              className="mt-1.5 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem] focus:outline-none focus:ring-2 focus:ring-[var(--hub-accent)]/35"
            />
          </label>
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Description</span>
            <textarea
              rows={2}
              value={resDesc}
              onChange={(e) => setResDesc(e.target.value)}
              placeholder="Brief summary of the material..."
              className="mt-1.5 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem]"
            />
          </label>
          <UploadErrorAlert
            message={resError}
            showSignIn={!authUser && /log in|sign in|450 KB|Drive/i.test(resError)}
            onSignIn={onSignIn}
          />
        </div>
      </ModalSheet>

      {/* Add Course Modal */}
      <ModalSheet
        open={newCourseOpen}
        onClose={() => setNewCourseOpen(false)}
        title="Add New Course"
        subtitle={`Create a course inside ${currentSem?.name || 'current semester'}.`}
        footer={
          <div className="flex justify-end gap-2.5">
            <RippleButton
              onClick={() => setNewCourseOpen(false)}
              className="px-4 py-2 rounded-full text-[0.8438rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)]"
            >
              Cancel
            </RippleButton>
            <RippleButton
              onClick={handleCreateCourseSubmit}
              className="px-5 py-2 rounded-full text-[0.8438rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)]"
            >
              Create Course
            </RippleButton>
          </div>
        }
      >
        <div className="flex flex-col gap-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Course Name *</span>
              <input
                type="text"
                value={crsName}
                onChange={(e) => setCrsName(e.target.value)}
                placeholder="e.g., Crop Physiology"
                className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Course Code</span>
              <input
                type="text"
                value={crsCode}
                onChange={(e) => setCrsCode(e.target.value)}
                placeholder="e.g., 0811-2203"
                className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Instructor</span>
              <input
                type="text"
                value={crsInstructor}
                onChange={(e) => setCrsInstructor(e.target.value)}
                placeholder="Faculty name"
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.875rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Credits</span>
              <input
                type="number"
                min={0}
                max={12}
                value={crsCredits}
                onChange={(e) => setCrsCredits(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.875rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Color Tone</span>
              <select
                value={crsTone}
                onChange={(e) => setCrsTone(e.target.value as PastelTone)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.875rem]"
              >
                <option value="green">Green</option>
                <option value="blue">Blue</option>
                <option value="amber">Amber</option>
                <option value="purple">Purple</option>
                <option value="red">Red</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Description</span>
            <textarea
              rows={2}
              value={crsDesc}
              onChange={(e) => setCrsDesc(e.target.value)}
              placeholder="Brief course summary..."
              className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
            />
          </label>
        </div>
      </ModalSheet>

      {/* Admin Edit Semester Modal */}
      <ModalSheet
        open={Boolean(editingSem)}
        onClose={() => setEditingSem(null)}
        title="Rename Semester"
        subtitle="Update the semester title displayed across Courses & Files."
        footer={
          <div className="flex justify-end gap-2.5">
            <RippleButton
              onClick={() => setEditingSem(null)}
              className="px-4 py-2 rounded-full text-[0.8438rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)]"
            >
              Cancel
            </RippleButton>
            <RippleButton
              onClick={handleSaveEditSemester}
              className="px-5 py-2 rounded-full text-[0.8438rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)]"
            >
              Save Name
            </RippleButton>
          </div>
        }
      >
        <label className="block">
          <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Semester Name *</span>
          <input
            type="text"
            value={editSemName}
            onChange={(e) => setEditSemName(e.target.value)}
            placeholder="e.g., Fall 2026"
            className="mt-1.5 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem] focus:outline-none focus:ring-2 focus:ring-[var(--hub-accent)]/35"
          />
        </label>
      </ModalSheet>

      {/* Admin Edit Course Modal (overview list) */}
      <ModalSheet
        open={Boolean(editingCourse)}
        onClose={() => setEditingCourse(null)}
        title="Edit Course"
        subtitle="Update course name, code, instructor, credits, or color tone."
        footer={
          <div className="flex justify-end gap-2.5">
            <RippleButton
              onClick={() => setEditingCourse(null)}
              className="px-4 py-2 rounded-full text-[0.8438rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)]"
            >
              Cancel
            </RippleButton>
            <RippleButton
              onClick={handleSaveEditCourse}
              className="px-5 py-2 rounded-full text-[0.8438rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)]"
            >
              Save Changes
            </RippleButton>
          </div>
        }
      >
        <div className="flex flex-col gap-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Course Name *</span>
              <input
                type="text"
                value={editCrsName}
                onChange={(e) => setEditCrsName(e.target.value)}
                className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Course Code</span>
              <input
                type="text"
                value={editCrsCode}
                onChange={(e) => setEditCrsCode(e.target.value)}
                className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Instructor</span>
              <input
                type="text"
                value={editCrsInstructor}
                onChange={(e) => setEditCrsInstructor(e.target.value)}
                className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Credits</span>
              <input
                type="number"
                min={0}
                max={12}
                value={editCrsCredits}
                onChange={(e) => setEditCrsCredits(Number(e.target.value))}
                className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Color Tone</span>
              <select
                value={editCrsTone}
                onChange={(e) => setEditCrsTone(e.target.value as PastelTone)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.875rem]"
              >
                <option value="green">Green</option>
                <option value="blue">Blue</option>
                <option value="amber">Amber</option>
                <option value="purple">Purple</option>
                <option value="red">Red</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Description</span>
            <textarea
              rows={2}
              value={editCrsDesc}
              onChange={(e) => setEditCrsDesc(e.target.value)}
              className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
            />
          </label>
        </div>
      </ModalSheet>
    </div>
  );
}

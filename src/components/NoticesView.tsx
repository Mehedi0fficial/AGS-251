import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Archive,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Eye,
  GitCommitVertical,
  History,
  Link2,
  Loader2,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  ContributorProfileTarget,
  Course,
  CustomTabDef,
  Notice,
  NoticeAttachment,
  NoticeViewMode,
  PastelTone,
  ResourceItem,
  ThemeMode,
  UserRole,
} from '../types';
import { authFetch, MAX_INLINE_FILE_BYTES } from '../firebase';
import {
  canEditNotice,
  canSoftDeleteNotice,
  extractFirstLineTitle,
  formatBytes,
  formatNoticeCourseLabel,
  formatShortDate,
  generateId,
  getNoticeDueAt,
  getToneStyles,
  inferFileType,
  normalizeUrl,
  sortNoticesPinnedFirst,
} from '../utils/hubLogic';
import { buildRouteHash, buildShareableUrl } from '../utils/hubRouting';
import { uploadStudentFileViaBridge } from '../utils/googleDrive';
import type { FilePreviewTarget } from './FilePreviewModal';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ResourceTypeBadge, downloadResourceItem } from './Icons';
import { UploadErrorAlert } from './UploadErrorAlert';
import {
  DEFAULT_NOTICE_CATEGORY_TABS,
  DEFAULT_PRACTICAL_CATEGORY_TABS,
  DEFAULT_THEORIES_CATEGORY_TABS,
} from '../data/sampleNotices';
import { LiveCountdown } from './LiveCountdown';
import { ModalSheet } from './ModalSheet';
import { RippleButton } from './Ripple';
import { TabManagerBar } from './TabManagerBar';
import { UnderlineTabs } from './UnderlineTabs';

function formatRelativeAge(iso: string, nowMs: number): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffMin = Math.max(0, Math.floor((nowMs - ts) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return `${Math.floor(diffDay / 30)}mo ago`;
}

function formatClockTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function isoToLocalInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

type NoticeTab = 'all' | 'general' | 'course' | 'deadlines' | 'timeline' | 'history' | 'trash' | (string & {});
type DuePreset = 'none' | '30m' | '1h' | '6h' | '24h' | '3d' | '7d' | 'custom';

const DEFAULT_NOTICE_TOP_TABS: CustomTabDef[] = [
  { id: 'deadlines', label: 'Deadline Wise', tone: 'blue' },
  { id: 'all', label: 'All Active', tone: 'green' },
  { id: 'general', label: 'General', tone: 'purple' },
  { id: 'course', label: 'Course Wise', tone: 'amber' },
  { id: 'timeline', label: 'Post Date', tone: 'blue' },
  { id: 'history', label: 'History', tone: 'red' },
];
const BUILTIN_NOTICE_TOP_TAB_IDS = new Set(DEFAULT_NOTICE_TOP_TABS.map((t) => t.id));

interface NoticesViewProps {
  role: UserRole;
  isRealAdmin: boolean;
  authUser: { uid: string; email: string | null; displayName: string | null } | null;
  themeMode: ThemeMode;
  courses: Course[];
  notices: Notice[];
  nowMs: number;
  currentSemesterId: string;
  allowStudentDirectNotices?: boolean;
  defaultNoticeView?: NoticeViewMode;
  showCourseCodeOnNotices?: boolean;
  driveConnected?: boolean;
  maxDriveFileMb?: number;
  studentUploadEndpoint?: string;
  initialTab?: NoticeTab;
  customCategoryTabs?: CustomTabDef[];
  customTheoriesCategoryTabs?: CustomTabDef[];
  customPracticalCategoryTabs?: CustomTabDef[];
  customTopTabs?: CustomTabDef[];
  onUpdateCustomCategoryTabs?: (tabs: CustomTabDef[]) => void;
  onUpdateCustomTheoriesCategoryTabs?: (tabs: CustomTabDef[]) => void;
  onUpdateCustomPracticalCategoryTabs?: (tabs: CustomTabDef[]) => void;
  onUpdateCustomTopTabs?: (tabs: CustomTabDef[]) => void;
  onAddGlobalCourse?: (name: string, tone?: PastelTone) => Promise<string | null>;
  onToggleNoticeComplete?: (notice: Notice) => void;
  onSignIn?: () => Promise<void>;
  onConnectDrive?: () => Promise<void>;
  onUploadDriveFile?: (file: File, onProgress: (pct: number) => void) => Promise<NoticeAttachment>;
  onOpenNotice: (notice: Notice) => void;
  onCreateNotice: (
    notice: Omit<Notice, 'id' | 'publishedAt' | 'archived'>
  ) => void;
  onUpdateNotice: (notice: Notice) => void;
  onTogglePinNotice: (id: string) => void;
  onArchiveNotice?: (id: string) => void;
  onRestoreNotice: (id: string) => void;
  onSoftDeleteNotice: (id: string) => void;
  onRestoreTrashedNotice: (id: string) => void;
  onDeleteNoticePermanently: (id: string) => void;
  onPreviewFile?: (file: FilePreviewTarget) => void;
  pinnedResources?: ResourceItem[];
  onOpenResource?: (resource: ResourceItem) => void;
  onOpenUserProfile?: (target: ContributorProfileTarget) => void;
  trashedResources?: ResourceItem[];
  onRestoreTrashedResource?: (id: string) => void;
  onDeleteResourcePermanently?: (id: string) => void;
  onToast: (msg: string) => void;
}

export function NoticesView({
  role,
  isRealAdmin,
  authUser,
  themeMode,
  courses,
  notices,
  nowMs,
  currentSemesterId,
  allowStudentDirectNotices = true,
  defaultNoticeView = 'list',
  showCourseCodeOnNotices = false,
  driveConnected = false,
  maxDriveFileMb = 150,
  studentUploadEndpoint = '',
  initialTab,
  customCategoryTabs,
  customTheoriesCategoryTabs,
  customPracticalCategoryTabs,
  customTopTabs,
  onUpdateCustomCategoryTabs,
  onUpdateCustomTheoriesCategoryTabs,
  onUpdateCustomPracticalCategoryTabs,
  onUpdateCustomTopTabs,
  onAddGlobalCourse,
  onToggleNoticeComplete,
  onSignIn,
  onConnectDrive,
  onUploadDriveFile,
  onOpenNotice,
  onCreateNotice,
  onUpdateNotice,
  onTogglePinNotice,
  onArchiveNotice,
  onRestoreNotice,
  onSoftDeleteNotice,
  onRestoreTrashedNotice,
  onDeleteNoticePermanently,
  onPreviewFile,
  pinnedResources = [],
  onOpenResource,
  onOpenUserProfile,
  trashedResources = [],
  onRestoreTrashedResource,
  onDeleteResourcePermanently,
  onToast,
}: NoticesViewProps) {
  const isAdminView = role === 'admin';
  const canPostDirectly = Boolean(authUser);
  const hasBridge = Boolean(studentUploadEndpoint.trim().startsWith('https://'));

  const theoriesCategoryTabs = useMemo(
    () =>
      customTheoriesCategoryTabs && customTheoriesCategoryTabs.length > 0
        ? customTheoriesCategoryTabs
        : DEFAULT_THEORIES_CATEGORY_TABS,
    [customTheoriesCategoryTabs]
  );

  const practicalCategoryTabs = useMemo(
    () =>
      customPracticalCategoryTabs && customPracticalCategoryTabs.length > 0
        ? customPracticalCategoryTabs
        : customCategoryTabs && customCategoryTabs.length > 0
          ? customCategoryTabs
          : DEFAULT_PRACTICAL_CATEGORY_TABS,
    [customPracticalCategoryTabs, customCategoryTabs]
  );

  const categoryTabs = useMemo(() => {
    const merged = [...theoriesCategoryTabs];
    for (const p of practicalCategoryTabs) {
      if (!merged.some((t) => t.label.toLowerCase() === p.label.toLowerCase())) {
        merged.push(p);
      }
    }
    return merged.length > 0 ? merged : DEFAULT_NOTICE_CATEGORY_TABS;
  }, [theoriesCategoryTabs, practicalCategoryTabs]);

  // Full ordered & editable main notice tabs (supports legacy extra-only arrays cleanly)
  const managedTopTabs = useMemo<CustomTabDef[]>(() => {
    if (!customTopTabs || customTopTabs.length === 0) return DEFAULT_NOTICE_TOP_TABS;
    const hasAnyBuiltin = customTopTabs.some((t) => BUILTIN_NOTICE_TOP_TAB_IDS.has(t.id));
    return hasAnyBuiltin ? customTopTabs : [...DEFAULT_NOTICE_TOP_TABS, ...customTopTabs];
  }, [customTopTabs]);

  const [tab, setTab] = useState<NoticeTab>(
    initialTab && (initialTab !== 'trash' || isAdminView)
      ? initialTab
      : 'deadlines'
  );
  // Inside Deadline Wise: 2 sub-tabs ("all_active" | "history") + progressive hierarchical tree filters
  const [dwStatus, setDwStatus] = useState<'all_active' | 'history'>('all_active');
  const [dwScope, setDwScope] = useState<'all' | 'general' | 'course'>('all');
  const [dwTrack, setDwTrack] = useState<'all' | 'theories' | 'practical'>('all');
  const [dwCategory, setDwCategory] = useState<string>('all');
  const [dwCourseId, setDwCourseId] = useState<string>('all');
  const [dwCoursesOpen, setDwCoursesOpen] = useState(false);
  const [universalExpanded, setUniversalExpanded] = useState(true);
  const [addingInlineCourse, setAddingInlineCourse] = useState(false);
  const [inlineCourseName, setInlineCourseName] = useState('');

  const [trashSubTab, setTrashSubTab] = useState<'notices' | 'files'>('notices');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState<Notice | null>(null);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [useFirstLineAsTitle, setUseFirstLineAsTitle] = useState(true);
  const [scope, setScope] = useState<'general' | 'course'>('general');
  const [categoryTrack, setCategoryTrack] = useState<'general' | 'theories' | 'practical'>('practical');
  const [badgeCategory, setBadgeCategory] = useState<string>('');
  const [isUniversal, setIsUniversal] = useState(false);
  const [courseId, setCourseId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [pinned, setPinned] = useState(false);
  const [duePreset, setDuePreset] = useState<DuePreset>('none');
  const [dueCustomDate, setDueCustomDate] = useState('');
  const [attachments, setAttachments] = useState<NoticeAttachment[]>([]);
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [formError, setFormError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [classifying, setClassifying] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleCopyNoticeLink = (notice: Notice) => {
    const url = buildShareableUrl(buildRouteHash('notice', null, null, notice.id));
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url).catch(() => {});
    }
    setCopiedId(notice.id);
    onToast('Direct notice link copied!');
    window.setTimeout(() => setCopiedId((prev) => (prev === notice.id ? null : prev)), 1800);
  };

  useEffect(() => {
    if (defaultNoticeView === 'timeline') {
      setTab((prev) => (prev === 'all' ? 'timeline' : prev));
    }
  }, [defaultNoticeView]);

  useEffect(() => {
    if (initialTab && (initialTab !== 'trash' || isAdminView)) {
      setTab(initialTab);
    }
  }, [initialTab, isAdminView]);

  useEffect(() => {
    if (!isAdminView && tab === 'trash') {
      setTab('all');
    }
  }, [isAdminView, tab]);

  const nonDeleted = useMemo(() => notices.filter((n) => !n.deleted), [notices]);
  const active = useMemo(
    () => sortNoticesPinnedFirst(nonDeleted.filter((n) => !n.archived)),
    [nonDeleted]
  );
  const general = active.filter((n) => n.scope === 'general');
  const courseWise = active.filter((n) => n.scope === 'course');
  const history = useMemo(
    () =>
      [...nonDeleted.filter((n) => n.archived)].sort(
        (a, b) =>
          new Date(b.archivedAt || b.publishedAt).getTime() -
          new Date(a.archivedAt || a.publishedAt).getTime()
      ),
    [nonDeleted]
  );
  const trashed = useMemo(
    () =>
      [...notices.filter((n) => n.deleted)].sort(
        (a, b) =>
          new Date(b.deletedAt || b.updatedAt || b.publishedAt).getTime() -
          new Date(a.deletedAt || a.updatedAt || a.publishedAt).getTime()
      ),
    [notices]
  );

  // General Pinned Menu (includes General/Universal/Pinned notices + Pinned tab files)
  const universalNotices = useMemo(
    () =>
      sortNoticesPinnedFirst(
        nonDeleted.filter(
          (n) =>
            !n.archived &&
            (n.universal || n.pinned || n.badgeLabel === 'Universal' || n.badgeLabel === 'General')
        )
      ),
    [nonDeleted]
  );

  const pinnedTabFiles = useMemo(
    () => pinnedResources.filter((r) => !r.deleted && (r.frequent || r.featured)),
    [pinnedResources]
  );

  // Deadline Wise partitioning:
  // - All Active: has deadline set AND NOT completed AND NOT overdue
  // - History: completed OR overdue (deadline passed without being checked)
  const isNoticeOverdue = (n: Notice): boolean => {
    if (n.completed) return false;
    const due = getNoticeDueAt(n);
    if (!due) return false;
    const ts = new Date(due).getTime();
    return Number.isFinite(ts) && ts <= nowMs;
  };

  const deadlineAllWithDue = useMemo(
    () =>
      nonDeleted.filter((n) => {
        const due = getNoticeDueAt(n);
        return Boolean(due) && !Number.isNaN(new Date(due!).getTime());
      }),
    [nonDeleted]
  );

  const dwActivePool = useMemo(
    () =>
      deadlineAllWithDue
        .filter((n) => !n.completed && !isNoticeOverdue(n) && !n.archived)
        .sort((a, b) => new Date(getNoticeDueAt(a)!).getTime() - new Date(getNoticeDueAt(b)!).getTime()),
    [deadlineAllWithDue, nowMs]
  );

  const dwHistoryPool = useMemo(
    () =>
      deadlineAllWithDue
        .filter((n) => Boolean(n.completed) || isNoticeOverdue(n) || n.archived)
        .sort((a, b) => new Date(getNoticeDueAt(b)!).getTime() - new Date(getNoticeDueAt(a)!).getTime()),
    [deadlineAllWithDue, nowMs]
  );

  const dwBasePool = dwStatus === 'all_active' ? dwActivePool : dwHistoryPool;

  const dwScopePool = useMemo(
    () => (dwScope === 'all' ? dwBasePool : dwBasePool.filter((n) => n.scope === dwScope)),
    [dwBasePool, dwScope]
  );

  const dwTrackPool = useMemo(
    () =>
      dwScope === 'course' && dwTrack !== 'all'
        ? dwScopePool.filter((n) => (n.categoryTrack || 'practical') === dwTrack)
        : dwScopePool,
    [dwScopePool, dwScope, dwTrack]
  );

  const dwCategoryPool = useMemo(() => {
    if (dwCategory === 'universal') {
      return dwTrackPool.filter(
        (n) => n.universal || n.pinned || n.badgeLabel === 'Universal' || n.badgeLabel === 'General'
      );
    }
    if (dwCategory !== 'all') {
      return dwTrackPool.filter((n) => n.badgeLabel.toLowerCase() === dwCategory.toLowerCase());
    }
    return dwTrackPool;
  }, [dwTrackPool, dwCategory]);

  const dwFiltered = useMemo(
    () =>
      dwCourseId === 'all'
        ? dwCategoryPool
        : dwCategoryPool.filter((n) => n.courseId === dwCourseId),
    [dwCategoryPool, dwCourseId]
  );

  const hasDwFilters =
    dwScope !== 'all' || dwTrack !== 'all' || dwCategory !== 'all' || dwCourseId !== 'all';

  const resetDwFilters = () => {
    setDwScope('all');
    setDwTrack('all');
    setDwCategory('all');
    setDwCourseId('all');
    setDwCoursesOpen(false);
  };

  const getCategoryTag = (notice: Notice, courseLabel: string): string | null => {
    const raw = (notice.badgeLabel || '').trim();
    if (!raw) return null;
    const lower = raw.toLowerCase();
    if (lower === 'general' || lower === 'universal') return null;
    if (lower === courseLabel.toLowerCase()) return null;
    const crsShort = courses.find((c) => c.id === notice.courseId)?.shortLabel?.trim().toLowerCase();
    if (crsShort && lower === crsShort) return null;
    return raw;
  };

  // Also include General pinned items when user selects the General chip in Deadline Wise
  const dueNotices = useMemo(
    () => (dwCategory === 'universal' ? universalNotices : dwFiltered),
    [dwCategory, universalNotices, dwFiltered]
  );

  const postDateNotices = useMemo(
    () =>
      [...active].sort(
        (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
      ),
    [active]
  );

  const list =
    tab === 'all'
      ? active
      : tab === 'general'
        ? general
        : tab === 'course'
          ? courseWise
          : tab === 'deadlines'
            ? dueNotices
            : tab === 'timeline'
              ? postDateNotices
              : tab === 'history'
                ? history
                : tab === 'trash'
                  ? trashed
                  : active.filter(
                      (n) =>
                        n.badgeLabel.toLowerCase() ===
                        String(tab).toLowerCase()
                    );

  const computeDueAt = (): string | undefined => {
    const base = Date.now();
    switch (duePreset) {
      case '30m':
        return new Date(base + 30 * 60 * 1000).toISOString();
      case '1h':
        return new Date(base + 3600 * 1000).toISOString();
      case '6h':
        return new Date(base + 6 * 3600 * 1000).toISOString();
      case '24h':
        return new Date(base + 24 * 3600 * 1000).toISOString();
      case '3d':
        return new Date(base + 3 * 24 * 3600 * 1000).toISOString();
      case '7d':
        return new Date(base + 7 * 24 * 3600 * 1000).toISOString();
      case 'custom': {
        if (!dueCustomDate) return undefined;
        const parsed = new Date(dueCustomDate);
        return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
      }
      default:
        return undefined;
    }
  };

  const resetForm = () => {
    setEditingNotice(null);
    setTitle('');
    setBody('');
    setUseFirstLineAsTitle(true);
    setScope('general');
    setCategoryTrack('practical');
    setBadgeCategory('');
    setIsUniversal(false);
    setCourseId('');
    setStudentId('');
    setPinned(false);
    setDuePreset('none');
    setDueCustomDate('');
    setAttachments([]);
    setLinkTitle('');
    setLinkUrl('');
    setFormError('');
  };

  const openCreateModal = () => {
    if (!canPostDirectly) {
      onToast('Sign in with Google to post, edit, or delete notices.');
      if (onSignIn) void onSignIn();
      return;
    }
    resetForm();
    setModalOpen(true);
  };

  const openEditModal = (notice: Notice) => {
    if (!authUser) {
      onToast('Sign in with Google to edit notices.');
      if (onSignIn) void onSignIn();
      return;
    }
    const existingDue = getNoticeDueAt(notice);
    setEditingNotice(notice);
    setTitle(notice.title);
    setBody(notice.body);
    setUseFirstLineAsTitle(false);
    setScope(notice.scope);
    setCategoryTrack(notice.categoryTrack || (notice.scope === 'general' ? 'general' : 'practical'));
    setBadgeCategory(notice.badgeLabel || '');
    setIsUniversal(Boolean(notice.universal));
    setCourseId(notice.courseId || '');
    setStudentId(notice.studentId || '');
    setPinned(Boolean(notice.pinned));
    if (existingDue) {
      setDuePreset('custom');
      setDueCustomDate(isoToLocalInput(existingDue));
    } else {
      setDuePreset('none');
      setDueCustomDate('');
    }
    setAttachments(notice.attachments || []);
    setLinkTitle('');
    setLinkUrl('');
    setFormError('');
    setModalOpen(true);
  };

  const handleFileAttach = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError('');

    // 1. Signed-in user (Student or Admin) with connected Google Drive uploads directly to their own Drive
    if (authUser && driveConnected && onUploadDriveFile) {
      if (file.size > maxDriveFileMb * 1024 * 1024) {
        setFormError(`File exceeds the ${maxDriveFileMb} MB Drive upload limit.`);
        return;
      }
      setUploading(true);
      setUploadPct(5);
      try {
        const uploaded = await onUploadDriveFile(file, setUploadPct);
        setAttachments((prev) => [...prev, uploaded]);
        onToast(`Uploaded "${file.name}" to your Google Drive.`);
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Google Drive upload failed.');
      } finally {
        setUploading(false);
        setUploadPct(0);
      }
      return;
    }

    // 2. Fallback: if Drive isn't connected and Admin configured a bridge, route through the bridge
    if (authUser && hasBridge) {
      if (file.size > maxDriveFileMb * 1024 * 1024) {
        setFormError(`Direct uploads support up to ${maxDriveFileMb} MB. For larger files, paste a share link below.`);
        return;
      }
      setUploading(true);
      setUploadPct(35);
      try {
        const res = await uploadStudentFileViaBridge(studentUploadEndpoint.trim(), file, {
          studentName: authUser.displayName || authUser.email || 'Student',
          studentId: studentId.trim() || undefined,
        });
        setUploadPct(100);
        setAttachments((prev) => [
          ...prev,
          {
            id: generateId('att'),
            title: res.fileName.replace(/\.[^.]+$/, ''),
            fileType: res.fileType,
            sizeLabel: res.sizeLabel,
            url: res.viewUrl,
            downloadUrl: res.downloadUrl,
            driveFileId: res.fileId,
            storageProvider: 'drive',
            fileName: res.fileName,
            mimeType: res.mimeType,
          },
        ]);
        onToast(`Uploaded "${file.name}" to Admin's Google Drive.`);
        return;
      } catch (err) {
        if (file.size <= MAX_INLINE_FILE_BYTES) {
          setFormError('');
        } else {
          setFormError(
            err instanceof Error
              ? err.message
              : 'Upload bridge is unreachable. Without login/Drive, files up to 450 KB upload directly — paste a share link for larger files.'
          );
          return;
        }
      } finally {
        setUploading(false);
        setUploadPct(0);
      }
    }

    // 3. Small inline file fallback (<= 450 KB)
    if (file.size <= MAX_INLINE_FILE_BYTES) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) return;
        const inferred = inferFileType(file.name);
        const nextAttachment: NoticeAttachment = {
          id: generateId('att'),
          title: file.name.replace(/\.[^.]+$/, ''),
          fileType: inferred === 'LINK' ? 'DOCX' : inferred,
          sizeLabel: formatBytes(file.size),
          url: '',
          storageProvider: 'inline',
          dataContent: dataUrl,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
        };
        setAttachments((prev) => [...prev, nextAttachment]);
        setFormError('');
      };
      reader.readAsDataURL(file);
      return;
    }

    setFormError(
      authUser
        ? `Reconnect Google Drive to upload large files directly (up to ${maxDriveFileMb} MB), or paste a share link below.`
        : 'Files over 450 KB require Google Drive upload. Please log in with Google to upload large files, or paste a share link below.'
    );
  };

  const handleAddLinkAttachment = () => {
    const normalized = normalizeUrl(linkUrl);
    if (!normalized) {
      setFormError('Enter a valid URL (e.g., Google Drive or OneDrive link) to attach.');
      return;
    }
    const cleanTitle =
      linkTitle.trim() || normalized.replace(/^https?:\/\//, '').split('/')[0] || 'Attached Link';
    setAttachments((prev) => [
      ...prev,
      {
        id: generateId('att'),
        title: cleanTitle,
        fileType: 'LINK',
        sizeLabel: 'External Link',
        url: normalized,
      },
    ]);
    setLinkTitle('');
    setLinkUrl('');
    setFormError('');
  };

  const handleSmartClassify = async () => {
    if (!authUser) {
      onToast('Sign in with Google to use Smart Classify.');
      return;
    }
    if (!body.trim()) {
      setFormError('Enter notice details first so Smart Classify can analyze it.');
      return;
    }
    setClassifying(true);
    setFormError('');
    try {
      const res = await authFetch('/api/decisions/evaluate', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'notice_triage',
          text: body.trim(),
          title: useFirstLineAsTitle ? undefined : title.trim() || undefined,
          saveHistory: false,
        }),
      });
      const data = (await res.json()) as {
        evaluation?: {
          answers: Array<{
            key: string;
            type: 'noul' | 'choice' | 'score';
            choice?: string;
            score?: number;
            noul?: number;
          }>;
        };
        error?: string;
      };
      if (!res.ok || !data.evaluation) {
        throw new Error(data.error || 'Smart Classify failed.');
      }
      const answers = data.evaluation.answers;
      const track = answers.find((a) => a.key === 'track_scope')?.choice;
      const kind = answers.find((a) => a.key === 'notice_kind')?.choice;
      const urgency = answers.find((a) => a.key === 'urgency_level')?.score;

      if (track === 'general') {
        setScope('general');
        setCategoryTrack('general');
      } else if (track === 'practical' || track === 'theories') {
        setScope('course');
        setCategoryTrack(track);
      }

      if (kind) {
        const matchedTab = categoryTabs.find((ct) =>
          ct.label.toLowerCase().includes(kind.replace('_', ' ').split(' ')[0])
        );
        if (matchedTab) {
          setBadgeCategory(matchedTab.label);
        }
      }

      if (typeof urgency === 'number' && duePreset === 'none') {
        if (urgency >= 2.5) setDuePreset('24h');
        else if (urgency >= 1.5) setDuePreset('3d');
      }

      onToast(
        `Classified as ${track ? track.toUpperCase() : 'Notice'}${kind ? ` · ${kind.replace('_', ' ')}` : ''}.`
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Smart Classify failed.');
    } finally {
      setClassifying(false);
    }
  };

  const handleSaveNotice = () => {
    if (!authUser) {
      setFormError('Sign in with Google to post or edit notices.');
      return;
    }
    const cleanBody = body.trim();
    const derivedTitle = extractFirstLineTitle(cleanBody, 140);
    const finalTitle = useFirstLineAsTitle ? derivedTitle : title.trim();

    if (!cleanBody) {
      setFormError('Please provide notice details.');
      return;
    }
    if (!finalTitle) {
      setFormError(
        useFirstLineAsTitle
          ? 'Please enter at least one non-empty line in Details to use as the title.'
          : 'Please provide both a title and notice details.'
      );
      return;
    }
    if (scope === 'course' && !courseId) {
      setFormError('Please choose a course for a course-wise notice.');
      return;
    }
    if (duePreset === 'custom' && (!dueCustomDate || Number.isNaN(new Date(dueCustomDate).getTime()))) {
      setFormError('Please select a valid due date and time.');
      return;
    }
    if (
      duePreset === 'custom' &&
      !editingNotice &&
      new Date(dueCustomDate).getTime() <= Date.now()
    ) {
      setFormError('Please select a future due date and time.');
      return;
    }

    const crs = courses.find((c) => c.id === courseId);
    const badgeLabel =
      badgeCategory.trim() ||
      (isUniversal ? 'General' : scope === 'course' && crs ? crs.shortLabel : 'General');
    const tone = isUniversal ? 'amber' : scope === 'course' && crs ? crs.tone : 'blue';
    const sourceLabel = scope === 'course' && crs ? crs.name : isAdminView ? 'DIU' : authUser?.displayName || 'Student';
    const nextDue = computeDueAt();

    if (editingNotice) {
      const wasTrashed = Boolean(editingNotice.deleted);
      const safeDue =
        wasTrashed && nextDue && new Date(nextDue).getTime() <= Date.now()
          ? undefined
          : nextDue;
      onUpdateNotice({
        ...editingNotice,
        title: finalTitle,
        body: cleanBody,
        scope,
        courseId: scope === 'course' ? courseId : undefined,
        categoryTrack: scope === 'general' ? 'general' : categoryTrack,
        universal: isUniversal || undefined,
        badgeLabel,
        tone,
        sourceLabel,
        studentId: isAdminView ? editingNotice.studentId : studentId.trim() || editingNotice.studentId,
        pinned: isAdminView ? pinned || undefined : editingNotice.pinned,
        expiresAt: safeDue,
        deadlineAt: safeDue,
        attachments: attachments.length > 0 ? attachments : undefined,
        updatedAt: new Date().toISOString(),
        // When Admin edits a trashed notice and clicks "Modify & Post", restore it live
        ...(wasTrashed && isAdminView
          ? {
              deleted: false,
              deletedAt: undefined,
              deletedByUid: undefined,
              deletedByName: undefined,
              archived: false,
              archivedAt: undefined,
              archivedReason: undefined,
            }
          : {}),
      });
      if (wasTrashed && isAdminView) setTab('all');
    } else {
      onCreateNotice({
        semesterId: currentSemesterId,
        title: finalTitle,
        body: cleanBody,
        scope,
        courseId: scope === 'course' ? courseId : undefined,
        categoryTrack: scope === 'general' ? 'general' : categoryTrack,
        universal: isUniversal || undefined,
        badgeLabel,
        tone,
        sourceLabel,
        expiresAt: nextDue,
        deadlineAt: nextDue,
        pinned: isAdminView ? pinned || undefined : undefined,
        attachments: attachments.length > 0 ? attachments : undefined,
        authorUid: authUser.uid,
        authorName: !isAdminView
          ? authUser?.displayName || authUser?.email?.split('@')[0] || 'Student'
          : undefined,
        studentId: !isAdminView ? studentId.trim() || undefined : undefined,
        deleted: false,
      });
      setTab(nextDue ? 'deadlines' : 'all');
    }

    resetForm();
    setModalOpen(false);
  };

  const renderAttachments = (noticeAttachments: NoticeAttachment[], padClass = '') => {
    if (noticeAttachments.length === 0) return null;
    return (
      <div className={`flex flex-wrap gap-2 ${padClass}`}>
        {noticeAttachments.map((att) => {
          const handleAttClick = () => {
            const res = downloadResourceItem(att);
            if (res === 'downloaded') onToast(`Downloaded ${att.fileName || att.title}`);
            else if (res === 'opened') onToast(`Opened ${att.title}`);
          };
          return (
            <div
              key={att.id}
              role="button"
              tabIndex={0}
              onClick={handleAttClick}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleAttClick();
                }
              }}
              className="cursor-pointer group flex items-center gap-2.5 px-2.5 py-2 rounded-[14px] bg-white/70 dark:bg-white/6 border border-[var(--hub-border-subtle)] hover:border-[var(--hub-accent)]/45 hover:bg-[var(--hub-hover-tint)] transition-colors w-full sm:w-auto sm:max-w-[320px] min-w-0"
            >
              <ResourceTypeBadge type={att.fileType} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="text-[0.7813rem] font-semibold text-[var(--hub-text)] group-hover:text-[var(--hub-accent)] truncate">
                  {att.title}
                </div>
                <div className="text-[0.6875rem] text-[var(--hub-text-muted)] tabular-nums truncate">
                  {att.fileType} • {att.sizeLabel}
                </div>
              </div>
              {onPreviewFile && att.fileType !== 'LINK' && (
                <button
                  type="button"
                  aria-label={`Preview ${att.title}`}
                  title="Preview file"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPreviewFile({
                      title: att.title,
                      fileType: att.fileType,
                      sizeLabel: att.sizeLabel,
                      url: att.url,
                      downloadUrl: att.downloadUrl,
                      driveFileId: att.driveFileId,
                      dataContent: att.dataContent,
                      fileName: att.fileName,
                      mimeType: att.mimeType,
                    });
                  }}
                  className="cursor-pointer w-7 h-7 rounded-full flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)] hover:text-[var(--hub-accent)] transition-colors shrink-0"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
              )}
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] group-hover:bg-[var(--hub-accent)] group-hover:text-white transition-colors shrink-0"
              >
                {att.fileType === 'LINK' ? (
                  <ExternalLink className="w-3.5 h-3.5" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  const totalTrashCount = trashed.length + trashedResources.length;

  const tabOptions = [
    ...managedTopTabs.map((mt) => ({
      id: mt.id as NoticeTab,
      label: mt.label,
    })),
    ...(isAdminView
      ? [{ id: 'trash' as NoticeTab, label: 'Trashbox' }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Trashbox Admin notice banner */}
      {isAdminView && tab === 'trash' && (
        <div
          className="hub-card rounded-[20px] px-4 py-3 flex flex-wrap items-center gap-2.5 text-[0.8438rem]"
          style={{
            backgroundColor: 'var(--hub-red-soft)',
            borderColor: 'var(--hub-border)',
          }}
        >
          <Trash2 className="w-4.5 h-4.5 text-[var(--hub-red)] shrink-0" />
          <span className="text-[var(--hub-text)]">
            <strong>Admin Trashbox:</strong> Deleted notices and files from History or Active land here. You can <strong>Keep / Restore</strong>, <strong>Modify & Post</strong>, or <strong>Delete Permanently</strong>.
          </span>
        </div>
      )}

      <section className="hub-card p-[var(--hub-card-pad)]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="w-full min-w-0 flex-1 overflow-x-auto no-scrollbar touch-pan-x">
            <UnderlineTabs<NoticeTab>
              ariaLabel="Filter notices"
              value={tab}
              onChange={setTab}
              options={tabOptions}
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            {tab === 'trash' && (
              <div
                role="group"
                aria-label="Trashbox category"
                className="inline-flex items-center p-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border-subtle)] shrink-0"
              >
                <button
                  type="button"
                  aria-pressed={trashSubTab === 'notices'}
                  onClick={() => setTrashSubTab('notices')}
                  className={`cursor-pointer px-3 py-1.5 rounded-full text-[0.7813rem] font-semibold transition-all whitespace-nowrap ${
                    trashSubTab === 'notices'
                      ? 'glass-active-pill text-[var(--hub-accent)]'
                      : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                  }`}
                >
                  Notices ({trashed.length})
                </button>
                <button
                  type="button"
                  aria-pressed={trashSubTab === 'files'}
                  onClick={() => setTrashSubTab('files')}
                  className={`cursor-pointer px-3 py-1.5 rounded-full text-[0.7813rem] font-semibold transition-all whitespace-nowrap ${
                    trashSubTab === 'files'
                      ? 'glass-active-pill text-[var(--hub-accent)]'
                      : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                  }`}
                >
                  Files ({trashedResources.length})
                </button>
              </div>
            )}

            {tab !== 'trash' && (
              <RippleButton
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{canPostDirectly ? 'Post Notice' : 'Sign in to Post'}</span>
              </RippleButton>
            )}
          </div>
        </div>

        {/* Main Notice Tabs Manager: Add, Delete, Reorder all main tabs */}
        {onUpdateCustomTopTabs && tab !== 'trash' && (
          <div className="mt-2 pt-2 border-t border-[var(--hub-border-subtle)]">
            <TabManagerBar
              compact
              hidePillsWhenIdle
              minTabs={1}
              tabs={managedTopTabs}
              activeId={String(tab)}
              onSelect={(id) => setTab(id as NoticeTab)}
              addPlaceholder="New notice tab…"
              addButtonLabel="Add tab"
              onAddTab={(label, tone) => {
                const clean = label.trim();
                if (!clean) return;
                if (managedTopTabs.some((t) => t.id.toLowerCase() === clean.toLowerCase() || t.label.toLowerCase() === clean.toLowerCase())) {
                  onToast(`Tab "${clean}" already exists.`);
                  return;
                }
                const next = [...managedTopTabs, { id: clean, label: clean, tone }];
                onUpdateCustomTopTabs(next);
                setTab(clean as NoticeTab);
                onToast(`Added tab "${clean}".`);
              }}
              onDeleteTab={(id) => {
                if (managedTopTabs.length <= 1) {
                  onToast('Keep at least one tab.');
                  return;
                }
                const next = managedTopTabs.filter((t) => t.id !== id);
                onUpdateCustomTopTabs(next);
                if (tab === id) setTab(next[0].id as NoticeTab);
                onToast('Removed tab.');
              }}
              onReorderTabs={(next) => onUpdateCustomTopTabs(next)}
              onResetTabs={() => {
                onUpdateCustomTopTabs(DEFAULT_NOTICE_TOP_TABS);
                onToast('Restored default notice tabs.');
              }}
            />
          </div>
        )}

        {/* DEADLINE WISE REFERENCE HIERARCHY & GENERAL PINNED MENU */}
        {tab === 'deadlines' && (
          <div className="mt-3 space-y-2.5">
            {/* Uncollapsed General Pinned Banner (Notices + Pinned Tab Files with inline controls) */}
            <div className="rounded-2xl border border-amber-300/80 dark:border-amber-500/35 bg-amber-50/90 dark:bg-amber-950/25 overflow-hidden">
              <button
                type="button"
                onClick={() => setUniversalExpanded((v) => !v)}
                className="cursor-pointer w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left"
              >
                <span className="inline-flex items-center gap-2 text-[0.8438rem] font-bold text-amber-800 dark:text-amber-300">
                  <Pin className="w-3.5 h-3.5" fill="currentColor" />
                  <span>General</span>
                  <span className="px-2 py-0.5 rounded-full text-[0.6875rem] bg-amber-200/80 dark:bg-amber-500/25 tabular-nums">
                    {universalNotices.length + pinnedTabFiles.length}
                  </span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-amber-700 dark:text-amber-300 transition-transform ${
                    universalExpanded ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {universalExpanded && (
                <div className="px-3.5 pb-3.5 space-y-2 border-t border-amber-200/70 dark:border-amber-500/20 pt-2.5">
                  {universalNotices.length === 0 && pinnedTabFiles.length === 0 ? (
                    <p className="text-[0.7813rem] text-amber-800/80 dark:text-amber-200/70">
                      No pinned General notices or pinned files yet.
                    </p>
                  ) : (
                    <>
                      {universalNotices.map((u) => {
                        const tone = getToneStyles(u.tone, themeMode);
                        const dueAt = getNoticeDueAt(u);
                        const courseLabel = formatNoticeCourseLabel(u, courses, showCourseCodeOnNotices);
                        const categoryTag = getCategoryTag(u, courseLabel);
                        const overdue = !u.completed && isNoticeOverdue(u);
                        const allowEdit = canEditNotice(u, authUser?.uid, isAdminView);
                        const allowDelete = canSoftDeleteNotice(u, authUser?.uid, isAdminView);
                        const noticeAttachments = u.attachments || [];

                        return (
                          <div
                            key={u.id}
                            className="rounded-xl px-3 py-2.5 bg-white/88 dark:bg-white/6 border border-amber-200/80 dark:border-amber-500/25 hover:border-amber-400 transition-colors space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0 text-[0.7188rem]">
                                <span
                                  className="font-bold whitespace-nowrap"
                                  style={{ color: tone.text }}
                                >
                                  {courseLabel}
                                </span>
                                {categoryTag && (
                                  <>
                                    <span aria-hidden="true" className="text-[var(--hub-text-muted)]/60">·</span>
                                    <span className="font-semibold text-[var(--hub-text-muted)] whitespace-nowrap">
                                      {categoryTag}
                                    </span>
                                  </>
                                )}
                                <span aria-hidden="true" className="text-[var(--hub-text-muted)]/60">·</span>
                                <span className="inline-flex items-center gap-1 text-[var(--hub-text-muted)] tabular-nums whitespace-nowrap">
                                  <Calendar className="w-3 h-3" />
                                  <span>{formatShortDate(dueAt || u.publishedAt)}</span>
                                </span>
                                {u.completed ? (
                                  <>
                                    <span aria-hidden="true" className="text-[var(--hub-text-muted)]/60">·</span>
                                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>Completed</span>
                                    </span>
                                  </>
                                ) : overdue ? (
                                  <>
                                    <span aria-hidden="true" className="text-[var(--hub-text-muted)]/60">·</span>
                                    <span className="font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                                      Overdue
                                    </span>
                                  </>
                                ) : (
                                  dueAt && <LiveCountdown expiresAt={dueAt} prefix="Due in" compact className="ml-0.5" />
                                )}
                                {u.authorName && (
                                  <>
                                    <span aria-hidden="true" className="text-[var(--hub-text-muted)]/60">·</span>
                                    {onOpenUserProfile ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenUserProfile({
                                            uid: u.authorUid,
                                            name: u.authorName!,
                                            studentId: u.studentId,
                                            role: u.authorName === 'Admin' ? 'admin' : 'student',
                                          })
                                        }
                                        className="cursor-pointer font-semibold text-[var(--hub-accent)] hover:underline whitespace-nowrap"
                                      >
                                        {u.authorName}
                                      </button>
                                    ) : (
                                      <span className="font-medium text-[var(--hub-text-muted)] whitespace-nowrap">
                                        {u.authorName}
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>

                              {/* All notice option buttons inline inside General pinned menu */}
                              <div className="flex items-center gap-0.5 shrink-0 -mt-0.5 -mr-1">
                                {dueAt && onToggleNoticeComplete && (
                                  <button
                                    type="button"
                                    onClick={() => onToggleNoticeComplete(u)}
                                    aria-label={u.completed ? `Mark ${u.title} incomplete` : `Mark ${u.title} complete`}
                                    title={u.completed ? 'Completed (click to reopen)' : 'Mark complete'}
                                    className={`cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center transition-colors ${
                                      u.completed
                                        ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/12 hover:bg-emerald-500/20'
                                        : 'text-[var(--hub-text-muted)] hover:bg-emerald-500/12 hover:text-emerald-600'
                                    }`}
                                  >
                                    {u.completed ? (
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                    ) : (
                                      <Circle className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleCopyNoticeLink(u)}
                                  aria-label={`Copy link to ${u.title}`}
                                  title="Copy direct notice link"
                                  className="cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-accent-soft)] hover:text-[var(--hub-accent)] transition-colors"
                                >
                                  {copiedId === u.id ? (
                                    <Check className="w-3.5 h-3.5 text-[var(--hub-green)]" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                {allowEdit && (
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(u)}
                                    aria-label={`Edit ${u.title}`}
                                    title="Edit notice"
                                    className="cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-accent-soft)] hover:text-[var(--hub-accent)] transition-colors"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {isAdminView && (
                                  <button
                                    type="button"
                                    onClick={() => onTogglePinNotice(u.id)}
                                    aria-label={u.pinned ? `Unpin ${u.title}` : `Pin ${u.title}`}
                                    title={u.pinned ? 'Unpin notice' : 'Pin notice to top'}
                                    className={`cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center transition-colors ${
                                      u.pinned
                                        ? 'bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]'
                                        : 'text-[var(--hub-text-muted)] hover:bg-[var(--hub-hover-tint)] hover:text-[var(--hub-accent)]'
                                    }`}
                                  >
                                    <Pin className="w-3.5 h-3.5" fill={u.pinned ? 'currentColor' : 'none'} />
                                  </button>
                                )}
                                {isAdminView && onArchiveNotice && (
                                  <button
                                    type="button"
                                    onClick={() => onArchiveNotice(u.id)}
                                    aria-label={`Send ${u.title} to History`}
                                    title="Send to History"
                                    className="cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-amber-soft)] hover:text-[var(--hub-amber)] transition-colors"
                                  >
                                    <Archive className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {allowDelete && (
                                  <button
                                    type="button"
                                    onClick={() => onSoftDeleteNotice(u.id)}
                                    aria-label={`Move ${u.title} to Trashbox`}
                                    title="Move to Trashbox"
                                    className="cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-red-soft)] hover:text-[var(--hub-red)] transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => onOpenNotice(u)}
                              className="cursor-pointer block w-full text-left group"
                            >
                              <div className="text-[0.875rem] font-bold text-[var(--hub-text)] group-hover:text-[var(--hub-accent)] transition-colors leading-snug">
                                {u.title}
                              </div>
                              <div className="text-[0.75rem] text-[var(--hub-text-muted)] line-clamp-2 mt-0.5 whitespace-pre-line">
                                {u.body}
                              </div>
                            </button>

                            {noticeAttachments.length > 0 && (
                              <div className="pt-1.5 border-t border-amber-200/50 dark:border-amber-500/20">
                                {renderAttachments(noticeAttachments)}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {pinnedTabFiles.length > 0 && (
                        <div className="pt-1 space-y-1.5">
                          <div className="text-[0.6875rem] font-bold uppercase tracking-wider text-amber-800/80 dark:text-amber-300/85 px-0.5">
                            Pinned Files ({pinnedTabFiles.length})
                          </div>
                          {pinnedTabFiles.map((res) => {
                            const crs = courses.find((c) => c.id === res.courseId);
                            const courseTitle = crs ? crs.name : 'General';
                            return (
                              <div
                                key={res.id}
                                className="rounded-xl px-3 py-2 bg-white/88 dark:bg-white/6 border border-amber-200/80 dark:border-amber-500/25 flex items-center gap-2.5"
                              >
                                <ResourceTypeBadge type={res.fileType} size="sm" />
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenResource
                                      ? onOpenResource(res)
                                      : (() => {
                                          const out = downloadResourceItem(res);
                                          if (out === 'downloaded') onToast(`Downloaded ${res.fileName || res.title}`);
                                          else if (out === 'opened') onToast(`Opened ${res.title}`);
                                        })()
                                  }
                                  className="cursor-pointer min-w-0 flex-1 text-left group"
                                >
                                  <div className="text-[0.8125rem] font-bold text-[var(--hub-text)] group-hover:text-[var(--hub-accent)] truncate">
                                    {res.title}
                                  </div>
                                  <div className="text-[0.6875rem] text-[var(--hub-text-muted)] flex flex-wrap items-center gap-x-1.5 tabular-nums">
                                    <span className="font-semibold text-[var(--hub-accent)]">{courseTitle}</span>
                                    <span>·</span>
                                    <span>{formatShortDate(res.uploadedAt)}</span>
                                    <span>·</span>
                                    <span>{res.fileType} · {res.sizeLabel}</span>
                                    {res.uploadedBy && (
                                      <>
                                        <span>·</span>
                                        {onOpenUserProfile ? (
                                          <span
                                            role="button"
                                            tabIndex={0}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onOpenUserProfile({
                                                name: res.uploadedBy,
                                                role: res.uploadedBy === 'Admin' ? 'admin' : 'student',
                                              });
                                            }}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter' || e.key === ' ') {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                onOpenUserProfile({
                                                  name: res.uploadedBy,
                                                  role: res.uploadedBy === 'Admin' ? 'admin' : 'student',
                                                });
                                              }
                                            }}
                                            className="font-semibold text-[var(--hub-text)] hover:text-[var(--hub-accent)] hover:underline"
                                          >
                                            {res.uploadedBy}
                                          </span>
                                        ) : (
                                          <span>{res.uploadedBy}</span>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </button>
                                <div className="flex items-center gap-1 shrink-0">
                                  {onPreviewFile && res.fileType !== 'LINK' && (
                                    <button
                                      type="button"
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
                                      className="cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)] hover:text-[var(--hub-accent)]"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    aria-label={res.fileType === 'LINK' ? `Open ${res.title}` : `Download ${res.title}`}
                                    title={res.fileType === 'LINK' ? 'Open link' : 'Download file'}
                                    onClick={() => {
                                      const out = downloadResourceItem(res);
                                      if (out === 'downloaded') onToast(`Downloaded ${res.fileName || res.title}`);
                                      else if (out === 'opened') onToast(`Opened ${res.title}`);
                                    }}
                                    className="cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] hover:bg-[var(--hub-accent)] hover:text-white transition-colors"
                                  >
                                    {res.fileType === 'LINK' ? (
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    ) : (
                                      <Download className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* 2 Sub-Tabs (All Active | History) + Load sample notices */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
                <button
                  type="button"
                  onClick={() => setDwStatus('all_active')}
                  className={`cursor-pointer px-3 py-1 rounded-full text-[0.75rem] font-bold transition-colors ${
                    dwStatus === 'all_active'
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                      : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                  }`}
                >
                  All Active <span className="tabular-nums opacity-80 ml-0.5">{dwActivePool.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDwStatus('history')}
                  className={`cursor-pointer px-3 py-1 rounded-full text-[0.75rem] font-bold transition-colors ${
                    dwStatus === 'history'
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                      : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                  }`}
                >
                  History <span className="tabular-nums opacity-80 ml-0.5">{dwHistoryPool.length}</span>
                </button>
              </div>
            </div>

            {/* Progressive Nested Filter Tree — next list appears after clicking its parent category */}
            <div className="space-y-1.5 text-[0.75rem]">
              {/* Row 1: All | General | Course Wise (always visible) */}
              <div className="flex flex-wrap items-center justify-between gap-2 py-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['all', 'general', 'course'] as const).map((s) => {
                    const count =
                      s === 'all'
                        ? dwBasePool.length
                        : dwBasePool.filter((n) => n.scope === s).length;
                    const lbl = s === 'all' ? 'All' : s === 'general' ? 'General' : 'Course Wise';
                    const isActive = dwScope === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          setDwScope(s);
                          if (s !== 'course') {
                            setDwTrack('all');
                            setDwCategory('all');
                            setDwCourseId('all');
                            setDwCoursesOpen(false);
                          }
                        }}
                        className={`cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-semibold transition-colors whitespace-nowrap ${
                          isActive
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-[var(--hub-surface)] border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] hover:border-blue-400/50'
                        }`}
                      >
                        <span>{lbl}</span>
                        <span className="tabular-nums text-[10px] opacity-80">{count}</span>
                        {s === 'course' &&
                          (isActive ? (
                            <ChevronDown className="w-3 h-3 opacity-85" />
                          ) : (
                            <ChevronRight className="w-3 h-3 opacity-60" />
                          ))}
                      </button>
                    );
                  })}
                </div>

                {hasDwFilters && (
                  <button
                    type="button"
                    onClick={resetDwFilters}
                    className="cursor-pointer inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-surface-soft)] transition-colors whitespace-nowrap"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear filters</span>
                  </button>
                )}
              </div>

              {/* Row 2: All | Theories | Practical (reveals after clicking Course Wise) */}
              {dwScope === 'course' && (
                <div className="ml-2.5 pl-3 border-l border-slate-300/80 dark:border-white/15 flex flex-wrap items-center gap-1.5 py-0.5">
                  {(['all', 'theories', 'practical'] as const).map((tr) => {
                    const count =
                      tr === 'all'
                        ? dwScopePool.length
                        : dwScopePool.filter((n) => (n.categoryTrack || 'practical') === tr).length;
                    const lbl = tr === 'all' ? 'All' : tr === 'theories' ? 'Theories' : 'Practical';
                    const isActive = dwTrack === tr;
                    return (
                      <button
                        key={tr}
                        type="button"
                        onClick={() => {
                          setDwTrack(tr);
                          setDwCategory('all');
                          setDwCourseId('all');
                          if (tr === 'all') setDwCoursesOpen(false);
                        }}
                        className={`cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-semibold transition-colors whitespace-nowrap ${
                          isActive
                            ? 'bg-violet-600 text-white border-violet-600'
                            : 'bg-[var(--hub-surface)] border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] hover:border-violet-400/50'
                        }`}
                      >
                        <span>{lbl}</span>
                        <span className="tabular-nums text-[10px] opacity-80">{count}</span>
                        {tr !== 'all' &&
                          (isActive ? (
                            <ChevronDown className="w-3 h-3 opacity-85" />
                          ) : (
                            <ChevronRight className="w-3 h-3 opacity-60" />
                          ))}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Row 3: Track-Specific Category Tabs (Theories vs Practical) + General + Courses Toggle */}
              {dwScope === 'course' && dwTrack !== 'all' && (() => {
                const trackCategoryTabs =
                  dwTrack === 'theories' ? theoriesCategoryTabs : practicalCategoryTabs;
                const updateTrackCategoryTabs =
                  dwTrack === 'theories'
                    ? onUpdateCustomTheoriesCategoryTabs || onUpdateCustomCategoryTabs
                    : onUpdateCustomPracticalCategoryTabs || onUpdateCustomCategoryTabs;

                return (
                  <div className="ml-5 pl-3 border-l border-slate-300/80 dark:border-white/15 flex flex-wrap items-center gap-1.5 py-0.5">
                    <TabManagerBar
                      compact
                      tabs={trackCategoryTabs}
                      activeId={dwCategory}
                      allLabel="All"
                      allId="all"
                      allCount={dwTrackPool.length}
                      counts={Object.fromEntries(
                        trackCategoryTabs.map((ct) => [
                          ct.id,
                          dwTrackPool.filter((n) => n.badgeLabel.toLowerCase() === ct.label.toLowerCase()).length,
                        ])
                      )}
                      onSelect={(id) => {
                        setDwCategory(id);
                        setDwCourseId('all');
                        if (id === 'universal' || id === 'all') {
                          setDwCoursesOpen(false);
                        } else {
                          setDwCoursesOpen(true);
                        }
                      }}
                      addPlaceholder={dwTrack === 'theories' ? 'New theory sub-tab…' : 'New practical sub-tab…'}
                      addButtonLabel="Add tab"
                      onAddTab={
                        updateTrackCategoryTabs
                          ? (label, tone) => {
                              const next = [...trackCategoryTabs, { id: label, label, tone }];
                              updateTrackCategoryTabs(next);
                              onToast(`Added ${dwTrack} sub-tab "${label}".`);
                            }
                          : undefined
                      }
                      onDeleteTab={
                        updateTrackCategoryTabs
                          ? (id) => {
                              const next = trackCategoryTabs.filter((t) => t.id !== id);
                              updateTrackCategoryTabs(next);
                              if (dwCategory === id) setDwCategory('all');
                            }
                          : undefined
                      }
                      onReorderTabs={
                        updateTrackCategoryTabs
                          ? (next) => updateTrackCategoryTabs(next)
                          : undefined
                      }
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = dwCategory === 'universal' ? 'all' : 'universal';
                        setDwCategory(next);
                        setDwCourseId('all');
                        setDwCoursesOpen(false);
                      }}
                      className={`cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-semibold transition-colors whitespace-nowrap ${
                        dwCategory === 'universal'
                          ? 'bg-amber-500 text-white border-amber-500'
                          : 'bg-amber-50 dark:bg-amber-500/12 border-amber-300 dark:border-amber-500/35 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      <Pin className="w-3 h-3" />
                      <span>General</span>
                      <span className="tabular-nums text-[10px] font-bold">{universalNotices.length}</span>
                    </button>
                  {dwCategory === 'all' && (
                    <button
                      type="button"
                      onClick={() => setDwCoursesOpen((v) => !v)}
                      className={`cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-semibold transition-colors whitespace-nowrap ${
                        dwCoursesOpen
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-[var(--hub-surface)] border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] hover:border-emerald-400/50'
                      }`}
                    >
                      <span>Courses</span>
                      {dwCoursesOpen ? (
                        <ChevronDown className="w-3 h-3 opacity-85" />
                      ) : (
                        <ChevronRight className="w-3 h-3 opacity-60" />
                      )}
                    </button>
                  )}
                  </div>
                );
              })()}

              {/* Row 4: Courses (reveals after clicking a category tab or Courses toggle) */}
              {dwScope === 'course' &&
                dwTrack !== 'all' &&
                dwCategory !== 'universal' &&
                (dwCategory !== 'all' || dwCoursesOpen) && (
                  <div className="ml-8 pl-3 border-l border-slate-300/80 dark:border-white/15 flex flex-wrap items-center gap-1.5 py-0.5">
                    <button
                      type="button"
                      onClick={() => setDwCourseId('all')}
                      className={`cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-semibold transition-colors whitespace-nowrap ${
                        dwCourseId === 'all'
                          ? 'bg-emerald-100 dark:bg-emerald-500/25 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                          : 'bg-[var(--hub-surface)] border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                      }`}
                    >
                      <span>All Courses</span>
                      <span className="tabular-nums text-[10px]">{dwCategoryPool.length}</span>
                    </button>
                    {courses.map((c) => {
                      const tone = getToneStyles(c.tone, themeMode);
                      const count = dwCategoryPool.filter((n) => n.courseId === c.id).length;
                      const activeCrs = dwCourseId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setDwCourseId(c.id)}
                          style={
                            activeCrs
                              ? { backgroundColor: tone.bg, borderColor: tone.text, color: tone.text }
                              : undefined
                          }
                          className={`cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-semibold transition-colors whitespace-nowrap ${
                            activeCrs
                              ? ''
                              : 'bg-[var(--hub-surface)] border-[var(--hub-border)] text-[var(--hub-text)] hover:bg-[var(--hub-surface-soft)]'
                          }`}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: tone.text }}
                          />
                          <span>{c.shortLabel || c.name}</span>
                          <span className="tabular-nums text-[10px] opacity-75">{count}</span>
                        </button>
                      );
                    })}
                    {onAddGlobalCourse && !addingInlineCourse && (
                      <button
                        type="button"
                        onClick={() => setAddingInlineCourse(true)}
                        className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-dashed border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-accent)] hover:border-[var(--hub-accent)]/60 font-semibold whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add tab</span>
                      </button>
                    )}
                    {onAddGlobalCourse && addingInlineCourse && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!inlineCourseName.trim()) return;
                          const id = await onAddGlobalCourse(inlineCourseName.trim());
                          if (id) setDwCourseId(id);
                          setInlineCourseName('');
                          setAddingInlineCourse(false);
                        }}
                        className="inline-flex items-center gap-1"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={inlineCourseName}
                          onChange={(e) => setInlineCourseName(e.target.value)}
                          placeholder="New course name…"
                          className="w-32 px-2.5 py-0.5 rounded-full border border-[var(--hub-accent)] bg-[var(--hub-surface)] text-[11px] outline-none"
                        />
                        <button
                          type="submit"
                          className="cursor-pointer w-5 h-5 rounded-full bg-[var(--hub-accent)] text-white inline-flex items-center justify-center"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingInlineCourse(false);
                            setInlineCourseName('');
                          }}
                          className="cursor-pointer w-5 h-5 rounded-full border border-[var(--hub-border)] text-[var(--hub-text-muted)] inline-flex items-center justify-center"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </form>
                    )}
                  </div>
                )}
            </div>
          </div>
        )}

        {(tab === 'trash' ? (trashSubTab === 'notices' ? trashed.length === 0 : trashedResources.length === 0) : list.length === 0) ? (
          <div className="py-12 text-center">
            {tab === 'trash' ? (
              <Trash2 className="w-8 h-8 mx-auto text-[var(--hub-text-muted)]/50 mb-2" />
            ) : tab === 'deadlines' ? (
              <CalendarClock className="w-8 h-8 mx-auto text-[var(--hub-text-muted)]/50 mb-2" />
            ) : tab === 'timeline' ? (
              <GitCommitVertical className="w-8 h-8 mx-auto text-[var(--hub-text-muted)]/50 mb-2" />
            ) : (
              <History className="w-8 h-8 mx-auto text-[var(--hub-text-muted)]/50 mb-2" />
            )}
            <p className="text-[0.9063rem] font-semibold text-[var(--hub-text)]">
              {tab === 'trash'
                ? trashSubTab === 'files'
                  ? 'No deleted files in Trashbox'
                  : 'No deleted notices in Trashbox'
                : tab === 'deadlines'
                  ? 'No upcoming deadlines'
                  : tab === 'timeline'
                    ? 'No notices on the Timeline yet'
                    : tab === 'history'
                      ? 'No past or archived notices yet'
                      : 'No notices in this section'}
            </p>
            <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-1 max-w-sm mx-auto">
              {tab === 'trash'
                ? 'Deleted items appear here for recovery or permanent removal.'
                : tab === 'deadlines'
                  ? 'Set a Due date & time when posting a notice to track countdowns here. Once due passes, it moves to History.'
                  : tab === 'timeline'
                    ? 'Only active notices with a Due date & time appear on the chronological Timeline rail.'
                    : tab === 'history'
                      ? 'Notices automatically move here when their Due time passes, or when archived manually.'
                      : 'Try another tab or post a new notice.'}
            </p>
          </div>
        ) : tab === 'trash' && trashSubTab === 'files' ? (
          <ul className="space-y-3 mt-4">
            {trashedResources.map((res) => (
              <li
                key={res.id}
                className="rounded-[20px] p-4 border border-[var(--hub-red)]/25 bg-[var(--hub-surface-soft)] flex flex-wrap items-center justify-between gap-3"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    const out = downloadResourceItem(res);
                    if (out === 'downloaded') onToast(`Downloaded ${res.fileName || res.title}`);
                    else if (out === 'opened') onToast(`Opened ${res.title}`);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      const out = downloadResourceItem(res);
                      if (out === 'downloaded') onToast(`Downloaded ${res.fileName || res.title}`);
                      else if (out === 'opened') onToast(`Opened ${res.title}`);
                    }
                  }}
                  className="cursor-pointer flex items-center gap-3 min-w-0 flex-1"
                >
                  <ResourceTypeBadge type={res.fileType} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[0.9375rem] font-bold text-[var(--hub-text)] truncate">
                      {res.title}
                    </div>
                    <div className="text-[0.75rem] text-[var(--hub-text-muted)]">
                      {res.fileType} • {res.sizeLabel} • Deleted
                      {res.deletedByName ? ` by ${res.deletedByName}` : ''}
                      {res.deletedAt ? ` • ${formatShortDate(res.deletedAt)}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onRestoreTrashedResource && (
                    <RippleButton
                      onClick={() => onRestoreTrashedResource(res.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[0.7813rem] font-semibold bg-[var(--hub-green-soft)] text-[var(--hub-green)] hover:brightness-95"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Keep / Restore</span>
                    </RippleButton>
                  )}
                  {onDeleteResourcePermanently && (
                    <RippleButton
                      onClick={() => onDeleteResourcePermanently(res.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[0.7813rem] font-semibold bg-[var(--hub-red-soft)] text-[var(--hub-red)] hover:brightness-95"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Permanently</span>
                    </RippleButton>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : tab === 'trash' ? (
          /* --- ADMIN TRASHBOX LIST (NOTICES) --- */
          <ul className="space-y-3 mt-4">
            {trashed.map((notice) => {
              const tone = getToneStyles(notice.tone, themeMode);
              const courseLabel = formatNoticeCourseLabel(notice, courses, showCourseCodeOnNotices);
              const noticeAttachments = notice.attachments || [];
              return (
                <li
                  key={notice.id}
                  className="rounded-[18px] p-4 border-[1.5px] border-[var(--hub-red)]/45 bg-[var(--hub-surface-strong)] shadow-[0_2px_10px_-3px_rgba(15,23,42,0.1)] dark:shadow-[0_2px_12px_-3px_rgba(0,0,0,0.45)] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[0.8125rem] font-bold border whitespace-nowrap"
                        style={{
                          backgroundColor: tone.bg,
                          color: tone.text,
                          borderColor: tone.softBorder,
                        }}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: tone.text }}
                        />
                        <span>{courseLabel}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[0.7813rem] font-semibold bg-white/75 dark:bg-white/8 text-[var(--hub-text)]/85 border border-[var(--hub-border-subtle)] tabular-nums">
                        <Calendar className="w-3.5 h-3.5 text-[var(--hub-accent)]" />
                        <span>{formatShortDate(notice.publishedAt)}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[0.7188rem] font-bold bg-[var(--hub-red-soft)] text-[var(--hub-red)]">
                        <Trash2 className="w-3 h-3" />
                        <span>
                          Deleted{notice.deletedByName ? ` by ${notice.deletedByName}` : ''}
                          {notice.deletedAt ? ` • ${formatShortDate(notice.deletedAt)}` : ''}
                        </span>
                      </span>
                    </div>
                  </div>

                  <div>
                    <h2 className="text-[1rem] font-bold text-[var(--hub-text)]">{notice.title}</h2>
                    {notice.authorName && (
                      <p className="text-[0.75rem] font-semibold text-[var(--hub-text-muted)] mt-0.5 inline-flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5 text-[var(--hub-green)]" />
                        <span>Originally posted by </span>
                        {onOpenUserProfile ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenUserProfile({
                                uid: notice.authorUid,
                                name: notice.authorName!,
                                studentId: notice.studentId,
                                role: notice.authorName === 'Admin' ? 'admin' : 'student',
                              })
                            }
                            className="cursor-pointer font-bold text-[var(--hub-accent)] hover:underline"
                          >
                            {notice.authorName}
                            {notice.studentId ? ` (${notice.studentId})` : ''}
                          </button>
                        ) : (
                          <span>
                            {notice.authorName}
                            {notice.studentId ? ` (${notice.studentId})` : ''}
                          </span>
                        )}
                      </p>
                    )}
                    <p className="mt-1.5 text-[0.875rem] leading-[1.6] text-[var(--hub-text)]/88 whitespace-pre-line">
                      {notice.body}
                    </p>
                  </div>

                  {renderAttachments(noticeAttachments)}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--hub-border-subtle)]">
                    <RippleButton
                      onClick={() => onRestoreTrashedNotice(notice.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[0.7813rem] font-semibold bg-[var(--hub-green-soft)] text-[var(--hub-green)] hover:brightness-95"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Keep / Restore</span>
                    </RippleButton>
                    <RippleButton
                      onClick={() => openEditModal(notice)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[0.7813rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] hover:brightness-95"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Modify & Post</span>
                    </RippleButton>
                    <RippleButton
                      onClick={() => onDeleteNoticePermanently(notice.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[0.7813rem] font-semibold bg-[var(--hub-red-soft)] text-[var(--hub-red)] hover:brightness-95"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Permanently</span>
                    </RippleButton>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : tab === 'deadlines' || tab === 'timeline' ? (
          /* --- DEADLINE WISE (SOLID RAIL + DOTS) & POST DATE (DASHED RAIL + HOLLOW CIRCLES) TIMELINE --- */
          (() => {
            const timelineItems = tab === 'deadlines' ? dueNotices : postDateNotices;
            const isPostDate = tab === 'timeline';
            return (
              <ul className="mt-4 flex flex-col">
                {timelineItems.map((notice, idx) => {
                  const tone = getToneStyles(notice.tone, themeMode);
                  const dueAt = getNoticeDueAt(notice);
                  const noticeAttachments = notice.attachments || [];
                  const courseLabel = formatNoticeCourseLabel(notice, courses, showCourseCodeOnNotices);
                  const categoryTag = getCategoryTag(notice, courseLabel);
                  const displayDate = formatShortDate(isPostDate ? notice.publishedAt : dueAt || notice.publishedAt);
                  const allowEdit = canEditNotice(notice, authUser?.uid, isAdminView);
                  const allowDelete = canSoftDeleteNotice(notice, authUser?.uid, isAdminView);
                  const relAge = formatRelativeAge(notice.publishedAt, nowMs);
                  const overdue = !notice.completed && !isPostDate && isNoticeOverdue(notice);
                  const isFirst = idx === 0;
                  const isLast = idx === timelineItems.length - 1;
                  const dotColor = notice.completed ? '#10b981' : overdue ? '#e11d48' : tone.text;

                  return (
                    <li
                      key={notice.id}
                      className={`grid grid-cols-[20px_minmax(0,1fr)] sm:grid-cols-[126px_24px_minmax(0,1fr)] gap-2.5 sm:gap-3 items-stretch ${
                        isLast ? 'pb-0' : 'pb-3'
                      }`}
                    >
                      {/* Desktop Left Date Column (clean unboxed typography, aligned to dot center at y=24px) */}
                      <div className="hidden sm:flex flex-col items-end pt-[14px] text-right">
                        <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)] tabular-nums leading-tight whitespace-nowrap">
                          {displayDate}
                        </span>
                        <span className="text-[0.6875rem] text-[var(--hub-text-muted)] tabular-nums mt-0.5 whitespace-nowrap">
                          {isPostDate
                            ? `${formatClockTime(notice.publishedAt)}${relAge ? ` · ${relAge}` : ''}`
                            : dueAt
                              ? formatClockTime(dueAt)
                              : ''}
                        </span>
                      </div>

                      {/* Middle Rail + Marker Column (rail centered mathematically at 50% of this column) */}
                      <div className="relative flex justify-center self-stretch">
                        {!isFirst && (
                          <span
                            aria-hidden="true"
                            className={`absolute left-1/2 -translate-x-1/2 top-0 h-[24px] w-0 ${
                              isPostDate
                                ? 'border-l-[2px] border-dashed border-indigo-400/60 dark:border-indigo-400/45'
                                : 'border-l-[2px] border-slate-300/90 dark:border-white/20'
                            }`}
                          />
                        )}
                        {!isLast && (
                          <span
                            aria-hidden="true"
                            className={`absolute left-1/2 -translate-x-1/2 top-[24px] bottom-0 w-0 ${
                              isPostDate
                                ? 'border-l-[2px] border-dashed border-indigo-400/60 dark:border-indigo-400/45'
                                : 'border-l-[2px] border-slate-300/90 dark:border-white/20'
                            }`}
                          />
                        )}
                        {isPostDate ? (
                          <span
                            aria-hidden="true"
                            className="relative z-10 mt-[18px] w-3 h-3 rounded-full bg-[var(--hub-surface-strong)] border-[2px] border-indigo-500 dark:border-indigo-400 shrink-0"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="relative z-10 mt-[18px] w-3 h-3 rounded-full ring-4 ring-[var(--hub-surface-strong)] shrink-0"
                            style={{ backgroundColor: dotColor }}
                          />
                        )}
                      </div>

                      {/* Right Card */}
                      <div
                        className={`rounded-[14px] px-3.5 py-3 sm:px-4 sm:py-3.5 border transition-colors min-w-0 ${
                          notice.pinned
                            ? 'bg-[var(--hub-accent-soft)]/30 border-[var(--hub-accent)]/45'
                            : 'bg-[var(--hub-surface-strong)] border-[var(--hub-border)] hover:border-[var(--hub-accent)]/45'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          {/* Quiet unboxed metadata line */}
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0 text-[0.75rem] leading-snug pt-0.5">
                            <span
                              className="font-semibold whitespace-nowrap"
                              style={{ color: tone.text }}
                            >
                              {courseLabel}
                            </span>

                            {categoryTag && (
                              <>
                                <span aria-hidden="true" className="text-[var(--hub-text-muted)]/60">·</span>
                                <span className="font-medium text-[var(--hub-text-muted)] whitespace-nowrap">
                                  {categoryTag}
                                </span>
                              </>
                            )}

                            {notice.pinned && (
                              <Pin
                                className="w-3 h-3 text-[var(--hub-accent)] shrink-0"
                                fill="currentColor"
                                aria-label="Pinned"
                              />
                            )}

                            {isPostDate && dueAt && (
                              <>
                                <span aria-hidden="true" className="text-[var(--hub-text-muted)]/60">·</span>
                                <span className="text-[var(--hub-text-muted)] tabular-nums whitespace-nowrap">
                                  Due {formatShortDate(dueAt)}
                                </span>
                              </>
                            )}

                            <span className="sm:hidden inline-flex items-center gap-1.5 text-[var(--hub-text-muted)] tabular-nums whitespace-nowrap">
                              <span aria-hidden="true" className="opacity-60">·</span>
                              <span>{displayDate}</span>
                            </span>

                            {notice.completed ? (
                              <>
                                <span aria-hidden="true" className="text-[var(--hub-text-muted)]/60">·</span>
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Completed</span>
                                </span>
                              </>
                            ) : overdue ? (
                              <>
                                <span aria-hidden="true" className="text-[var(--hub-text-muted)]/60">·</span>
                                <span className="font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                                  Overdue
                                </span>
                              </>
                            ) : (
                              !isPostDate &&
                              dueAt &&
                              !notice.archived && (
                                <LiveCountdown
                                  expiresAt={dueAt}
                                  prefix="Due in"
                                  compact
                                  className="ml-0.5"
                                />
                              )
                            )}
                          </div>

                          {/* Compact Actions */}
                          <div className="flex items-center gap-0.5 shrink-0 -mt-0.5 -mr-1">
                            {dueAt && onToggleNoticeComplete && (
                              <button
                                type="button"
                                onClick={() => onToggleNoticeComplete(notice)}
                                aria-label={notice.completed ? `Mark ${notice.title} incomplete` : `Mark ${notice.title} complete`}
                                title={notice.completed ? 'Completed (click to reopen)' : 'Mark complete'}
                                className={`cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center transition-colors ${
                                  notice.completed
                                    ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/12 hover:bg-emerald-500/20'
                                    : 'text-[var(--hub-text-muted)] hover:bg-emerald-500/12 hover:text-emerald-600'
                                }`}
                              >
                                {notice.completed ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                ) : (
                                  <Circle className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopyNoticeLink(notice)}
                              aria-label={`Copy link to ${notice.title}`}
                              title="Copy direct notice link"
                              className="cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-accent-soft)] hover:text-[var(--hub-accent)] transition-colors"
                            >
                              {copiedId === notice.id ? (
                                <Check className="w-3.5 h-3.5 text-[var(--hub-green)]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            {allowEdit && !notice.archived && (
                              <button
                                type="button"
                                onClick={() => openEditModal(notice)}
                                aria-label={`Edit ${notice.title}`}
                                title="Edit notice"
                                className="cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-accent-soft)] hover:text-[var(--hub-accent)] transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {isAdminView && !notice.archived && (
                              <button
                                type="button"
                                onClick={() => onTogglePinNotice(notice.id)}
                                aria-label={notice.pinned ? `Unpin ${notice.title}` : `Pin ${notice.title}`}
                                title={notice.pinned ? 'Unpin notice' : 'Pin notice to top'}
                                className={`cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center transition-colors ${
                                  notice.pinned
                                    ? 'bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]'
                                    : 'text-[var(--hub-text-muted)] hover:bg-[var(--hub-hover-tint)] hover:text-[var(--hub-accent)]'
                                }`}
                              >
                                <Pin className="w-3.5 h-3.5" fill={notice.pinned ? 'currentColor' : 'none'} />
                              </button>
                            )}
                            {isAdminView && !notice.archived && onArchiveNotice && (
                              <button
                                type="button"
                                onClick={() => onArchiveNotice(notice.id)}
                                aria-label={`Send ${notice.title} to History`}
                                title="Send to History"
                                className="cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-amber-soft)] hover:text-[var(--hub-amber)] transition-colors"
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {allowDelete && !notice.archived && (
                              <button
                                type="button"
                                onClick={() => onSoftDeleteNotice(notice.id)}
                                aria-label={`Move ${notice.title} to Trashbox`}
                                title="Move to Trashbox"
                                className="cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-red-soft)] hover:text-[var(--hub-red)] transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenNotice(notice)}
                          className="cursor-pointer block w-full text-left mt-1.5 group"
                        >
                          <h2 className="text-[0.9375rem] font-bold text-[var(--hub-text)] group-hover:text-[var(--hub-accent)] transition-colors leading-snug">
                            {notice.title}
                          </h2>
                          <p className="mt-0.5 text-[0.8125rem] leading-[1.5] text-[var(--hub-text-muted)] whitespace-pre-line line-clamp-2">
                            {notice.body}
                          </p>
                        </button>

                        {noticeAttachments.length > 0 && (
                          <div className="mt-2.5 pt-2.5 border-t border-[var(--hub-border-subtle)]">
                            {renderAttachments(noticeAttachments)}
                          </div>
                        )}
                        {notice.authorName && (
                          <div className="mt-1.5 flex items-center gap-1.5 text-[0.7188rem] text-[var(--hub-text-muted)]">
                            <span>Posted by</span>
                            {onOpenUserProfile ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenUserProfile({
                                    uid: notice.authorUid,
                                    name: notice.authorName!,
                                    studentId: notice.studentId,
                                    role: notice.authorName === 'Admin' ? 'admin' : 'student',
                                  });
                                }}
                                className="cursor-pointer font-semibold text-[var(--hub-accent)] hover:underline"
                              >
                                {notice.authorName}
                                {notice.studentId ? ` (${notice.studentId})` : ''}
                              </button>
                            ) : (
                              <span className="font-medium">
                                {notice.authorName}
                                {notice.studentId ? ` (${notice.studentId})` : ''}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            );
          })()
        ) : (
          /* --- STANDARD LIST VIEW (clean unboxed metadata, max 1 status indicator) --- */
          <ul className="space-y-2.5 mt-3">
            {list.map((notice) => {
              const tone = getToneStyles(notice.tone, themeMode);
              const dueAt = getNoticeDueAt(notice);
              const noticeAttachments = notice.attachments || [];
              const courseLabel = formatNoticeCourseLabel(notice, courses, showCourseCodeOnNotices);
              const categoryTag = getCategoryTag(notice, courseLabel);
              const overdue = !notice.completed && !notice.archived && isNoticeOverdue(notice);
              const allowEdit = canEditNotice(notice, authUser?.uid, isAdminView);
              const allowDelete = canSoftDeleteNotice(notice, authUser?.uid, isAdminView);

              return (
                <li
                  key={notice.id}
                  className={`px-4 py-3.5 rounded-[16px] border transition-colors flex flex-col gap-2 ${
                    notice.pinned
                      ? 'bg-[var(--hub-accent-soft)]/30 border-[var(--hub-accent)]/45'
                      : 'bg-[var(--hub-surface-strong)] border-[var(--hub-border)] hover:border-[var(--hub-accent)]/45'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <RippleButton
                      onClick={() => onOpenNotice(notice)}
                      className="flex-1 min-w-0 text-left px-1.5 py-1 -mx-1.5 -my-1 rounded-xl hover:bg-[var(--hub-hover-tint)] transition-colors flex flex-col gap-1.5"
                    >
                      {/* Clean unboxed header metadata */}
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[0.75rem]">
                        <span
                          className="font-semibold whitespace-nowrap"
                          style={{ color: tone.text }}
                        >
                          {courseLabel}
                        </span>

                        {categoryTag && (
                          <>
                            <span aria-hidden="true" className="text-[var(--hub-text-muted)]/60">·</span>
                            <span className="font-medium text-[var(--hub-text-muted)] whitespace-nowrap">
                              {categoryTag}
                            </span>
                          </>
                        )}

                        {notice.pinned && (
                          <Pin
                            className="w-3 h-3 text-[var(--hub-accent)] shrink-0"
                            fill="currentColor"
                            aria-label="Pinned"
                          />
                        )}

                        {notice.archived ? (
                          <>
                            <span aria-hidden="true" className="text-[var(--hub-text-muted)]/60">·</span>
                            <span className="font-medium text-[var(--hub-text-muted)] whitespace-nowrap">
                              {notice.archivedReason === 'expired' ? 'Due passed' : 'Archived'}
                              {notice.archivedAt ? ` ${formatShortDate(notice.archivedAt)}` : ''}
                            </span>
                          </>
                        ) : notice.completed ? (
                          <>
                            <span aria-hidden="true" className="text-[var(--hub-text-muted)]/60">·</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Completed</span>
                            </span>
                          </>
                        ) : overdue ? (
                          <>
                            <span aria-hidden="true" className="text-[var(--hub-text-muted)]/60">·</span>
                            <span className="font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                              Overdue
                            </span>
                          </>
                        ) : (
                          dueAt && <LiveCountdown expiresAt={dueAt} prefix="Due in" compact className="ml-0.5" />
                        )}
                      </div>

                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-[0.9688rem] font-bold text-[var(--hub-text)] leading-snug">
                            {notice.title}
                          </div>
                          <p className="mt-0.5 text-[0.8438rem] leading-[1.55] text-[var(--hub-text)]/82 whitespace-pre-line">
                            {notice.body}
                          </p>
                          <div className="mt-1.5 text-[0.7188rem] text-[var(--hub-text-muted)] tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span>{formatShortDate(notice.publishedAt)}</span>
                            {notice.authorName && (
                              <>
                                <span aria-hidden="true">·</span>
                                {onOpenUserProfile ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenUserProfile({
                                        uid: notice.authorUid,
                                        name: notice.authorName!,
                                        studentId: notice.studentId,
                                        role: notice.authorName === 'Admin' ? 'admin' : 'student',
                                      });
                                    }}
                                    className="cursor-pointer font-semibold text-[var(--hub-accent)] hover:underline"
                                  >
                                    {notice.authorName}
                                    {notice.studentId ? ` (${notice.studentId})` : ''}
                                  </button>
                                ) : (
                                  <span>
                                    {notice.authorName}
                                    {notice.studentId ? ` (${notice.studentId})` : ''}
                                  </span>
                                )}
                              </>
                            )}
                            {dueAt && !notice.archived && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Due {formatShortDate(dueAt)}</span>
                              </>
                            )}
                            {notice.updatedAt && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Edited {formatShortDate(notice.updatedAt)}</span>
                              </>
                            )}
                          </div>
                        </div>
                        {!notice.archived && (
                          <ChevronRight className="w-4 h-4 text-[var(--hub-text-muted)] shrink-0 hidden sm:block mt-0.5" />
                        )}
                      </div>
                    </RippleButton>

                    {/* Actions column */}
                    {!notice.archived && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyNoticeLink(notice)}
                          aria-label={`Copy link to ${notice.title}`}
                          title="Copy direct notice link"
                          className="cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-accent-soft)] hover:text-[var(--hub-accent)] transition-colors"
                        >
                          {copiedId === notice.id ? (
                            <Check className="w-3.5 h-3.5 text-[var(--hub-green)]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        {allowEdit && (
                          <button
                            type="button"
                            onClick={() => openEditModal(notice)}
                            aria-label={`Edit ${notice.title}`}
                            title="Edit notice"
                            className="cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-accent-soft)] hover:text-[var(--hub-accent)] transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isAdminView && (
                          <button
                            type="button"
                            onClick={() => onTogglePinNotice(notice.id)}
                            aria-label={notice.pinned ? `Unpin ${notice.title}` : `Pin ${notice.title}`}
                            title={notice.pinned ? 'Unpin notice' : 'Pin notice to top'}
                            className={`cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center transition-colors ${
                              notice.pinned
                                ? 'bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]'
                                : 'text-[var(--hub-text-muted)] hover:bg-[var(--hub-hover-tint)] hover:text-[var(--hub-accent)]'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" fill={notice.pinned ? 'currentColor' : 'none'} />
                          </button>
                        )}
                        {isAdminView && onArchiveNotice && (
                          <button
                            type="button"
                            onClick={() => onArchiveNotice(notice.id)}
                            aria-label={`Send ${notice.title} to History`}
                            title="Not active now — Send to History"
                            className="cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-amber-soft)] hover:text-[var(--hub-amber)] transition-colors"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {allowDelete && (
                          <button
                            type="button"
                            onClick={() => onSoftDeleteNotice(notice.id)}
                            aria-label={`Move ${notice.title} to Trashbox`}
                            title={isAdminView ? 'Move to Trashbox' : 'Delete (Admin can restore from Trashbox)'}
                            className="cursor-pointer w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-red-soft)] hover:text-[var(--hub-red)] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    {notice.archived && isAdminView && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <RippleButton
                          aria-label={`Restore ${notice.title}`}
                          onClick={() => onRestoreNotice(notice.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-green-soft)] text-[var(--hub-green)] hover:brightness-95"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Restore</span>
                        </RippleButton>
                        <RippleButton
                          aria-label={`Move ${notice.title} to Trashbox`}
                          title="Move to Trashbox"
                          onClick={() => onSoftDeleteNotice(notice.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-red-soft)] text-[var(--hub-red)] hover:brightness-95"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Trashbox</span>
                        </RippleButton>
                      </div>
                    )}
                  </div>

                  {renderAttachments(noticeAttachments)}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Create / Edit Notice Modal */}
      <ModalSheet
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          resetForm();
        }}
        title={
          editingNotice
            ? editingNotice.deleted
              ? 'Modify & Post Trashed Notice'
              : 'Edit Notice'
            : 'Post New Notice'
        }
        subtitle={
          isAdminView
            ? 'Attach files directly to Google Drive, pin important notices, and optionally set a due date & time.'
            : 'Posts live immediately — no Admin approval required. You can edit or move your own notice to the Trashbox anytime.'
        }
        maxWidthClass="max-w-xl"
        footer={
          <div className="flex justify-end gap-2.5">
            <RippleButton
              onClick={() => {
                setModalOpen(false);
                resetForm();
              }}
              className="px-4 py-2 rounded-full text-[0.8438rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)]"
            >
              Cancel
            </RippleButton>
            <RippleButton
              disabled={uploading}
              onClick={handleSaveNotice}
              className="px-5 py-2 rounded-full text-[0.8438rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)] disabled:opacity-60"
            >
              {uploading
                ? `Uploading ${uploadPct}%...`
                : editingNotice
                  ? editingNotice.deleted
                    ? 'Restore & Publish'
                    : 'Save Changes'
                  : 'Publish Notice'}
            </RippleButton>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="block">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Details *</span>
              {authUser && (
                <button
                  type="button"
                  disabled={classifying || !body.trim()}
                  onClick={() => void handleSmartClassify()}
                  className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] hover:brightness-95 disabled:opacity-50"
                >
                  {classifying ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{classifying ? 'Classifying...' : 'Smart Classify'}</span>
                </button>
              )}
            </div>
            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={
                useFirstLineAsTitle
                  ? 'First line becomes the notice title automatically...\nWrite the rest of the announcement below.'
                  : 'Write the full announcement...'
              }
              className="mt-1.5 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--hub-accent)]/35"
            />
          </div>

          <div className="rounded-xl p-3 bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-2.5">
            <label className="cursor-pointer flex items-center justify-between gap-3">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">
                Use first line of details as notice title
              </span>
              <input
                type="checkbox"
                checked={useFirstLineAsTitle}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setUseFirstLineAsTitle(checked);
                  if (!checked && !title.trim() && body.trim()) {
                    setTitle(extractFirstLineTitle(body, 140));
                  }
                }}
                className="w-4 h-4 accent-[var(--hub-accent)] cursor-pointer"
              />
            </label>

            {useFirstLineAsTitle ? (
              <div className="text-[0.7813rem] text-[var(--hub-text-muted)]">
                <span className="font-semibold text-[var(--hub-text)]">Title preview: </span>
                <span>{extractFirstLineTitle(body, 140) || 'Start typing details above...'}</span>
              </div>
            ) : (
              <label className="block">
                <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Custom Notice Title *</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Soil Lab Moved to Room 112"
                  className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem] focus:outline-none focus:ring-2 focus:ring-[var(--hub-accent)]/35"
                />
              </label>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Scope</span>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as 'general' | 'course')}
                className="mt-1.5 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
              >
                <option value="general">General (All Courses)</option>
                <option value="course">Course Wise</option>
              </select>
            </label>

            {scope === 'course' && (
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Course *</span>
                <select
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
                >
                  <option value="">Select course...</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {scope === 'course' && (
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Track</span>
                <select
                  value={categoryTrack}
                  onChange={(e) => setCategoryTrack(e.target.value as 'general' | 'theories' | 'practical')}
                  className="mt-1.5 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
                >
                  <option value="practical">Practical</option>
                  <option value="theories">Theories</option>
                  <option value="general">General</option>
                </select>
              </label>
            )}

            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Category Tab</span>
              <select
                value={badgeCategory}
                onChange={(e) => setBadgeCategory(e.target.value)}
                className="mt-1.5 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
              >
                <option value="">Auto (from course/scope)</option>
                {(scope === 'course' && categoryTrack === 'theories'
                  ? theoriesCategoryTabs
                  : scope === 'course' && categoryTrack === 'practical'
                    ? practicalCategoryTabs
                    : categoryTabs
                ).map((ct) => (
                  <option key={ct.id} value={ct.label}>
                    {ct.label}
                  </option>
                ))}
                <option value="General">General</option>
              </select>
            </label>
          </div>

          <label className="cursor-pointer flex items-center justify-between gap-3 px-3.5 py-2 rounded-2xl bg-amber-50/75 dark:bg-amber-500/10 border border-amber-300/60 dark:border-amber-500/30">
            <span className="inline-flex items-center gap-2 text-[0.8125rem] font-semibold text-amber-800 dark:text-amber-300">
              <Pin className="w-3.5 h-3.5" />
              <span>Pin in upper General menu (stay featured at top)</span>
            </span>
            <input
              type="checkbox"
              checked={isUniversal}
              onChange={(e) => setIsUniversal(e.target.checked)}
              className="w-4 h-4 accent-amber-500 cursor-pointer"
            />
          </label>

          {!isAdminView && (
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">
                Student ID <span className="text-[var(--hub-text-muted)] font-normal">(optional)</span>
              </span>
              <input
                type="text"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="e.g., 241-55-001"
                className="mt-1.5 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
              />
            </label>
          )}

          {/* Pin Notice to Top Toggle (Admin only) */}
          {isAdminView && (
            <label className="cursor-pointer flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border-subtle)]">
              <span className="inline-flex items-center gap-2 text-[0.8438rem] font-semibold text-[var(--hub-text)]">
                <Pin className="w-4 h-4 text-[var(--hub-accent)]" fill={pinned ? 'currentColor' : 'none'} />
                <span>Pin this notice to the top</span>
              </span>
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="w-4 h-4 accent-[var(--hub-accent)] cursor-pointer"
              />
            </label>
          )}

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold text-[var(--hub-text)]">
                <CalendarClock className="w-3.5 h-3.5 text-[var(--hub-accent)]" />
                <span>
                  Due Date &amp; Time{' '}
                  <span className="text-[var(--hub-text-muted)] font-normal">
                    (optional · moves to History when passed)
                  </span>
                </span>
              </span>
              {duePreset !== 'none' && (
                <button
                  type="button"
                  onClick={() => {
                    setDuePreset('none');
                    setDueCustomDate('');
                  }}
                  className="cursor-pointer text-[0.7188rem] font-semibold text-[var(--hub-text-muted)] hover:text-[var(--hub-red)]"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'none', label: 'No Due' },
                  { id: '30m', label: '30m' },
                  { id: '1h', label: '1h' },
                  { id: '6h', label: '6h' },
                  { id: '24h', label: '24h' },
                  { id: '3d', label: '3d' },
                  { id: '7d', label: '7d' },
                  { id: 'custom', label: 'Pick Date' },
                ] as Array<{ id: DuePreset; label: string }>
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setDuePreset(preset.id)}
                  className={`cursor-pointer px-3 py-1.5 rounded-full text-[0.7813rem] font-semibold transition-colors ${
                    duePreset === preset.id
                      ? 'bg-[var(--hub-accent)] text-white'
                      : 'bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] border border-[var(--hub-border)]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            {duePreset === 'custom' && (
              <input
                type="datetime-local"
                value={dueCustomDate}
                onChange={(e) => setDueCustomDate(e.target.value)}
                className="mt-2.5 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
              />
            )}
            <p className="mt-1.5 text-[0.7188rem] text-[var(--hub-text-muted)]">
              Notices with a Due time show a live countdown in <strong>Deadlines</strong> and <strong>Timeline</strong>, then automatically move to <strong>History</strong> once due passes.
            </p>
          </div>

          {/* Details textarea moved above for first-line auto-title */}

          {/* File & Link Attachments */}
          <div className="rounded-2xl p-3.5 bg-[var(--hub-surface-soft)] border border-[var(--hub-border-subtle)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold text-[var(--hub-text)]">
                <Paperclip className="w-3.5 h-3.5 text-[var(--hub-accent)]" />
                <span>Attachments (PDF, DOCX, PPTX or Links)</span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {authUser && !driveConnected && onConnectDrive && (
                  <RippleButton
                    onClick={() => void onConnectDrive()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-amber-soft)] text-[var(--hub-amber)]"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>Reconnect Drive</span>
                  </RippleButton>
                )}
                <RippleButton
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] hover:brightness-95 disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {uploading
                      ? `Uploading ${uploadPct}%...`
                      : authUser && driveConnected
                        ? `Upload to My Drive (up to ${maxDriveFileMb} MB)`
                        : authUser && hasBridge
                          ? `Upload via Bridge (up to ${maxDriveFileMb} MB)`
                          : 'Attach File (<= 450 KB)'}
                  </span>
                </RippleButton>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                onChange={handleFileAttach}
                className="hidden"
              />
            </div>

            {!authUser && onSignIn && (
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--hub-accent-soft)]/60 border border-[var(--hub-accent)]/25">
                <span className="text-[0.75rem] text-[var(--hub-text)]">
                  Sign in with Google for direct large file uploads to Drive.
                </span>
                <GoogleSignInButton
                  onClick={() => void onSignIn()}
                  label="Sign in"
                  className="!h-8 !px-3 !text-[0.75rem]"
                />
              </div>
            )}

            {uploading && (
              <div className="w-full h-2 rounded-full bg-white/40 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[var(--hub-accent)] transition-all duration-200"
                  style={{ width: `${uploadPct}%` }}
                />
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
                placeholder="Link label (optional)"
                aria-label="Attachment link label"
                className="glass-input sm:flex-[0.9] min-w-0 px-3 py-2 rounded-xl text-[0.8125rem]"
              />
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                aria-label="Attachment link URL"
                className="glass-input sm:flex-[1.2] min-w-0 px-3 py-2 rounded-xl text-[0.8125rem]"
              />
              <RippleButton
                onClick={handleAddLinkAttachment}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/75 dark:bg-white/10 border border-[var(--hub-border)] text-[0.7813rem] font-semibold text-[var(--hub-text)] hover:text-[var(--hub-accent)] shrink-0 whitespace-nowrap"
              >
                <Link2 className="w-3.5 h-3.5 shrink-0" />
                <span>Add Link</span>
              </RippleButton>
            </div>

            {attachments.length > 0 && (
              <ul className="space-y-1.5">
                {attachments.map((att) => (
                  <li
                    key={att.id}
                    className="flex items-center gap-2.5 p-2 rounded-xl bg-white/70 dark:bg-white/6 border border-[var(--hub-border-subtle)]"
                  >
                    <ResourceTypeBadge type={att.fileType} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[0.8125rem] font-semibold text-[var(--hub-text)] truncate">
                        {att.title}
                      </div>
                      <div className="text-[0.6875rem] text-[var(--hub-text-muted)] tabular-nums">
                        {att.fileType} • {att.sizeLabel}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${att.title}`}
                      onClick={() => setAttachments((prev) => prev.filter((item) => item.id !== att.id))}
                      className="cursor-pointer p-1.5 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-red-soft)] hover:text-[var(--hub-red)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <UploadErrorAlert
            message={formError}
            showSignIn={!authUser && /log in|sign in|450 KB|Drive/i.test(formError)}
            onSignIn={onSignIn}
          />
        </div>
      </ModalSheet>
    </div>
  );
}

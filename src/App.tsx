import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  BookOpen,
  BookOpenCheck,
  BookmarkCheck,
  Calendar,
  Camera,
  CloudUpload,
  ExternalLink,
  GraduationCap,
  HardDrive,
  Home,
  Info,
  Lightbulb,
  Link2,
  LogIn,
  LogOut,
  MessageCircle,
  Moon,
  NotebookPen,
  PlusCircle,
  Presentation,
  RotateCcw,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Sun,
  Trash2,
  UserCheck,
  Video,
  Wrench,
  X,
} from 'lucide-react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import type {
  ActivityLog,
  ChatMessage,
  ChatTyping,
  Course,
  CustomPage,
  CustomTabDef,
  FontSizePresetId,
  HubItem,
  HubState,
  NavTab,
  Notice,
  NoticeAttachment,
  OnlinePresence,
  PastelTone,
  PushNotification,
  RecentlyViewedItem,
  ResourceItem,
  Semester,
  SiteSettings,
  StorageAccount,
  StorageCategoryKey,
  TipGuide,
  UsefulLink,
} from './types';
import { createSeedState } from './data/seedData';
import {
  ACCENT_SWATCHES,
  FONT_SIZE_PRESETS,
  FONT_STACKS,
  UI_STYLE_OPTIONS,
  applyApprovedReview,
  canEditNotice,
  canSoftDeleteNotice,
  computeGlassCssVars,
  declineReview,
  expireDueNotices,
  generateId,
  getEffectiveThemeMode,
  inferFileType,
  isItemExpired,
  normalizeUrl,
  parseBatchCourses,
  resolveFontSizePreset,
  resolveThemeMode,
  resolveUiScale,
  resolveUiStyle,
  searchHub,
  sortNoticesPinnedFirst,
} from './utils/hubLogic';
import {
  DEFAULT_MAX_DRIVE_FILE_MB,
  auth,
  clearAccountDriveToken,
  clearDriveAccessToken,
  connectDriveAccountPopup,
  getAccountDriveToken,
  getDriveAccessToken,
  setAccountDriveToken,
  signInWithGoogleAndDrive,
} from './firebase';
import {
  deleteFileFromDrive,
  deleteFileViaBridge,
  fetchDriveStorageQuota,
  uploadFileToDrive,
  type DriveUploadResult,
} from './utils/googleDrive';
import {
  computeFileSha256,
  countActiveDriveReferences,
  findDuplicateFileByHash,
} from './utils/fileHash';
import {
  clearRecentlyViewedStorage,
  loadRecentlyViewed,
  pushRecentlyViewed,
  saveRecentlyViewed,
} from './utils/recentlyViewed';
import {
  checkIsUserAdmin,
  clearChatTypingDoc,
  createActivityLogDoc,
  createChatMessageDoc,
  createCommentDoc,
  createPushNotificationDoc,
  createReviewDoc,
  deleteAllChatMessagesDocs,
  deleteChatMessageDoc,
  deleteCommentDoc,
  deleteCourseDoc,
  deleteHubItemDoc,
  deleteLinkDoc,
  deleteNoticeDoc,
  deleteOnlinePresenceDoc,
  deletePageDoc,
  deletePushNotificationDoc,
  deleteResourceDoc,
  deleteReviewDoc,
  deleteSemesterDoc,
  deleteStorageAccountDoc,
  deleteTipDoc,
  incrementHubItemDownloadCount,
  incrementResourceDownloadCount,
  loadUserRecentlyViewed,
  saveHubMeta,
  saveUserRecentlyViewed,
  seedCloudFromState,
  setChatTypingDoc,
  subscribeActivityLogs,
  subscribeChatMessages,
  subscribeChatTyping,
  subscribeHubItems,
  subscribeOnlinePresence,
  subscribePages,
  subscribePublicHub,
  subscribePushDevices,
  subscribePushNotifications,
  subscribeReviews,
  subscribeStorageAccounts,
  updateChatPinDoc,
  updateChatReactionsDoc,
  updateReviewStatusDoc,
  upsertCourseDoc,
  upsertHubItemDoc,
  upsertLinkDoc,
  upsertNoticeDoc,
  upsertOnlinePresenceDoc,
  upsertPageDoc,
  upsertPushDeviceDoc,
  upsertResourceDoc,
  upsertSemesterDoc,
  upsertStorageAccountDoc,
  upsertTipDoc,
} from './utils/firestoreRepo';
import { buildRouteHash, parseRouteHash } from './utils/hubRouting';
import {
  clearVisitorPreferences,
  loadPinnedHomeFeatures,
  loadVisitorPreferences,
  savePinnedHomeFeatures,
  saveVisitorPreferences,
  splitCosmeticPatch,
} from './utils/preferencesStorage';
import { ConfirmDialog, type ConfirmDialogState } from './components/ConfirmDialog';
import { ContributeModal, type ContributionEntityType } from './components/ContributeModal';
import { DetailModal, type DetailTarget } from './components/DetailModal';
import { BrandLockup } from './components/DiuCrest';
import { FilePreviewModal, type FilePreviewTarget } from './components/FilePreviewModal';
import { HomeView } from './components/HomeView';
import { PageNavIcon } from './components/Icons';
import { ReviewQueueModal } from './components/ReviewQueueModal';
import { RippleButton, triggerRipple } from './components/Ripple';

const AboutView = lazy(() => import('./components/AboutView').then((m) => ({ default: m.AboutView })));
const CoursesView = lazy(() => import('./components/CoursesView').then((m) => ({ default: m.CoursesView })));
const CustomPageView = lazy(() => import('./components/CustomPageView').then((m) => ({ default: m.CustomPageView })));
const FrequentFilesView = lazy(() => import('./components/FrequentFilesView').then((m) => ({ default: m.FrequentFilesView })));
const LinksView = lazy(() => import('./components/LinksView').then((m) => ({ default: m.LinksView })));
const NoticePageView = lazy(() => import('./components/NoticePageView').then((m) => ({ default: m.NoticePageView })));
const NoticesView = lazy(() => import('./components/NoticesView').then((m) => ({ default: m.NoticesView })));
const QuickShareView = lazy(() => import('./components/QuickShareView').then((m) => ({ default: m.QuickShareView })));
const SettingsView = lazy(() => import('./components/SettingsView').then((m) => ({ default: m.SettingsView })));
const TipsView = lazy(() => import('./components/TipsView').then((m) => ({ default: m.TipsView })));
const CourseNotesView = lazy(() => import('./components/CourseNotesView').then((m) => ({ default: m.CourseNotesView })));
const QuestionBankView = lazy(() => import('./components/QuestionBankView').then((m) => ({ default: m.QuestionBankView })));
const RecordingsView = lazy(() => import('./components/RecordingsView').then((m) => ({ default: m.RecordingsView })));
const DocBoxView = lazy(() => import('./components/DocBoxView').then((m) => ({ default: m.DocBoxView })));
const EventPhotosView = lazy(() => import('./components/EventPhotosView').then((m) => ({ default: m.EventPhotosView })));
const TeachersView = lazy(() => import('./components/TeachersView').then((m) => ({ default: m.TeachersView })));
const ToolsView = lazy(() => import('./components/ToolsView').then((m) => ({ default: m.ToolsView })));
const GroupChatView = lazy(() => import('./components/GroupChatView').then((m) => ({ default: m.GroupChatView })));
const StorageDashboardView = lazy(() => import('./components/StorageDashboardView').then((m) => ({ default: m.StorageDashboardView })));
const ActivityLogView = lazy(() => import('./components/ActivityLogView').then((m) => ({ default: m.ActivityLogView })));
const NotificationsView = lazy(() => import('./components/NotificationsView').then((m) => ({ default: m.NotificationsView })));
const TrashView = lazy(() => import('./components/TrashView').then((m) => ({ default: m.TrashView })));

type NavItemDef = {
  id: NavTab;
  label: string;
  mobileLabel: string;
  icon: typeof Home;
  group: 'core' | 'academic' | 'share';
  showOnMobile?: boolean;
};

const PRIMARY_NAV: NavItemDef[] = [
  { id: 'home', label: 'Home', mobileLabel: 'Home', icon: Home, group: 'core', showOnMobile: true },
  { id: 'courses', label: 'Courses', mobileLabel: 'Courses', icon: BookOpen, group: 'core', showOnMobile: true },
  { id: 'notices', label: 'Notices', mobileLabel: 'Notices', icon: Bell, group: 'core', showOnMobile: true },
  { id: 'chat', label: 'Group Chat', mobileLabel: 'Chat', icon: MessageCircle, group: 'core' },

  { id: 'notes', label: 'Notes & Suggestions', mobileLabel: 'Notes', icon: NotebookPen, group: 'academic' },
  { id: 'questions', label: 'Question Bank', mobileLabel: 'Questions', icon: BookOpenCheck, group: 'academic' },
  { id: 'recordings', label: 'Class Recordings', mobileLabel: 'Recordings', icon: Video, group: 'academic' },
  { id: 'teachers', label: 'Teachers', mobileLabel: 'Teachers', icon: GraduationCap, group: 'academic' },
  { id: 'tips', label: 'Tips & Guides', mobileLabel: 'Tips', icon: Lightbulb, group: 'academic' },

  { id: 'tools', label: 'Useful Tools', mobileLabel: 'Tools', icon: Wrench, group: 'share' },
  { id: 'files', label: 'Frequent Files', mobileLabel: 'Files', icon: BookmarkCheck, group: 'share' },
  { id: 'photos', label: 'Event Photos', mobileLabel: 'Photos', icon: Camera, group: 'share' },
  { id: 'docbox', label: 'Document Box', mobileLabel: 'Doc Box', icon: Presentation, group: 'share', showOnMobile: true },
  { id: 'share', label: 'Quick Share', mobileLabel: 'Share', icon: Share2, group: 'share' },
  { id: 'links', label: 'Useful Links', mobileLabel: 'Links', icon: Link2, group: 'share', showOnMobile: true },
];

const NAV_GROUPS: Array<{ id: NavItemDef['group']; label: string }> = [
  { id: 'core', label: '' },
  { id: 'academic', label: 'Academic' },
  { id: 'share', label: 'Share & Tools' },
];

const SECONDARY_NAV: Array<{ id: NavTab; label: string; icon: typeof Info }> = [
  { id: 'about', label: 'About', icon: Info },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [state, setState] = useState<HubState>(() => {
    const seed = createSeedState();
    const localPrefs = loadVisitorPreferences();
    return {
      ...seed,
      role: 'student',
      reviews: [],
      unreadNotificationIds: [],
      settings: { ...seed.settings, ...localPrefs },
    };
  });

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isRealAdmin, setIsRealAdmin] = useState(false);
  const [previewAsStudent, setPreviewAsStudent] = useState(false);
  const [driveConnected, setDriveConnected] = useState(false);
  const [hasLocalPrefOverrides, setHasLocalPrefOverrides] = useState<boolean>(
    () => Object.keys(loadVisitorPreferences()).length > 0
  );
  const [pinnedFeatureIds, setPinnedFeatureIds] = useState<string[]>(() => loadPinnedHomeFeatures());
  const [cloudSeeded, setCloudSeeded] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(true);
  const [initializingCloud, setInitializingCloud] = useState(false);
  const isRealAdminRef = useRef(false);
  const cloudSeededRef = useRef(false);
  const metaLoadedRef = useRef(false);
  const cloudDefaultsRef = useRef<SiteSettings | null>(null);
  const latestSettingsRef = useRef<SiteSettings>(state.settings);
  const latestSemesterIdRef = useRef<string>(state.currentSemesterId);
  const latestVersionRef = useRef<number>(state.version);
  const pendingSettingsPatchRef = useRef<Partial<SiteSettings> | null>(null);
  const settingsSaveTimerRef = useRef<number | null>(null);
  const settingsSavingCountRef = useRef<number>(0);
  const settingsWriteResolversRef = useRef<Array<(ok: boolean) => void>>([]);
  const lastSavedMetaKeyRef = useRef<string>('');

  const initialRoute = useMemo(() => parseRouteHash(typeof window !== 'undefined' ? window.location.hash : ''), []);
  const [activeTab, setActiveTab] = useState<NavTab>(initialRoute.tab);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(initialRoute.courseId);
  const [selectedPageSlug, setSelectedPageSlug] = useState<string | null>(initialRoute.pageSlug);
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(initialRoute.noticeId);
  const [noticesInitialTab, setNoticesInitialTab] = useState<'deadlines' | 'all' | 'trash'>('deadlines');
  const [hubItems, setHubItems] = useState<HubItem[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatTyping, setChatTyping] = useState<ChatTyping[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<OnlinePresence[]>([]);
  const [storageAccounts, setStorageAccounts] = useState<StorageAccount[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [pushNotifications, setPushNotifications] = useState<PushNotification[]>([]);
  const [pushDeviceCount, setPushDeviceCount] = useState(0);
  const [recentlyViewed, setRecentlyViewed] = useState<RecentlyViewedItem[]>(() => loadRecentlyViewed(null));
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );
  const [pushEnabled, setPushEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ag251_push_enabled') === '1';
    } catch {
      return false;
    }
  });
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const lastTypingPingRef = useRef(0);
  const notifHydratedRef = useRef(false);
  const autoPurgedRef = useRef(false);
  const cleanedExpiredPhotoIdsRef = useRef<Set<string>>(new Set());
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [textSizeMenuOpen, setTextSizeMenuOpen] = useState(false);
  const [fontSizePreset, setFontSizePreset] = useState<FontSizePresetId>('default');
  const [textScale, setTextScale] = useState<number>(() => {
    const localPrefs = loadVisitorPreferences();
    if (typeof localPrefs.textScale === 'number' && Number.isFinite(localPrefs.textScale)) {
      return Math.max(80, Math.min(140, Math.round(localPrefs.textScale)));
    }
    return 100;
  });
  const cleanedExpiredQuickShareIdsRef = useRef<Set<string>>(new Set());
  const [reviewOpen, setReviewOpen] = useState(false);
  const [contributeOpen, setContributeOpen] = useState(false);
  const [contributeDefaultType, setContributeDefaultType] = useState<ContributionEntityType>('resource');
  const [contributeCourseId, setContributeCourseId] = useState<string>('');
  const [detailTarget, setDetailTarget] = useState<DetailTarget | null>(null);
  const [previewFile, setPreviewFile] = useState<FilePreviewTarget | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const dupResolveRef = useRef<((reuse: boolean) => void) | null>(null);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const avatarWrapRef = useRef<HTMLDivElement>(null);
  const textSizeWrapRef = useRef<HTMLDivElement>(null);

  // Desktop gliding left-edge active indicator refs
  const sideNavRef = useRef<HTMLElement>(null);
  const sideBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [sideBar, setSideBar] = useState({ top: 0, height: 34, visible: false });

  // Mobile gliding bottom active indicator refs
  const mobNavRef = useRef<HTMLElement>(null);
  const mobBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [mobBar, setMobBar] = useState({ left: 0, width: 32, visible: false });

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2800);
  };

  const effectiveRole: 'admin' | 'student' = isRealAdmin && !previewAsStudent ? 'admin' : 'student';

  // Keep state.role aligned with real verified admin status
  useEffect(() => {
    setState((prev) => (prev.role === effectiveRole ? prev : { ...prev, role: effectiveRole }));
  }, [effectiveRole]);

  useEffect(() => {
    latestSemesterIdRef.current = state.currentSemesterId;
  }, [state.currentSemesterId]);

  useEffect(() => {
    latestVersionRef.current = state.version;
  }, [state.version]);

  useEffect(() => {
    isRealAdminRef.current = isRealAdmin;
    if (isRealAdmin && cloudDefaultsRef.current) {
      // Admin sees exact global cloud defaults when signed in
      const globalSettings = cloudDefaultsRef.current;
      latestSettingsRef.current = globalSettings;
      setState((prev) => ({
        ...prev,
        settings: globalSettings,
      }));
      if (typeof globalSettings.textScale === 'number' && Number.isFinite(globalSettings.textScale)) {
        setTextScale(Math.max(80, Math.min(140, Math.round(globalSettings.textScale))));
      }
    }
  }, [isRealAdmin]);

  // Real Firebase Auth listener (clears in-memory Drive token on sign-out)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        clearDriveAccessToken();
        setDriveConnected(false);
        setIsRealAdmin(false);
        isRealAdminRef.current = false;
        setPreviewAsStudent(false);
        return;
      }
      setDriveConnected(Boolean(getDriveAccessToken()));
      void checkIsUserAdmin(user).then((adminOk) => {
        isRealAdminRef.current = adminOk;
        setIsRealAdmin(adminOk);
        if (!adminOk) setPreviewAsStudent(false);
      });
    });
    return unsub;
  }, []);

  // Subscribe to public cloud data once booted
  useEffect(() => {
    const unsub = subscribePublicHub({
      onMeta: (meta) => {
        metaLoadedRef.current = true;
        setCloudLoading(false);
        const seeded = Boolean(meta?.seeded);
        cloudSeededRef.current = seeded;
        setCloudSeeded(seeded);
        if (meta?.currentSemesterId) {
          latestSemesterIdRef.current = meta.currentSemesterId;
        }
        const pendingPatch = pendingSettingsPatchRef.current;
        const hasInFlightOrQueuedSave =
          settingsSavingCountRef.current > 0 || settingsSaveTimerRef.current !== null;

        const localOverlay = isRealAdminRef.current ? {} : loadVisitorPreferences();

        if (pendingPatch) {
          pendingSettingsPatchRef.current = null;
          const globalMerged: SiteSettings = {
            ...(cloudDefaultsRef.current || latestSettingsRef.current),
            ...(meta?.settings || {}),
            ...pendingPatch,
          };
          const viewMerged: SiteSettings = isRealAdminRef.current
            ? globalMerged
            : { ...globalMerged, ...localOverlay };
          cloudDefaultsRef.current = globalMerged;
          latestSettingsRef.current = viewMerged;
          setState((prev) => ({
            ...prev,
            currentSemesterId: meta?.currentSemesterId || prev.currentSemesterId,
            settings: viewMerged,
          }));
          if (typeof viewMerged.textScale === 'number' && Number.isFinite(viewMerged.textScale)) {
            setTextScale(Math.max(80, Math.min(140, Math.round(viewMerged.textScale))));
          }
          void flushSettingsSave();
          return;
        }

        if (meta?.settings && !hasInFlightOrQueuedSave) {
          cloudDefaultsRef.current = meta.settings;
          const viewMerged: SiteSettings = isRealAdminRef.current
            ? { ...latestSettingsRef.current, ...meta.settings }
            : { ...latestSettingsRef.current, ...meta.settings, ...localOverlay };
          latestSettingsRef.current = viewMerged;
          setState((prev) => ({
            ...prev,
            currentSemesterId: meta.currentSemesterId || prev.currentSemesterId,
            settings: viewMerged,
          }));
          if (typeof viewMerged.textScale === 'number' && Number.isFinite(viewMerged.textScale)) {
            setTextScale(Math.max(80, Math.min(140, Math.round(viewMerged.textScale))));
          }
        }
      },
      onSemesters: (items) => {
        if (cloudSeededRef.current || items.length > 0) {
          setState((prev) => ({ ...prev, semesters: items }));
        }
      },
      onCourses: (items) => {
        if (cloudSeededRef.current || items.length > 0) {
          setState((prev) => ({ ...prev, courses: items }));
        }
      },
      onNotices: (items) => {
        if (cloudSeededRef.current || items.length > 0) {
          const checked = expireDueNotices(items, Date.now());
          setState((prev) => ({ ...prev, notices: checked.notices }));
        }
      },
      onResources: (items) => {
        if (cloudSeededRef.current || items.length > 0) {
          setState((prev) => ({ ...prev, resources: items }));
        }
      },
      onTips: (items) => {
        if (cloudSeededRef.current || items.length > 0) {
          setState((prev) => ({ ...prev, tips: items }));
        }
      },
      onLinks: (items) => {
        if (cloudSeededRef.current || items.length > 0) {
          setState((prev) => ({ ...prev, links: items }));
        }
      },
      onComments: (items) => {
        if (cloudSeededRef.current || items.length > 0) {
          setState((prev) => ({ ...prev, comments: items }));
        }
      },
    });
    return unsub;
  }, []);

  // Subscribe to custom pages (published-only for visitors, all including drafts for Admin)
  useEffect(() => {
    const unsub = subscribePages(isRealAdmin, (items) => {
      if (cloudSeededRef.current || items.length > 0) {
        setState((prev) => ({ ...prev, pages: items }));
      }
    });
    return unsub;
  }, [isRealAdmin]);

  // Subscribe to moderation reviews strictly gated on auth readiness and user role
  useEffect(() => {
    if (!authReady || !authUser?.uid || !authUser.emailVerified) {
      setState((prev) => (prev.reviews.length === 0 ? prev : { ...prev, reviews: [] }));
      return;
    }
    const unsub = subscribeReviews(authUser.uid, isRealAdmin, (items) => {
      const sorted = [...items].sort(
        (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
      );
      setState((prev) => ({
        ...prev,
        reviews: sorted,
        unreadNotificationIds: sorted.filter((r) => r.status === 'pending').map((r) => r.id),
      }));
    });
    return unsub;
  }, [authReady, authUser?.uid, authUser?.emailVerified, isRealAdmin]);

  // Single unified Firestore listener for Notes, Suggestions, Question Bank, Recordings, Doc Box & Event Photos
  useEffect(() => {
    const unsub = subscribeHubItems((items) => {
      setHubItems(items);
    });
    return unsub;
  }, []);

  // Track OS color scheme for 'system' ThemeMode
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(mq.matches);
    const handler = (ev: MediaQueryListEvent) => setSystemPrefersDark(ev.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  // Live Group Chat & Typing listeners (verified signed-in users only)
  useEffect(() => {
    if (!authReady || !authUser?.emailVerified) {
      setChatMessages([]);
      setChatTyping([]);
      return;
    }
    const unsubMsgs = subscribeChatMessages(setChatMessages);
    const unsubTyping = subscribeChatTyping(setChatTyping);
    return () => {
      unsubMsgs();
      unsubTyping();
    };
  }, [authReady, authUser?.uid, authUser?.emailVerified]);

  // Lightweight online presence heartbeat (visible tabs only, every 60s)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let sessionId = '';
    try {
      sessionId = sessionStorage.getItem('ag251_presence_id') || '';
      if (!sessionId) {
        sessionId = generateId('prs');
        sessionStorage.setItem('ag251_presence_id', sessionId);
      }
    } catch {
      sessionId = generateId('prs');
    }

    const pushPresence = () => {
      if (document.visibilityState === 'hidden') return;
      void upsertOnlinePresenceDoc({
        id: sessionId,
        displayName: isRealAdmin
          ? 'Admin'
          : authUser?.displayName || authUser?.email?.split('@')[0] || 'Guest visitor',
        email: authUser?.email || undefined,
        role: isRealAdmin ? 'admin' : authUser ? 'student' : 'guest',
        activeTab,
        lastSeenMs: Date.now(),
      }).catch(() => {});
    };

    pushPresence();
    const interval = window.setInterval(pushPresence, 60_000);
    const onUnload = () => {
      void deleteOnlinePresenceDoc(sessionId).catch(() => {});
    };
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [authUser?.uid, authUser?.displayName, authUser?.email, isRealAdmin, activeTab]);

  // Live Push Broadcast listener (+ browser Notification firing on unseen broadcasts)
  useEffect(() => {
    return subscribePushNotifications((items) => {
      setPushNotifications(items);
      if (!notifHydratedRef.current) {
        notifHydratedRef.current = true;
        try {
          localStorage.setItem('ag251_seen_notifs', JSON.stringify(items.map((x) => x.id).slice(0, 50)));
        } catch {
          // ignore
        }
        return;
      }
      if (!pushEnabled || typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
        return;
      }
      try {
        const seenRaw = localStorage.getItem('ag251_seen_notifs');
        const seen = new Set<string>(seenRaw ? JSON.parse(seenRaw) : []);
        const fresh = items.filter((n) => !seen.has(n.id));
        if (fresh.length > 0) {
          fresh.slice(0, 2).forEach((n) => {
            try {
              const notif = new Notification(n.title, { body: n.message });
              if (n.linkHash) {
                notif.onclick = () => {
                  window.location.hash = n.linkHash!;
                  notif.close();
                };
              }
            } catch {
              // ignore browser restrictions
            }
          });
          localStorage.setItem('ag251_seen_notifs', JSON.stringify(items.map((x) => x.id).slice(0, 50)));
        }
      } catch {
        // ignore
      }
    });
  }, [pushEnabled]);

  // Admin-only listeners: Storage Accounts, Activity Logs, Online Presence, Push Devices
  useEffect(() => {
    if (!authReady || !isRealAdmin) {
      setStorageAccounts([]);
      setActivityLogs([]);
      setOnlineUsers([]);
      setPushDeviceCount(0);
      return;
    }
    const unsubAccts = subscribeStorageAccounts(isRealAdmin, setStorageAccounts);
    const unsubLogs = subscribeActivityLogs(isRealAdmin, setActivityLogs);
    const unsubOnline = subscribeOnlinePresence(isRealAdmin, setOnlineUsers);
    const unsubDevices = subscribePushDevices(isRealAdmin, (devices) => {
      setPushDeviceCount(devices.filter((d) => d.enabled).length);
    });
    return () => {
      unsubAccts();
      unsubLogs();
      unsubOnline();
      unsubDevices();
    };
  }, [authReady, isRealAdmin]);

  // Sync per-user Recently Viewed history (localStorage + Firestore userPrefs for signed-in users; sessionStorage for guests)
  useEffect(() => {
    const uid = authUser?.uid || null;
    const local = loadRecentlyViewed(uid);
    setRecentlyViewed(local);
    if (uid && authUser?.emailVerified) {
      void loadUserRecentlyViewed(uid).then((remote) => {
        if (remote && remote.length > 0) {
          setRecentlyViewed(remote);
          saveRecentlyViewed(remote, uid);
        }
      });
    }
  }, [authUser?.uid, authUser?.emailVerified]);

  // Sync browser hash URL changes (Back / Forward / Direct Links)
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseRouteHash(window.location.hash);
      setActiveTab(parsed.tab);
      setSelectedCourseId(parsed.courseId);
      setSelectedPageSlug(parsed.pageSlug);
      setSelectedNoticeId(parsed.noticeId);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const rawThemeMode = resolveThemeMode(state.settings.themeMode);
  const themeMode = getEffectiveThemeMode(rawThemeMode, systemPrefersDark);
  const uiStyle = resolveUiStyle(state.settings.uiStyle);
  const uiScale = resolveUiScale(state.settings.uiScale);

  // Apply live customizer settings, UI style, UI scale, and Light/Dark mode to CSS variables
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', themeMode === 'dark');
    root.setAttribute('data-ui-style', uiStyle);
    root.style.setProperty('--hub-ui-scale', String(uiScale / 100));
    const font = FONT_STACKS[state.settings.fontFamily] || FONT_STACKS.system;
    const accent = ACCENT_SWATCHES[state.settings.accentColor] || ACCENT_SWATCHES.blue;
    root.style.setProperty('--hub-font', font.stack);
    root.style.setProperty('--hub-accent', themeMode === 'dark' ? accent.mainDark : accent.main);
    root.style.setProperty(
      '--hub-accent-hover',
      themeMode === 'dark' ? accent.hoverDark : accent.hover
    );
    root.style.setProperty('--hub-accent-soft', themeMode === 'dark' ? accent.softDark : accent.soft);
    root.setAttribute('data-density', state.settings.density);
    [
      '--hub-surface',
      '--hub-surface-strong',
      '--hub-surface-soft',
      '--hub-popover-bg',
      '--hub-border',
      '--hub-border-subtle',
    ].forEach((prop) => root.style.removeProperty(prop));
    const glassVars = computeGlassCssVars(state.settings, themeMode, uiStyle);
    Object.entries(glassVars).forEach(([k, v]) => root.style.setProperty(k, v));
  }, [state.settings, themeMode, uiStyle, uiScale]);

  // Apply root font scale variable from slider (defaults to 100%)
  const activeFontPreset = resolveFontSizePreset(fontSizePreset);
  useEffect(() => {
    document.documentElement.style.setProperty('--hub-font-scale', String(textScale / 100));
  }, [textScale]);

  // Lightweight 30-second expiry sweep for timed notices & 24h Quick Share auto-delete
  useEffect(() => {
    const runSweep = () => {
      const now = Date.now();
      setNowMs(now);
      setState((prev) => {
        const { notices, newlyExpired } = expireDueNotices(prev.notices, now);
        const expiredQuickShares = prev.resources.filter(
          (r) =>
            r.quickShare &&
            !r.deleted &&
            r.expiresAt &&
            isItemExpired(r.expiresAt, now) &&
            !cleanedExpiredQuickShareIdsRef.current.has(r.id)
        );
        if (expiredQuickShares.length > 0 && cloudSeededRef.current) {
          const bridgeUrl = prev.settings.studentUploadEndpoint?.trim() || '';
          expiredQuickShares.forEach((r) => {
            cleanedExpiredQuickShareIdsRef.current.add(r.id);
            void (async () => {
              try {
                const softDeleted: ResourceItem = {
                  ...r,
                  deleted: true,
                  deletedAt: new Date(now).toISOString(),
                  deletedByName: 'Auto-expire (24h)',
                };
                await upsertResourceDoc(softDeleted);
                if (r.driveFileId && bridgeUrl.startsWith('https://')) {
                  await deleteFileViaBridge(bridgeUrl, r.driveFileId).catch(() => {});
                }
              } catch {
                // retry next sweep
              }
            })();
          });
        }
        const nextResources =
          expiredQuickShares.length > 0
            ? prev.resources.map((r) =>
                expiredQuickShares.some((e) => e.id === r.id)
                  ? { ...r, deleted: true, deletedAt: new Date(now).toISOString() }
                  : r
              )
            : prev.resources;

        if (newlyExpired.length === 0 && expiredQuickShares.length === 0) return prev;
        if (cloudSeededRef.current && newlyExpired.length > 0) {
          newlyExpired.forEach((n) => {
            void upsertNoticeDoc(n).catch(() => {});
          });
        }
        if (newlyExpired.length > 0) {
          window.setTimeout(() => {
            showToast(
              newlyExpired.length === 1
                ? `Notice expired and moved to History: "${newlyExpired[0].title}"`
                : `${newlyExpired.length} expired notices moved to History.`
            );
          }, 0);
        }
        return { ...prev, notices, resources: nextResources };
      });
    };

    const interval = window.setInterval(runSweep, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  // Auto-clean expired Event Photos from the uploader's own Google Drive & Firestore when they visit signed in
  useEffect(() => {
    if (!driveConnected || !authUser?.uid || !cloudSeededRef.current) return;
    const token = getDriveAccessToken();
    if (!token) return;
    const now = Date.now();
    const expiredMine = hubItems.filter(
      (it) =>
        it.kind === 'photo' &&
        !it.deleted &&
        isItemExpired(it.expiresAt, now) &&
        it.uploaderUid === authUser.uid &&
        !cleanedExpiredPhotoIdsRef.current.has(it.id)
    );
    if (expiredMine.length === 0) return;

    expiredMine.forEach((it) => {
      cleanedExpiredPhotoIdsRef.current.add(it.id);
      void (async () => {
        try {
          if (it.driveFileId) {
            await deleteFileFromDrive(token, it.driveFileId);
          }
          await deleteHubItemDoc(it.id);
          setHubItems((prev) => prev.filter((x) => x.id !== it.id));
        } catch (err) {
          console.warn('Auto-cleanup for expired photo failed:', it.id, err);
        }
      })();
    });
  }, [driveConnected, authUser?.uid, hubItems]);

  // Keep detail modal target fresh if state updates (e.g., archive/restore)
  useEffect(() => {
    if (!detailTarget) return;
    if (detailTarget.type === 'notice') {
      const fresh = state.notices.find((n) => n.id === detailTarget.item.id);
      if (!fresh || (fresh.deleted && !isRealAdmin)) {
        setDetailTarget(null);
      } else if (fresh !== detailTarget.item) {
        setDetailTarget({ type: 'notice', item: fresh });
      }
    } else if (detailTarget.type === 'resource') {
      const fresh = state.resources.find((r) => r.id === detailTarget.item.id);
      if (!fresh || (fresh.deleted && !isRealAdmin)) {
        setDetailTarget(null);
      } else if (fresh !== detailTarget.item) {
        setDetailTarget({ type: 'resource', item: fresh });
      }
    } else if (detailTarget.type === 'tip') {
      const fresh = state.tips.find((t) => t.id === detailTarget.item.id);
      if (fresh && fresh !== detailTarget.item) setDetailTarget({ type: 'tip', item: fresh });
    }
  }, [state.notices, state.resources, state.tips, detailTarget, isRealAdmin]);

  // Close popovers on outside click or Escape
  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
      if (avatarWrapRef.current && !avatarWrapRef.current.contains(e.target as Node)) {
        setAvatarMenuOpen(false);
      }
      if (textSizeWrapRef.current && !textSizeWrapRef.current.contains(e.target as Node)) {
        setTextSizeMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTextSizeMenuOpen(false);
        setAvatarMenuOpen(false);
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Gliding sidebar liquid capsule calculation
  const activeNavKey = activeTab === 'page' && selectedPageSlug ? `page:${selectedPageSlug}` : activeTab;
  const recalcSideBar = () => {
    const host = sideNavRef.current;
    const btn = sideBtnRefs.current[activeNavKey];
    if (!host || !btn) {
      setSideBar((prev) => ({ ...prev, visible: false }));
      return;
    }
    const hRect = host.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();
    setSideBar({
      top: bRect.top - hRect.top,
      height: bRect.height,
      visible: true,
    });
  };

  // Gliding mobile dock liquid capsule calculation
  const recalcMobBar = () => {
    const host = mobNavRef.current;
    const btn = mobBtnRefs.current[activeTab];
    if (!host || !btn) {
      setMobBar((prev) => ({ ...prev, visible: false }));
      return;
    }
    const hRect = host.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();
    setMobBar({
      left: bRect.left - hRect.left + 4,
      width: Math.max(44, bRect.width - 8),
      visible: true,
    });
  };

  useLayoutEffect(() => {
    recalcSideBar();
    recalcMobBar();
    const raf = window.requestAnimationFrame(() => {
      recalcSideBar();
      recalcMobBar();
    });
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNavKey, state.settings.density, fontSizePreset, themeMode, uiStyle, uiScale, state.pages.length]);

  useEffect(() => {
    const onResize = () => {
      recalcSideBar();
      recalcMobBar();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Derived data
  const currentSemester =
    state.semesters.find((s) => s.id === state.currentSemesterId) || state.semesters[0];
  const pendingReviewsCount = state.reviews.filter((r) => r.status === 'pending').length;
  const nonDeletedNotices = useMemo(
    () => state.notices.filter((n) => !n.deleted),
    [state.notices]
  );
  const trashedNoticesCount = useMemo(
    () => state.notices.filter((n) => n.deleted).length,
    [state.notices]
  );
  const nonDeletedResources = useMemo(
    () => state.resources.filter((r) => !r.deleted),
    [state.resources]
  );
  const trashedResources = useMemo(
    () => state.resources.filter((r) => r.deleted),
    [state.resources]
  );
  const trashedHubItems = useMemo(
    () => hubItems.filter((it) => it.deleted),
    [hubItems]
  );
  const draftPagesCount = useMemo(
    () => (state.pages || []).filter((p) => !p.published).length,
    [state.pages]
  );
  const totalTrashCount =
    trashedNoticesCount + trashedResources.length + trashedHubItems.length + draftPagesCount;
  const activeNotices = useMemo(
    () => sortNoticesPinnedFirst(nonDeletedNotices.filter((n) => !n.archived)),
    [nonDeletedNotices]
  );
  const currentSemesterCourses = useMemo(
    () => state.courses.filter((c) => c.semesterId === state.currentSemesterId),
    [state.courses, state.currentSemesterId]
  );
  const currentSemesterResources = useMemo(
    () => nonDeletedResources.filter((r) => r.semesterId === state.currentSemesterId),
    [nonDeletedResources, state.currentSemesterId]
  );
  const homeLinks = useMemo(
    () => [
      ...state.links.filter((l) => l.showOnHome),
      ...state.links.filter((l) => !l.showOnHome),
    ],
    [state.links]
  );
  const searchResults = useMemo(() => searchHub(state, searchQuery), [state, searchQuery]);

  // Auth & Google Drive helpers
  const handleSignIn = async () => {
    try {
      const { user, accessToken } = await signInWithGoogleAndDrive();
      setDriveConnected(Boolean(accessToken));
      const adminOk = await checkIsUserAdmin(user);
      setIsRealAdmin(adminOk);
      setPreviewAsStudent(false);
      showToast(
        adminOk
          ? accessToken
            ? `Admin signed in & Google Drive connected (${user.email}).`
            : `Signed in as Admin (${user.email}).`
          : accessToken
            ? `Signed in & your Google Drive is connected (${user.email}).`
            : `Signed in as ${user.displayName || user.email}. Click Reconnect Drive to upload big files.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        showToast('Could not complete Google sign-in. Please try again.');
      }
    }
  };

  const handleConnectDrive = async () => {
    await handleSignIn();
  };

  const logActivity = (
    category: ActivityLog['category'],
    action: string,
    targetLabel: string,
    details?: string
  ) => {
    if (!cloudSeededRef.current || !authUser?.emailVerified) return;
    void createActivityLogDoc({
      id: generateId('act'),
      actorUid: authUser.uid,
      actorName: isRealAdmin ? 'Admin' : authUser.displayName || authUser.email || 'Student',
      actorRole: isRealAdmin ? 'admin' : 'student',
      category,
      action,
      targetTitle: targetLabel,
      details,
      createdAt: new Date().toISOString(),
    }).catch(() => {
      // Non-blocking audit log
    });
  };

  const trackRecentItem = (entry: Omit<RecentlyViewedItem, 'viewedAt'>) => {
    const uid = authUser?.uid || null;
    setRecentlyViewed((prev) => {
      const next = pushRecentlyViewed(prev, entry);
      saveRecentlyViewed(next, uid);
      if (uid && authUser?.emailVerified && cloudSeededRef.current) {
        void saveUserRecentlyViewed(uid, next).catch(() => {});
      }
      return next;
    });
  };

  const handleClearRecentlyViewed = () => {
    const uid = authUser?.uid || null;
    setRecentlyViewed([]);
    clearRecentlyViewedStorage(uid);
    if (uid && authUser?.emailVerified && cloudSeededRef.current) {
      void saveUserRecentlyViewed(uid, []).catch(() => {});
    }
    showToast('Recently viewed history cleared.');
  };

  const handleUploadDriveFile = async (
    file: File,
    onProgress: (pct: number) => void
  ): Promise<DriveUploadResult & { fileHash?: string; storageAccountId?: string; storageAccountEmail?: string; folderName?: string }> => {
    const defaultAcct = isRealAdmin
      ? storageAccounts.find((a) => a.isDefault && a.status !== 'disconnected') ||
        storageAccounts.find((a) => a.status !== 'disconnected') ||
        null
      : null;
    const acctToken = defaultAcct ? getAccountDriveToken(defaultAcct.id) : null;
    const token = acctToken || getDriveAccessToken();
    if (!token) {
      setDriveConnected(false);
      throw new Error('Google Drive session expired. Click Connect Drive to sign in again.');
    }

    // Compute SHA-256 hash and warn if identical file already exists
    const fileHash = await computeFileSha256(file);
    const dup = findDuplicateFileByHash(fileHash, state.resources, hubItems, state.notices);
    if (dup) {
      const reuse = await new Promise<boolean>((resolve) => {
        dupResolveRef.current = resolve;
        setConfirmDialog({
          title: 'Duplicate File Detected',
          description: `An identical file ("${dup.title}", ${dup.sizeLabel}) already exists. Reuse it to save storage space, or cancel this upload.`,
          confirmLabel: 'Reuse Existing File',
          confirmTone: 'primary',
          onConfirm: () => {
            const fn = dupResolveRef.current;
            dupResolveRef.current = null;
            fn?.(true);
          },
        });
      });
      if (!reuse) {
        throw new Error('Upload cancelled (duplicate file detected).');
      }
      if (dup.driveFileId || dup.url) {
        showToast(`Reused existing file "${dup.title}" — zero extra storage used!`);
        return {
          fileId: dup.driveFileId || '',
          fileName: dup.fileName || dup.title,
          mimeType: dup.mimeType || file.type || 'application/octet-stream',
          fileType: inferFileType(dup.fileName || dup.title),
          sizeBytes: dup.sizeBytes || file.size,
          sizeLabel: dup.sizeLabel,
          viewUrl: dup.url,
          downloadUrl: dup.downloadUrl || dup.url,
          fileHash,
          storageAccountId: dup.storageAccountId || defaultAcct?.id,
          storageAccountEmail: dup.storageAccountEmail || defaultAcct?.email,
          folderName: state.settings.driveFolderName || 'Agricultural Science 251 Uploads',
        };
      }
    }

    const folderName = defaultAcct?.folderName || state.settings.driveFolderName || 'Agricultural Science 251 Uploads';
    try {
      const result = await uploadFileToDrive(token, file, {
        folderId: isRealAdmin && !defaultAcct ? state.settings.driveFolderId || undefined : undefined,
        folderName,
        onProgress,
      });
      return {
        ...result,
        fileHash,
        storageAccountId: defaultAcct?.id,
        storageAccountEmail: defaultAcct?.email || authUser?.email || undefined,
        folderName,
      };
    } catch (err) {
      if (err instanceof Error && err.message === 'DRIVE_AUTH_EXPIRED') {
        if (defaultAcct) clearAccountDriveToken(defaultAcct.id);
        else {
          clearDriveAccessToken();
          setDriveConnected(false);
        }
        throw new Error('Google Drive access expired. Click Connect Drive to reconnect.');
      }
      throw err;
    }
  };

  const handleUploadDriveAttachment = async (
    file: File,
    onProgress: (pct: number) => void
  ): Promise<NoticeAttachment> => {
    const uploaded = await handleUploadDriveFile(file, onProgress);
    return {
      id: generateId('att'),
      title: uploaded.fileName.replace(/\.[^.]+$/, ''),
      fileType: uploaded.fileType,
      sizeLabel: uploaded.sizeLabel,
      sizeBytes: uploaded.sizeBytes,
      fileHash: uploaded.fileHash,
      url: uploaded.viewUrl,
      downloadUrl: uploaded.downloadUrl,
      driveFileId: uploaded.fileId,
      storageProvider: uploaded.fileId ? 'drive' : 'link',
      storageAccountId: uploaded.storageAccountId,
      storageAccountEmail: uploaded.storageAccountEmail,
      folderName: uploaded.folderName,
      fileName: uploaded.fileName,
      mimeType: uploaded.mimeType,
    };
  };

  const handleSignOut = async () => {
    await signOut(auth);
    clearDriveAccessToken();
    setDriveConnected(false);
    setIsRealAdmin(false);
    setPreviewAsStudent(false);
    setAvatarMenuOpen(false);
    showToast('Signed out.');
  };

  const handleInitializeCloud = async () => {
    if (!authUser || !isRealAdmin) {
      showToast('Sign in as Admin to initialize the cloud database.');
      return;
    }
    setInitializingCloud(true);
    try {
      const seed = createSeedState();
      await seedCloudFromState(seed, authUser.uid);
      cloudSeededRef.current = true;
      setCloudSeeded(true);
      showToast('Cloud database initialized! All data now saves live.');
    } catch {
      showToast('Failed to initialize cloud database. Check permissions.');
    } finally {
      setInitializingCloud(false);
    }
  };

  const requireAdmin = (): boolean => {
    if (isRealAdmin) return true;
    showToast('Sign in as Admin to save changes to the cloud database.');
    return false;
  };

  const formatWriteErr = (fallback: string, err: unknown) => {
    console.error(fallback, err);
    let detail = '';
    if (err instanceof Error && err.message) {
      try {
        const parsed = JSON.parse(err.message) as { error?: string };
        if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
          detail = parsed.error.trim();
        }
      } catch {
        detail = err.message.trim();
      }
    }
    showToast(detail ? `${fallback} (${detail.slice(0, 90)})` : fallback);
  };

  const resolveSettingsWaiters = (ok: boolean) => {
    const waiters = settingsWriteResolversRef.current.splice(0);
    waiters.forEach((fn) => fn(ok));
  };

  const flushSettingsSave = async (): Promise<boolean> => {
    if (settingsSaveTimerRef.current !== null) {
      window.clearTimeout(settingsSaveTimerRef.current);
      settingsSaveTimerRef.current = null;
    }
    const targetSettings = cloudDefaultsRef.current || latestSettingsRef.current;
    const payloadKey = JSON.stringify({
      sem: latestSemesterIdRef.current,
      seeded: cloudSeededRef.current,
      ver: latestVersionRef.current,
      s: targetSettings,
    });
    if (payloadKey === lastSavedMetaKeyRef.current) {
      resolveSettingsWaiters(true);
      return true;
    }
    settingsSavingCountRef.current += 1;
    try {
      await saveHubMeta({
        currentSemesterId: latestSemesterIdRef.current,
        seeded: cloudSeededRef.current,
        version: latestVersionRef.current,
        settings: targetSettings,
      });
      lastSavedMetaKeyRef.current = payloadKey;
      resolveSettingsWaiters(true);
      return true;
    } catch (err) {
      formatWriteErr('Could not save settings to cloud.', err);
      resolveSettingsWaiters(false);
      return false;
    } finally {
      settingsSavingCountRef.current = Math.max(0, settingsSavingCountRef.current - 1);
    }
  };

  // Handlers
  const navigate = (
    tab: NavTab,
    courseId: string | null = null,
    pageSlug: string | null = null,
    noticeId: string | null = null
  ) => {
    setActiveTab(tab);
    setSelectedCourseId(tab === 'courses' ? courseId : null);
    setSelectedPageSlug(tab === 'page' ? pageSlug : null);
    setSelectedNoticeId(tab === 'notice' ? noticeId : null);
    if (tab === 'notices') setNoticesInitialTab('deadlines');
    const nextHash = buildRouteHash(
      tab,
      tab === 'courses' ? courseId : null,
      tab === 'page' ? pageSlug : null,
      tab === 'notice' ? noticeId : null
    );
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setAvatarMenuOpen(false);
    setSearchFocused(false);
    setMobileSearchOpen(false);
  };

  const handleOpenNoticeAsPage = (noticeId: string) => {
    setDetailTarget(null);
    navigate('notice', null, null, noticeId);
  };

  const openTrashbox = () => {
    if (!requireAdmin()) return;
    navigate('trash');
  };

  const handleSelectCourse = (courseId: string | null) => {
    setSelectedCourseId(courseId);
    const nextHash = buildRouteHash('courses', courseId);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  };

  const handleResetPersonalPrefs = () => {
    clearVisitorPreferences();
    setHasLocalPrefOverrides(false);
    const base = cloudDefaultsRef.current || createSeedState().settings;
    const nextView: SiteSettings = {
      ...latestSettingsRef.current,
      themeMode: base.themeMode,
      uiStyle: base.uiStyle,
      uiScale: base.uiScale,
      textScale: base.textScale,
      density: base.density,
      fontFamily: base.fontFamily,
      accentColor: base.accentColor,
      glassOpacity: base.glassOpacity,
      glassBlur: base.glassBlur,
      glassBorderStrength: base.glassBorderStrength,
      ambientGlow: base.ambientGlow,
      cardRadius: base.cardRadius,
    };
    latestSettingsRef.current = nextView;
    setState((prev) => ({
      ...prev,
      settings: nextView,
    }));
    const resetScale =
      typeof base.textScale === 'number' && Number.isFinite(base.textScale)
        ? Math.max(80, Math.min(140, Math.round(base.textScale)))
        : 100;
    setTextScale(resetScale);
    const matchedPreset = FONT_SIZE_PRESETS.find((p) => Math.round(p.scale * 100) === resetScale);
    setFontSizePreset(matchedPreset ? matchedPreset.id : 'default');
    showToast('Reset to site default appearance.');
  };

  const handleTogglePinFeature = (featureId: string, featureLabel?: string) => {
    setPinnedFeatureIds((prev) => {
      const exists = prev.includes(featureId);
      const next = exists ? prev.filter((id) => id !== featureId) : [...prev, featureId];
      savePinnedHomeFeatures(next);
      showToast(
        exists
          ? `Unpinned ${featureLabel ? `"${featureLabel}"` : 'feature'} from Home.`
          : `Pinned ${featureLabel ? `"${featureLabel}"` : 'feature'} to Home.`
      );
      return next;
    });
  };

  const handleUpdateSettings = (
    patch: Partial<SiteSettings>,
    saveGlobalBranding = false,
    immediate = false
  ): Promise<boolean> => {
    const { cosmetic, nonCosmetic, hasCosmetic, hasNonCosmetic } = splitCosmeticPatch(patch);
    const isAdminWrite = isRealAdminRef.current;

    // For students and logged-out visitors, cosmetic/UI changes stay in THIS browser only.
    if (!isAdminWrite && !saveGlobalBranding) {
      if (hasCosmetic) {
        const nextLocal = { ...loadVisitorPreferences(), ...cosmetic };
        saveVisitorPreferences(nextLocal);
        setHasLocalPrefOverrides(true);
      }

      const nextViewSettings = { ...latestSettingsRef.current, ...patch };
      latestSettingsRef.current = nextViewSettings;
      setState((prev) => ({
        ...prev,
        settings: nextViewSettings,
      }));
      if (patch.textScale !== undefined && Number.isFinite(patch.textScale)) {
        setTextScale(Math.max(80, Math.min(140, Math.round(patch.textScale))));
      }

      // Never save cosmetic keys to Firebase for non-admins; only sync non-cosmetic structural keys if any
      if (!hasNonCosmetic) {
        return Promise.resolve(true);
      }

      const nextCloud = {
        ...(cloudDefaultsRef.current || latestSettingsRef.current),
        ...nonCosmetic,
      };
      cloudDefaultsRef.current = nextCloud;

      if (!metaLoadedRef.current && !cloudSeededRef.current) {
        pendingSettingsPatchRef.current = {
          ...(pendingSettingsPatchRef.current || {}),
          ...nonCosmetic,
        };
        return new Promise<boolean>((resolve) => {
          settingsWriteResolversRef.current.push(resolve);
        });
      }

      if (immediate) return flushSettingsSave();
      if (settingsSaveTimerRef.current !== null) {
        window.clearTimeout(settingsSaveTimerRef.current);
      }
      return new Promise<boolean>((resolve) => {
        settingsWriteResolversRef.current.push(resolve);
        settingsSaveTimerRef.current = window.setTimeout(() => {
          settingsSaveTimerRef.current = null;
          void flushSettingsSave();
        }, 250);
      });
    }

    // Admin write: saves to Firebase Cloud for all users (and clears stale local cosmetic overrides)
    if (isAdminWrite && hasCosmetic) {
      clearVisitorPreferences();
      setHasLocalPrefOverrides(false);
    }

    const nextGlobal = { ...(cloudDefaultsRef.current || latestSettingsRef.current), ...patch };
    latestSettingsRef.current = nextGlobal;
    cloudDefaultsRef.current = nextGlobal;

    setState((prev) => ({
      ...prev,
      settings: nextGlobal,
    }));
    if (patch.textScale !== undefined && Number.isFinite(patch.textScale)) {
      setTextScale(Math.max(80, Math.min(140, Math.round(patch.textScale))));
    }

    if (!metaLoadedRef.current && !cloudSeededRef.current) {
      pendingSettingsPatchRef.current = {
        ...(pendingSettingsPatchRef.current || {}),
        ...patch,
      };
      return new Promise<boolean>((resolve) => {
        settingsWriteResolversRef.current.push(resolve);
      });
    }

    if (saveGlobalBranding || immediate) {
      return flushSettingsSave();
    }

    if (settingsSaveTimerRef.current !== null) {
      window.clearTimeout(settingsSaveTimerRef.current);
    }
    return new Promise<boolean>((resolve) => {
      settingsWriteResolversRef.current.push(resolve);
      settingsSaveTimerRef.current = window.setTimeout(() => {
        settingsSaveTimerRef.current = null;
        void flushSettingsSave();
      }, 250);
    });
  };

  const canEditTabs = isRealAdmin || Boolean(state.settings.allowStudentTabEditing);

  const handleUpdateCustomTabs = (key: string, nextTabs: CustomTabDef[]) => {
    const isFolderKey = key.startsWith('folders_');
    const allowed = isFolderKey || isRealAdminRef.current || Boolean(latestSettingsRef.current.allowStudentTabEditing);
    if (!allowed) {
      showToast('Only Admin can add, delete, or reorder tabs.');
      return;
    }
    const prevCustom = latestSettingsRef.current.customTabs || {};
    handleUpdateSettings({ customTabs: { ...prevCustom, [key]: nextTabs } });
  };

  const handleCreateSemester = (
    name: string,
    batchCoursesText: string,
    archiveCurrent: boolean,
    archiveCourseNotices = true
  ) => {
    const canArchive = isRealAdminRef.current;
    const shouldArchiveCurrent = canArchive && archiveCurrent;
    const semId = generateId('sem');
    const prevSemId = state.currentSemesterId;
    const nowIso = new Date().toISOString();
    const newSem = { id: semId, name, status: 'active' as const, createdAt: nowIso };
    const newCourses = parseBatchCourses(batchCoursesText, semId, 0);
    const archivedPrev = shouldArchiveCurrent
      ? state.semesters.find((s) => s.id === prevSemId)
      : undefined;

    const courseNoticesToArchive: Notice[] =
      shouldArchiveCurrent && archiveCourseNotices
        ? state.notices
            .filter(
              (n) =>
                !n.deleted &&
                !n.archived &&
                n.semesterId === prevSemId &&
                n.scope === 'course'
            )
            .map((n) => ({
              ...n,
              archived: true,
              archivedAt: nowIso,
              archivedReason: 'manual' as const,
            }))
        : [];
    const archivedNoticeIds = new Set(courseNoticesToArchive.map((n) => n.id));

    setState((prev) => ({
      ...prev,
      currentSemesterId: semId,
      semesters: [
        newSem,
        ...prev.semesters.map((s) =>
          shouldArchiveCurrent && s.id === prev.currentSemesterId ? { ...s, status: 'archived' as const } : s
        ),
      ],
      courses: [...newCourses, ...prev.courses],
      notices:
        archivedNoticeIds.size > 0
          ? prev.notices.map((n) =>
              archivedNoticeIds.has(n.id)
                ? {
                    ...n,
                    archived: true,
                    archivedAt: nowIso,
                    archivedReason: 'manual' as const,
                  }
                : n
            )
          : prev.notices,
    }));

    void (async () => {
      try {
        await upsertSemesterDoc(newSem);
        if (archivedPrev) {
          await upsertSemesterDoc({ ...archivedPrev, status: 'archived' });
        }
        for (const c of newCourses) {
          await upsertCourseDoc(c);
        }
        for (const n of courseNoticesToArchive) {
          await upsertNoticeDoc(n);
        }
        await saveHubMeta({
          currentSemesterId: semId,
          seeded: cloudSeededRef.current,
          version: state.version,
          settings: latestSettingsRef.current,
        });
      } catch (err) {
        formatWriteErr('Failed to save semester to cloud.', err);
      }
    })();
    const archivedNote =
      courseNoticesToArchive.length > 0
        ? ` Archived ${courseNoticesToArchive.length} course notice${courseNoticesToArchive.length === 1 ? '' : 's'} (General notices kept active).`
        : '';
    showToast(
      `Started ${name} with ${newCourses.length} course${newCourses.length === 1 ? '' : 's'}.${archivedNote}`
    );
  };

  const handleCreateNotice = (notice: Omit<Notice, 'id' | 'publishedAt' | 'archived'>) => {
    if (!authUser?.emailVerified) {
      showToast('Sign in with Google to post, edit, or delete notices.');
      return;
    }
    const created: Notice = {
      ...notice,
      id: generateId('ntc'),
      publishedAt: new Date().toISOString(),
      archived: false,
      deleted: false,
      authorUid: authUser.uid,
      authorName: isRealAdmin
        ? notice.authorName || 'Admin'
        : notice.authorName || authUser.displayName || authUser.email || 'Student',
    };
    setState((prev) => ({ ...prev, notices: [created, ...prev.notices] }));
    void upsertNoticeDoc(created).catch((err) => formatWriteErr('Could not publish notice to cloud.', err));
    showToast(created.deadlineAt ? 'Deadline notice published live.' : 'Notice published live.');
  };

  const handleToggleNoticeComplete = (notice: Notice) => {
    if (!authUser?.emailVerified) {
      showToast('Sign in with Google to mark notices complete.');
      return;
    }
    const nextCompleted = !notice.completed;
    const nowIso = new Date().toISOString();
    const updated: Notice = {
      ...notice,
      completed: nextCompleted,
      completedAt: nextCompleted ? nowIso : undefined,
      completedBy: nextCompleted
        ? authUser.displayName || authUser.email?.split('@')[0] || (isRealAdmin ? 'Admin' : 'Student')
        : undefined,
      updatedAt: nowIso,
    };
    setState((prev) => ({
      ...prev,
      notices: prev.notices.map((n) => (n.id === updated.id ? updated : n)),
    }));
    void upsertNoticeDoc(updated).catch((err) => formatWriteErr('Could not update completion status.', err));
    showToast(nextCompleted ? 'Marked as completed (moved to History).' : 'Marked active again.');
  };

  const handleUpdateNotice = (updated: Notice) => {
    if (!authUser?.emailVerified) {
      showToast('Sign in with Google to edit notices.');
      return;
    }
    const existing = state.notices.find((n) => n.id === updated.id);
    if (!existing) return;
    if (!canEditNotice(existing, authUser.uid, isRealAdmin)) {
      showToast('You can only edit active notices while signed in.');
      return;
    }
    const nowIso = new Date().toISOString();
    const cleaned: Notice = isRealAdmin
      ? { ...existing, ...updated, id: existing.id, publishedAt: existing.publishedAt, updatedAt: nowIso }
      : {
          ...existing,
          ...updated,
          id: existing.id,
          publishedAt: existing.publishedAt,
          authorUid: existing.authorUid,
          pinned: existing.pinned,
          archived: existing.archived,
          deleted: false,
          updatedAt: nowIso,
        };
    setState((prev) => ({
      ...prev,
      notices: prev.notices.map((n) => (n.id === cleaned.id ? cleaned : n)),
    }));
    void upsertNoticeDoc(cleaned).catch((err) => formatWriteErr('Could not save notice changes.', err));
    showToast('Notice updated live.');
  };

  const handleSoftDeleteNotice = (id: string) => {
    if (!authUser?.emailVerified) {
      showToast('Sign in with Google to delete notices.');
      return;
    }
    const target = state.notices.find((n) => n.id === id);
    if (!target) return;
    if (!canSoftDeleteNotice(target, authUser.uid, isRealAdmin)) {
      showToast('You can only remove active notices while signed in.');
      return;
    }
    const nowIso = new Date().toISOString();
    const updated: Notice = {
      ...target,
      deleted: true,
      deletedAt: nowIso,
      deletedByUid: authUser.uid,
      deletedByName: isRealAdmin
        ? 'Admin'
        : authUser.displayName || authUser.email || 'Student',
      updatedAt: nowIso,
    };
    setState((prev) => ({
      ...prev,
      notices: prev.notices.map((n) => (n.id === id ? updated : n)),
    }));
    void upsertNoticeDoc(updated).catch((err) => formatWriteErr('Could not move notice to Trashbox.', err));
    showToast('Moved to Trashbox — Admin can restore or delete permanently.');
  };

  const handleRestoreTrashedNotice = (id: string) => {
    if (!requireAdmin()) return;
    const target = state.notices.find((n) => n.id === id);
    if (!target) return;
    const updated: Notice = {
      ...target,
      deleted: false,
      deletedAt: undefined,
      deletedByUid: undefined,
      deletedByName: undefined,
      updatedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      notices: prev.notices.map((n) => (n.id === id ? updated : n)),
    }));
    void upsertNoticeDoc(updated).catch((err) => formatWriteErr('Could not restore notice from Trashbox.', err));
    showToast('Notice restored from Trashbox.');
  };

  const handleArchiveNotice = (id: string) => {
    if (!requireAdmin()) return;
    const target = state.notices.find((n) => n.id === id);
    if (!target) return;
    const updated: Notice = {
      ...target,
      archived: true,
      archivedAt: new Date().toISOString(),
      archivedReason: 'manual',
    };
    setState((prev) => ({
      ...prev,
      notices: prev.notices.map((n) => (n.id === id ? updated : n)),
    }));
    void upsertNoticeDoc(updated).catch((err) => formatWriteErr('Could not archive notice.', err));
    showToast('Notice moved to History.');
  };

  const handleRestoreNotice = (id: string) => {
    if (!requireAdmin()) return;
    const target = state.notices.find((n) => n.id === id);
    if (!target) return;
    const updated: Notice = {
      ...target,
      archived: false,
      archivedAt: undefined,
      archivedReason: undefined,
      expiresAt:
        target.expiresAt && new Date(target.expiresAt).getTime() <= Date.now()
          ? undefined
          : target.expiresAt,
      deadlineAt:
        target.deadlineAt && new Date(target.deadlineAt).getTime() <= Date.now()
          ? undefined
          : target.deadlineAt,
    };
    setState((prev) => ({
      ...prev,
      notices: prev.notices.map((n) => (n.id === id ? updated : n)),
    }));
    void upsertNoticeDoc(updated).catch((err) => formatWriteErr('Could not restore notice.', err));
    showToast('Notice restored to Active.');
  };

  const handleCreateCourse = (course: Omit<Course, 'id'>) => {
    const created: Course = {
      ...course,
      id: generateId('crs'),
      order: course.order ?? state.courses.length,
    };
    setState((prev) => ({ ...prev, courses: [...prev.courses, created] }));
    void upsertCourseDoc(created).catch((err) => formatWriteErr('Could not create course.', err));
    showToast(`Added course "${created.name}".`);
  };

  const handleAddGlobalCourse = async (name: string, tone?: PastelTone): Promise<string | null> => {
    if (!(isRealAdminRef.current || Boolean(latestSettingsRef.current.allowStudentTabEditing))) {
      showToast('Only Admin can add, delete, or reorder tabs.');
      return null;
    }
    const clean = name.trim();
    if (!clean) return null;
    const existing = state.courses.find(
      (c) =>
        c.semesterId === state.currentSemesterId &&
        (c.name.toLowerCase() === clean.toLowerCase() || c.shortLabel.toLowerCase() === clean.toLowerCase())
    );
    if (existing) {
      showToast(`Course "${existing.name}" already exists.`);
      return existing.id;
    }
    const tones: PastelTone[] = ['green', 'blue', 'amber', 'purple', 'red'];
    const created: Course = {
      id: generateId('crs'),
      semesterId: state.currentSemesterId,
      name: clean,
      code: `CRS-${100 + state.courses.length + 1}`,
      shortLabel: clean.length > 18 ? clean.split(/\s+/).slice(0, 2).join(' ') : clean,
      tone: tone || tones[state.courses.length % tones.length],
      instructor: 'Faculty',
      credits: 3,
      description: `Materials, notes, and notices for ${clean}.`,
      order: state.courses.length,
    };
    setState((prev) => ({ ...prev, courses: [...prev.courses, created] }));
    await upsertCourseDoc(created).catch((err) => formatWriteErr('Could not save course.', err));
    showToast(`Added "${created.name}" across all tabs.`);
    return created.id;
  };

  const handleDeleteCourse = (courseId: string) => {
    if (!requireAdmin()) return;
    setState((prev) => ({ ...prev, courses: prev.courses.filter((c) => c.id !== courseId) }));
    void deleteCourseDoc(courseId).catch((err) => formatWriteErr('Could not delete course.', err));
    showToast('Course removed.');
  };

  const handleReorderCourses = (next: Course[]) => {
    if (!(isRealAdminRef.current || Boolean(latestSettingsRef.current.allowStudentTabEditing))) {
      showToast('Only Admin can add, delete, or reorder tabs.');
      return;
    }
    const orderById = new Map(next.map((c, idx) => [c.id, idx]));
    setState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) =>
        orderById.has(c.id) ? { ...c, order: orderById.get(c.id) } : c
      ),
    }));
    next.forEach((c, idx) => {
      void upsertCourseDoc({ ...c, order: idx }).catch(() => {});
    });
  };

  const handleDeleteSemester = (semesterId: string) => {
    if (!requireAdmin()) return;
    if (state.semesters.length <= 1) {
      showToast('Keep at least one semester.');
      return;
    }
    const remaining = state.semesters.filter((s) => s.id !== semesterId);
    const nextCurrentId = state.currentSemesterId === semesterId ? remaining[0].id : state.currentSemesterId;
    setState((prev) => ({
      ...prev,
      semesters: remaining,
      currentSemesterId: nextCurrentId,
    }));
    void deleteSemesterDoc(semesterId).catch((err) => formatWriteErr('Could not delete semester.', err));
    if (state.currentSemesterId === semesterId) {
      void saveHubMeta({
        currentSemesterId: nextCurrentId,
        seeded: cloudSeededRef.current,
        version: state.version,
        settings: latestSettingsRef.current,
      }).catch(() => {});
    }
    showToast('Semester deleted.');
  };

  const handleReorderSemesters = (next: Semester[]) => {
    const withOrder = next.map((s, i) => ({ ...s, order: i }));
    setState((prev) => ({ ...prev, semesters: withOrder }));
    withOrder.forEach((s) => {
      void upsertSemesterDoc(s).catch(() => {});
    });
  };

  const handleToggleArchiveSemester = (semesterId: string) => {
    if (!requireAdmin()) return;
    const target = state.semesters.find((s) => s.id === semesterId);
    if (!target) return;
    const nextStatus: Semester['status'] = target.status === 'archived' ? 'active' : 'archived';
    const updated: Semester = { ...target, status: nextStatus };
    setState((prev) => ({
      ...prev,
      semesters: prev.semesters.map((s) => (s.id === semesterId ? updated : s)),
    }));
    void upsertSemesterDoc(updated).catch((err) => formatWriteErr('Could not update semester.', err));
    showToast(nextStatus === 'archived' ? `Archived ${target.name}.` : `Restored ${target.name} to active.`);
  };

  const handleDeleteNoticePermanently = (id: string) => {
    if (!requireAdmin()) return;
    const target = state.notices.find((n) => n.id === id);
    const driveIds = (target?.attachments || [])
      .map((a) => a.driveFileId)
      .filter((fid): fid is string => Boolean(fid));

    void (async () => {
      setState((prev) => ({ ...prev, notices: prev.notices.filter((n) => n.id !== id) }));
      try {
        await deleteNoticeDoc(id);
      } catch (err) {
        formatWriteErr('Could not delete notice.', err);
      }

      if (driveIds.length > 0) {
        const token = getDriveAccessToken();
        if (token) {
          try {
            await Promise.all(driveIds.map((fid) => deleteFileFromDrive(token, fid)));
            showToast('Notice and attached files deleted from website & Google Drive.');
          } catch (err) {
            formatWriteErr('Deleted from site, but could not delete file(s) from Google Drive.', err);
          }
        } else {
          showToast('Deleted from website. Connect Google Drive to remove attached file(s) from Drive too.');
        }
      } else {
        showToast('Notice permanently deleted.');
      }
    })();
  };

  const handleTogglePinNotice = (id: string) => {
    if (!requireAdmin()) return;
    const target = state.notices.find((n) => n.id === id);
    if (!target) return;
    const nextPinned = !target.pinned;
    const updated: Notice = { ...target, pinned: nextPinned };
    setState((prev) => ({
      ...prev,
      notices: prev.notices.map((n) => (n.id === id ? updated : n)),
    }));
    void upsertNoticeDoc(updated).catch((err) => formatWriteErr('Could not update pin state.', err));
    showToast(nextPinned ? 'Notice pinned to top.' : 'Notice unpinned.');
  };

  const handleAddResource = (res: Omit<ResourceItem, 'id' | 'uploadedAt'>) => {
    const created: ResourceItem = {
      ...res,
      id: generateId('res'),
      uploadedAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, resources: [created, ...prev.resources] }));
    void upsertResourceDoc(created).catch((err) => formatWriteErr('Could not save resource to cloud.', err));
    showToast('Resource added.');
  };

  const handleSoftDeleteResource = (id: string) => {
    if (!requireAdmin()) return;
    const target = state.resources.find((r) => r.id === id);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const updated: ResourceItem = {
      ...target,
      deleted: true,
      deletedAt: nowIso,
      deletedByUid: authUser?.uid,
      deletedByName: 'Admin',
    };
    setState((prev) => ({
      ...prev,
      resources: prev.resources.map((r) => (r.id === id ? updated : r)),
    }));
    void upsertResourceDoc(updated).catch((err) => formatWriteErr('Could not move file to Trashbox.', err));
    showToast('File moved to Trashbox — restore or delete permanently anytime.');
  };

  const handleRestoreTrashedResource = (id: string) => {
    if (!requireAdmin()) return;
    const target = state.resources.find((r) => r.id === id);
    if (!target) return;
    const updated: ResourceItem = {
      ...target,
      deleted: false,
      deletedAt: undefined,
      deletedByUid: undefined,
      deletedByName: undefined,
    };
    setState((prev) => ({
      ...prev,
      resources: prev.resources.map((r) => (r.id === id ? updated : r)),
    }));
    void upsertResourceDoc(updated).catch((err) => formatWriteErr('Could not restore file from Trashbox.', err));
    showToast('File restored from Trashbox.');
  };

  const handleToggleFrequentResource = (id: string) => {
    if (!requireAdmin()) return;
    const target = state.resources.find((r) => r.id === id);
    if (!target) return;
    const nextFreq = !target.frequent;
    const updated: ResourceItem = { ...target, frequent: nextFreq };
    setState((prev) => ({
      ...prev,
      resources: prev.resources.map((r) => (r.id === id ? updated : r)),
    }));
    void upsertResourceDoc(updated).catch((err) => formatWriteErr('Could not update frequent file flag.', err));
    showToast(nextFreq ? 'Added to Frequent Files.' : 'Removed from Frequent Files.');
  };

  const handleUpdateResource = (updated: ResourceItem) => {
    const existing = state.resources.find((r) => r.id === updated.id);
    if (existing && Boolean(updated.deleted) !== Boolean(existing.deleted) && !requireAdmin()) {
      return;
    }
    const safeUpdated =
      existing && !isRealAdminRef.current
        ? {
            ...updated,
            deleted: existing.deleted,
            deletedAt: existing.deletedAt,
            deletedByUid: existing.deletedByUid,
            deletedByName: existing.deletedByName,
          }
        : updated;
    setState((prev) => ({
      ...prev,
      resources: prev.resources.map((r) => (r.id === safeUpdated.id ? safeUpdated : r)),
    }));
    void upsertResourceDoc(safeUpdated).catch((err) => formatWriteErr('Could not update file.', err));
  };

  const handleDeleteResource = (id: string) => {
    if (!requireAdmin()) return;
    const target = state.resources.find((r) => r.id === id);
    void (async () => {
      setConfirmBusy(true);
      try {
        setState((prev) => ({ ...prev, resources: prev.resources.filter((r) => r.id !== id) }));
        await deleteResourceDoc(id);
        if (target?.driveFileId) {
          const token = getDriveAccessToken();
          if (token) {
            await deleteFileFromDrive(token, target.driveFileId);
            showToast('File permanently deleted from website & Google Drive.');
          } else {
            showToast('Deleted from website. Connect Google Drive to delete the file from Drive too.');
          }
        } else {
          showToast('Resource permanently deleted.');
        }
      } catch (err) {
        formatWriteErr('Removed from site, but could not delete file from Google Drive.', err);
      } finally {
        setConfirmBusy(false);
      }
    })();
  };

  const handleUpsertPage = (page: CustomPage) => {
    if (!requireAdmin()) return;
    setState((prev) => {
      const exists = prev.pages.some((p) => p.id === page.id);
      const nextPages = exists
        ? prev.pages.map((p) => (p.id === page.id ? page : p))
        : [...prev.pages, page];
      return { ...prev, pages: nextPages.sort((a, b) => a.order - b.order) };
    });
    void upsertPageDoc(page).catch((err) => formatWriteErr('Could not save page to cloud.', err));
    showToast(`Saved page "${page.title}".`);
  };

  const handleDeletePage = (page: CustomPage) => {
    if (!requireAdmin()) return;
    setConfirmDialog({
      title: `Delete "${page.title}"?`,
      description: 'This permanently removes the custom page from your website and sidebar navigation.',
      confirmLabel: 'Delete Page',
      onConfirm: () => {
        setState((prev) => ({ ...prev, pages: prev.pages.filter((p) => p.id !== page.id) }));
        void deletePageDoc(page.id).catch((err) => formatWriteErr('Could not delete page.', err));
        if (activeTab === 'page' && selectedPageSlug === page.slug) {
          navigate('home');
        }
        showToast(`Deleted page "${page.title}".`);
      },
    });
  };

  const handleDeletePageAttachment = (page: CustomPage, attachment: NoticeAttachment) => {
    if (!requireAdmin()) return;
    const finish = async (alsoDrive: boolean) => {
      const updated: CustomPage = {
        ...page,
        attachments: (page.attachments || []).filter((a) => a.id !== attachment.id),
        updatedAt: new Date().toISOString(),
      };
      handleUpsertPage(updated);
      if (alsoDrive && attachment.driveFileId) {
        const token = getDriveAccessToken();
        if (token) {
          try {
            await deleteFileFromDrive(token, attachment.driveFileId);
          } catch (err) {
            formatWriteErr('Removed attachment, but could not delete Drive file.', err);
          }
        }
      }
    };

    if (attachment.driveFileId && driveConnected) {
      setConfirmDialog({
        title: 'Remove Google Drive attachment?',
        description: `Also delete "${attachment.title}" from your Google Drive, or only remove it from this page?`,
        confirmLabel: 'Delete from Page & Drive',
        secondaryLabel: 'Remove from Page Only',
        onConfirm: () => finish(true),
        onSecondary: () => finish(false),
      });
      return;
    }
    void finish(false);
  };

  const handleCreateTip = (tip: Omit<TipGuide, 'id' | 'createdAt'>) => {
    if (!requireAdmin()) return;
    const created: TipGuide = {
      ...tip,
      id: generateId('tip'),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, tips: [created, ...prev.tips] }));
    void upsertTipDoc(created).catch((err) => formatWriteErr('Could not save tip to cloud.', err));
    showToast('Tip published.');
  };

  const handleDeleteTip = (id: string) => {
    if (!requireAdmin()) return;
    setState((prev) => ({ ...prev, tips: prev.tips.filter((t) => t.id !== id) }));
    void deleteTipDoc(id).catch((err) => formatWriteErr('Could not delete tip.', err));
    showToast('Tip deleted.');
  };

  const handleAddLink = (link: Omit<UsefulLink, 'id'>) => {
    if (!requireAdmin()) return;
    const created: UsefulLink = { ...link, id: generateId('lnk') };
    setState((prev) => ({ ...prev, links: [created, ...prev.links] }));
    void upsertLinkDoc(created).catch((err) => formatWriteErr('Could not save link to cloud.', err));
    showToast('Useful link added.');
  };

  const handleDeleteLink = (id: string) => {
    if (!requireAdmin()) return;
    setState((prev) => ({ ...prev, links: prev.links.filter((l) => l.id !== id) }));
    void deleteLinkDoc(id).catch((err) => formatWriteErr('Could not remove link.', err));
    showToast('Link removed.');
  };

  const handleCreateHubItem = async (item: Omit<HubItem, 'id' | 'createdAt'>): Promise<HubItem> => {
    if (item.kind === 'teacher' && !authUser?.emailVerified) {
      showToast('Please sign in to add a teacher.');
      throw new Error('Sign in required to add a teacher.');
    }
    const created: HubItem = {
      ...item,
      id: generateId('hub'),
      createdAt: new Date().toISOString(),
    };
    setHubItems((prev) => [created, ...prev]);
    try {
      await upsertHubItemDoc(created);
    } catch (err) {
      setHubItems((prev) => prev.filter((x) => x.id !== created.id));
      formatWriteErr('Could not save item to cloud database.', err);
      throw err;
    }
    return created;
  };

  const handleUpdateHubItem = async (updated: HubItem) => {
    setHubItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    try {
      await upsertHubItemDoc(updated);
    } catch (err) {
      formatWriteErr('Could not update item in cloud database.', err);
      throw err;
    }
  };

  const handleDeleteHubItem = async (item: HubItem) => {
    if (item.kind !== 'teacher' && !requireAdmin()) return;
    const finish = async (alsoDrive: boolean) => {
      setConfirmBusy(true);
      try {
        let driveStatus: 'deleted' | 'no-token' | 'none' = 'none';
        if (alsoDrive && item.driveFileId) {
          const token = getDriveAccessToken();
          if (token) {
            await deleteFileFromDrive(token, item.driveFileId);
            driveStatus = 'deleted';
          } else if (
            item.kind === 'docbox' &&
            state.settings.studentUploadEndpoint?.trim().startsWith('https://')
          ) {
            await deleteFileViaBridge(state.settings.studentUploadEndpoint, item.driveFileId);
            driveStatus = 'deleted';
          } else {
            driveStatus = 'no-token';
          }
        }
        setHubItems((prev) => prev.filter((x) => x.id !== item.id));
        await deleteHubItemDoc(item.id);
        if (driveStatus === 'deleted') {
          showToast('Deleted from website & Google Drive.');
        } else if (driveStatus === 'no-token') {
          showToast('Deleted from website. Connect Google Drive to delete the file from Drive too.');
        } else {
          showToast('Removed from website.');
        }
      } catch (err) {
        formatWriteErr('Could not delete file.', err);
      } finally {
        setConfirmBusy(false);
      }
    };

    const hasBridge = Boolean(state.settings.studentUploadEndpoint?.trim().startsWith('https://'));
    if (isRealAdmin) {
      await finish(Boolean(item.driveFileId));
      return;
    }

    const canDeleteDrive =
      Boolean(item.driveFileId) &&
      ((driveConnected && item.uploaderUid === authUser?.uid) ||
        (item.kind === 'docbox' && hasBridge));

    if (canDeleteDrive) {
      setConfirmDialog({
        title: `Delete "${item.title}"?`,
        description:
          item.kind === 'photo'
            ? 'Remove this photo from the gallery and permanently delete it from your Google Drive?'
            : 'Remove this file from the website and delete it from Google Drive as well?',
        confirmLabel: 'Delete from Site & Drive',
        secondaryLabel: 'Website Only',
        onConfirm: () => finish(true),
        onSecondary: () => finish(false),
      });
      return;
    }

    setConfirmDialog({
      title: `Delete "${item.title}"?`,
      description: 'This item will be permanently removed from the website.',
      confirmLabel: 'Delete',
      onConfirm: () => finish(false),
    });
  };

  const handleAddComment = (
    targetType: 'notice' | 'resource' | 'tip' | 'page',
    targetId: string,
    author: string,
    text: string,
    studentId?: string
  ) => {
    if (!isRealAdmin && state.settings.allowStudentComments === false) {
      showToast('Comments are currently paused by the Admin.');
      return;
    }
    const created = {
      id: generateId('cmt'),
      targetType,
      targetId,
      author: author.trim() || (isRealAdmin ? 'Admin' : 'Student'),
      studentId: studentId?.trim() || undefined,
      authorUid: authUser?.emailVerified ? authUser.uid : 'guest',
      role: effectiveRole,
      text: text.trim(),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      comments: [...prev.comments, created],
    }));
    void createCommentDoc(created).catch((err) => formatWriteErr('Could not post comment.', err));
    showToast('Comment posted.');
  };

  const handleDeleteComment = (commentId: string) => {
    const target = state.comments.find((c) => c.id === commentId);
    if (!target) return;
    if (!isRealAdmin && (!authUser || target.authorUid !== authUser.uid)) {
      showToast('Only the Admin can remove comments.');
      return;
    }
    setState((prev) => ({
      ...prev,
      comments: prev.comments.filter((c) => c.id !== commentId),
    }));
    void deleteCommentDoc(commentId).catch((err) => formatWriteErr('Could not delete comment.', err));
    showToast('Comment removed.');
  };

  const handleSubmitContribution = (data: {
    entityType: ContributionEntityType;
    title: string;
    url?: string;
    downloadUrl?: string;
    driveFileId?: string;
    dataContent?: string;
    fileName?: string;
    mimeType?: string;
    fileType?: ResourceItem['fileType'];
    sizeLabel?: string;
    category?: string;
    courseId?: string;
    description: string;
    submittedBy: string;
    studentId?: string;
  }) => {
    const canStudentPostNotice =
      data.entityType === 'notice' &&
      (isRealAdmin || (Boolean(authUser?.emailVerified) && state.settings.allowStudentDirectNotices !== false));
    if (canStudentPostNotice) {
      const course = data.courseId ? state.courses.find((c) => c.id === data.courseId) : undefined;
      const safeUrl = data.url ? normalizeUrl(data.url) : '';
      const hasInline = Boolean(data.dataContent);
      const hasDrive = Boolean(data.driveFileId);
      const inferredType =
        data.fileType || inferFileType(data.fileName || safeUrl || data.title);
      const attachments: NoticeAttachment[] | undefined =
        safeUrl || hasInline
          ? [
              {
                id: generateId('att'),
                title: data.fileName ? data.fileName.replace(/\.[^.]+$/, '') : data.title,
                fileType: inferredType,
                sizeLabel:
                  data.sizeLabel || (hasDrive ? 'Google Drive' : hasInline ? 'Uploaded File' : 'External Link'),
                url: safeUrl,
                downloadUrl: data.downloadUrl,
                driveFileId: data.driveFileId,
                storageProvider: hasDrive ? 'drive' : hasInline ? 'inline' : 'link',
                dataContent: data.dataContent,
                fileName: data.fileName,
                mimeType: data.mimeType,
              },
            ]
          : undefined;
      const submitterName =
        data.submittedBy.trim() ||
        (isRealAdmin ? 'Admin' : authUser?.displayName || authUser?.email || 'Student');
      const sourceLabel = data.studentId?.trim()
        ? `${submitterName} (${data.studentId.trim()})`
        : submitterName;
      handleCreateNotice({
        semesterId: state.currentSemesterId,
        title: data.title,
        body: data.description,
        scope: course ? 'course' : 'general',
        courseId: course?.id,
        badgeLabel: course ? course.shortLabel : isRealAdmin ? 'Department' : 'Student Post',
        tone: course ? course.tone : 'green',
        sourceLabel,
        authorName: submitterName,
        studentId: data.studentId?.trim() || undefined,
        attachments,
      });
      return;
    }

    if (!isRealAdmin && state.settings.allowStudentContributions === false) {
      showToast('Student submissions are currently closed by the Admin.');
      return;
    }
    const id = generateId('rev');
    const created = {
      id,
      kind: 'contribution' as const,
      entityType: data.entityType,
      title: data.title,
      summary: data.description,
      submittedBy: data.submittedBy.trim() || 'Student',
      studentId: data.studentId?.trim() || undefined,
      submittedByUid: authUser?.emailVerified ? authUser.uid : 'guest',
      submittedAt: new Date().toISOString(),
      status: 'pending' as const,
      payload: {
        title: data.title,
        url: data.url,
        downloadUrl: data.downloadUrl,
        driveFileId: data.driveFileId,
        dataContent: data.dataContent,
        fileName: data.fileName,
        mimeType: data.mimeType,
        fileType: data.fileType,
        sizeLabel: data.sizeLabel,
        courseId: data.courseId,
        body: data.description,
        description: data.description,
        summary: data.description,
        content: data.description,
        category: data.category,
      },
    };
    setState((prev) => ({
      ...prev,
      reviews: [created, ...prev.reviews],
      unreadNotificationIds: [id, ...prev.unreadNotificationIds],
    }));
    void createReviewDoc(created).catch((err) => formatWriteErr('Could not submit contribution.', err));
    showToast('Sent to Admin Approval Menu! Thank you for contributing.');
  };

  const handleSubmitEditRequest = (payload: {
    entityType: 'notice' | 'resource' | 'tip';
    targetId: string;
    originalTitle: string;
    suggestedTitle: string;
    suggestedBody: string;
    reason: string;
    submittedBy: string;
    studentId?: string;
  }) => {
    if (!isRealAdmin && state.settings.allowStudentContributions === false) {
      showToast('Edit requests are currently closed by the Admin.');
      return;
    }
    const id = generateId('rev');
    const created = {
      id,
      kind: 'edit_request' as const,
      entityType: payload.entityType,
      targetId: payload.targetId,
      title: `Suggest Edit: ${payload.originalTitle}`,
      summary: payload.reason,
      submittedBy: payload.submittedBy.trim() || 'Student',
      studentId: payload.studentId?.trim() || undefined,
      submittedByUid: authUser?.emailVerified ? authUser.uid : 'guest',
      submittedAt: new Date().toISOString(),
      status: 'pending' as const,
      payload: {
        title: payload.suggestedTitle,
        body: payload.suggestedBody,
        description: payload.suggestedBody,
        content: payload.suggestedBody,
      },
    };
    setState((prev) => ({
      ...prev,
      reviews: [created, ...prev.reviews],
      unreadNotificationIds: [id, ...prev.unreadNotificationIds],
    }));
    void createReviewDoc(created).catch((err) => formatWriteErr('Could not submit edit suggestion.', err));
    showToast('Edit suggestion sent to Admin Approval Menu.');
  };

  const openContribute = (defaultType: ContributionEntityType = 'resource', courseId = '') => {
    setContributeDefaultType(defaultType);
    setContributeCourseId(courseId);
    setContributeOpen(true);
  };

  const handleDownloadResource = (res: ResourceItem) => {
    setState((prev) => ({
      ...prev,
      resources: prev.resources.map((r) =>
        r.id === res.id ? { ...r, downloadCount: (r.downloadCount || 0) + 1 } : r
      ),
    }));
    void incrementResourceDownloadCount(res.id).catch(() => {});
  };

  const handleDownloadHubItem = (item: HubItem) => {
    setHubItems((prev) =>
      prev.map((it) =>
        it.id === item.id ? { ...it, downloadCount: (it.downloadCount || 0) + 1 } : it
      )
    );
    void incrementHubItemDownloadCount(item.id).catch(() => {});
  };

  const handleDownloadNoticeAttachment = (noticeId: string, attachmentId: string) => {
    const target = state.notices.find((n) => n.id === noticeId);
    if (!target || !target.attachments) return;
    const nextAttachments = target.attachments.map((att) =>
      att.id === attachmentId ? { ...att, downloadCount: (att.downloadCount || 0) + 1 } : att
    );
    const updated: Notice = { ...target, attachments: nextAttachments };
    setState((prev) => ({
      ...prev,
      notices: prev.notices.map((n) => (n.id === noticeId ? updated : n)),
    }));
    void upsertNoticeDoc(updated).catch(() => {});
  };

  // --- Group Chat handlers ---
  const handleSendChatMessage = async (text: string, replyTo?: ChatMessage | null) => {
    if (!authUser?.emailVerified) {
      showToast('Sign in with a verified Google account to chat.');
      return;
    }
    const msg: ChatMessage = {
      id: generateId('msg'),
      text,
      senderUid: authUser.uid,
      senderName: isRealAdmin ? 'Admin' : authUser.displayName || authUser.email?.split('@')[0] || 'Student',
      senderEmail: authUser.email || undefined,
      senderRole: isRealAdmin ? 'admin' : 'student',
      createdAt: new Date().toISOString(),
      replyToId: replyTo?.id,
      replyToSender: replyTo?.senderName,
      replyToText: replyTo?.text.slice(0, 80),
      reactions: {},
      pinned: false,
    };
    await createChatMessageDoc(msg);
  };

  const handleToggleChatReaction = async (msg: ChatMessage, emoji: string) => {
    if (!authUser?.emailVerified) return;
    const prev = { ...(msg.reactions || {}) };
    const list = new Set(prev[emoji] || []);
    if (list.has(authUser.uid)) list.delete(authUser.uid);
    else list.add(authUser.uid);
    if (list.size === 0) delete prev[emoji];
    else prev[emoji] = Array.from(list);
    await updateChatReactionsDoc(msg.id, prev);
  };

  const handleToggleChatPin = async (msg: ChatMessage) => {
    if (!requireAdmin()) return;
    await updateChatPinDoc(msg.id, !msg.pinned);
    logActivity('chat', msg.pinned ? 'Unpinned message' : 'Pinned message', msg.senderName, msg.text.slice(0, 80));
    showToast(msg.pinned ? 'Message unpinned.' : 'Message pinned to top.');
  };

  const handleDeleteChatMessage = async (msg: ChatMessage) => {
    if (!authUser?.emailVerified) return;
    if (!isRealAdmin && msg.senderUid !== authUser.uid) return;
    await deleteChatMessageDoc(msg.id);
    logActivity('chat', 'Deleted message', msg.senderName, msg.text.slice(0, 80));
    showToast('Message deleted.');
  };

  const handleDeleteAllChatMessages = () => {
    if (!requireAdmin()) return;
    setConfirmDialog({
      title: 'Clear All Group Chat Messages?',
      description: 'This permanently deletes every message in the group chat for all students.',
      confirmLabel: 'Delete All',
      confirmTone: 'danger',
      onConfirm: async () => {
        setConfirmBusy(true);
        try {
          const count = await deleteAllChatMessagesDocs();
          logActivity('chat', 'Cleared all chat', `${count} messages`);
          showToast(`Deleted ${count} chat message${count === 1 ? '' : 's'}.`);
          setConfirmDialog(null);
        } finally {
          setConfirmBusy(false);
        }
      },
    });
  };

  const handleChatTypingPing = () => {
    if (!authUser?.emailVerified) return;
    const now = Date.now();
    if (now - lastTypingPingRef.current < 2500) return;
    lastTypingPingRef.current = now;
    const name = isRealAdmin ? 'Admin' : authUser.displayName || authUser.email?.split('@')[0] || 'Student';
    void setChatTypingDoc(authUser.uid, name).catch(() => {});
  };

  const handleChatTypingStop = () => {
    if (!authUser?.emailVerified) return;
    void clearChatTypingDoc(authUser.uid).catch(() => {});
  };

  // --- Multi-Drive Storage Account handlers ---
  const handleConnectStorageAccount = async () => {
    if (!requireAdmin()) return;
    try {
      const { email, displayName, accessToken } = await connectDriveAccountPopup();
      const quota = await fetchDriveStorageQuota(accessToken);
      const id = `drv-${email.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
      setAccountDriveToken(id, email, accessToken);
      const existing = storageAccounts.find((a) => a.id === id);
      const nowIso = new Date().toISOString();
      const acct: StorageAccount = {
        id,
        email,
        label: displayName || email.split('@')[0] || 'Google Drive',
        quotaTotalBytes: quota.limitBytes,
        quotaUsedBytes: quota.usageBytes,
        folderName: existing?.folderName || 'Agricultural Science 251 Uploads',
        assignedCategories: existing?.assignedCategories || [],
        isDefault: existing ? existing.isDefault : storageAccounts.length === 0,
        status: 'connected',
        connectedAt: existing?.connectedAt || nowIso,
        updatedAt: nowIso,
      };
      await upsertStorageAccountDoc(acct);
      logActivity(
        'storage',
        'Connected Drive account',
        email,
        quota.limitBytes > 0 ? `${(quota.limitBytes / 1024 ** 3).toFixed(1)} GB` : undefined
      );
      showToast(`Connected ${email} for Drive storage.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not connect Google Drive account.';
      if (!msg.includes('popup-closed-by-user')) showToast(msg);
    }
  };

  const handleRefreshStorageQuota = async (acct: StorageAccount) => {
    if (!requireAdmin()) return;
    let token = getAccountDriveToken(acct.id);
    if (!token) {
      const res = await connectDriveAccountPopup();
      token = res.accessToken;
      setAccountDriveToken(acct.id, acct.email, token);
    }
    const quota = await fetchDriveStorageQuota(token);
    await upsertStorageAccountDoc({
      ...acct,
      quotaTotalBytes: quota.limitBytes,
      quotaUsedBytes: quota.usageBytes,
      status: 'connected',
      updatedAt: new Date().toISOString(),
    });
    showToast(`Refreshed quota for ${acct.email}.`);
  };

  const handleSetDefaultStorageAccount = async (acct: StorageAccount) => {
    if (!requireAdmin()) return;
    await Promise.all(
      storageAccounts.map((a) => upsertStorageAccountDoc({ ...a, isDefault: a.id === acct.id }))
    );
    logActivity('storage', 'Set default Drive', acct.email);
    showToast(`${acct.email} set as default upload account.`);
  };

  const handleToggleStorageCategory = async (acct: StorageAccount, cat: StorageCategoryKey) => {
    if (!requireAdmin()) return;
    const set = new Set(acct.assignedCategories || []);
    if (set.has(cat)) set.delete(cat);
    else set.add(cat);
    await upsertStorageAccountDoc({ ...acct, assignedCategories: Array.from(set) });
  };

  const handleUpdateStorageFolder = async (acct: StorageAccount, folderName: string) => {
    if (!requireAdmin()) return;
    await upsertStorageAccountDoc({ ...acct, folderName });
    showToast(`Folder updated for ${acct.email}.`);
  };

  const handleDisconnectStorageAccount = (acct: StorageAccount) => {
    if (!requireAdmin()) return;
    setConfirmDialog({
      title: `Disconnect ${acct.email}?`,
      description: 'Existing uploaded files remain safe on Google Drive; this only removes the account from the storage hub.',
      confirmLabel: 'Disconnect',
      confirmTone: 'danger',
      onConfirm: async () => {
        clearAccountDriveToken(acct.id);
        await deleteStorageAccountDoc(acct.id);
        logActivity('storage', 'Disconnected Drive account', acct.email);
        showToast(`Disconnected ${acct.email}.`);
        setConfirmDialog(null);
      },
    });
  };

  // --- Push Notifications handlers ---
  const handleTogglePushSubscribe = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('This browser does not support desktop push notifications.');
      return;
    }
    let deviceId = '';
    try {
      deviceId = localStorage.getItem('ag251_push_device_id') || '';
      if (!deviceId) {
        deviceId = generateId('dev');
        localStorage.setItem('ag251_push_device_id', deviceId);
      }
    } catch {
      deviceId = generateId('dev');
    }

    if (pushEnabled) {
      setPushEnabled(false);
      try {
        localStorage.setItem('ag251_push_enabled', '0');
      } catch {
        // ignore
      }
      if (cloudSeededRef.current) {
        const nowIso = new Date().toISOString();
        void upsertPushDeviceDoc({
          id: deviceId,
          uid: authUser?.uid,
          permission: Notification.permission,
          enabled: false,
          userAgent: navigator.userAgent.slice(0, 120),
          subscribedAt: nowIso,
          lastSeenAt: nowIso,
        }).catch(() => {});
      }
      showToast('Push alerts disabled on this device.');
      return;
    }

    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    setPushPermission(perm);
    if (perm !== 'granted') {
      showToast('Please allow browser notifications to receive hub alerts.');
      return;
    }
    setPushEnabled(true);
    try {
      localStorage.setItem('ag251_push_enabled', '1');
    } catch {
      // ignore
    }
    if (cloudSeededRef.current) {
      const nowIso = new Date().toISOString();
      void upsertPushDeviceDoc({
        id: deviceId,
        uid: authUser?.uid,
        permission: perm,
        enabled: true,
        userAgent: navigator.userAgent.slice(0, 120),
        subscribedAt: nowIso,
        lastSeenAt: nowIso,
      }).catch(() => {});
    }
    showToast('Push alerts enabled on this device!');
  };

  const handleSendPushBroadcast = async (title: string, message: string, linkHash?: string) => {
    if (!requireAdmin()) return;
    await createPushNotificationDoc({
      id: generateId('ntf'),
      title,
      message,
      linkHash,
      sentBy: authUser?.displayName || 'Admin',
      sentAt: new Date().toISOString(),
    });
    logActivity('notification', 'Sent broadcast alert', title, message.slice(0, 100));
    showToast('Broadcast alert sent to subscribed devices.');
  };

  const handleDeletePushNotification = async (id: string) => {
    if (!requireAdmin()) return;
    await deletePushNotificationDoc(id);
    showToast('Alert removed from history.');
  };

  // --- Centralized Trash & Recovery handlers ---
  const handleRestoreSelectedTrash = async (entries: Array<{ kind: 'notice' | 'resource' | 'hubItem' | 'page'; id: string }>) => {
    if (!requireAdmin()) return;
    for (const e of entries) {
      if (e.kind === 'notice') handleRestoreTrashedNotice(e.id);
      else if (e.kind === 'resource') handleRestoreTrashedResource(e.id);
      else if (e.kind === 'hubItem') {
        const it = hubItems.find((x) => x.id === e.id);
        if (it) {
          const restored: HubItem = { ...it, deleted: false, deletedAt: undefined, deletedByUid: undefined, deletedByName: undefined };
          setHubItems((prev) => prev.map((x) => (x.id === it.id ? restored : x)));
          if (cloudSeededRef.current) await upsertHubItemDoc(restored).catch(() => {});
        }
      } else if (e.kind === 'page') {
        const p = state.pages.find((x) => x.id === e.id);
        if (p) handleUpsertPage({ ...p, published: true, updatedAt: new Date().toISOString() });
      }
    }
    logActivity('trash', 'Restored items', `${entries.length} item${entries.length === 1 ? '' : 's'}`);
    showToast(`Restored ${entries.length} item${entries.length === 1 ? '' : 's'}.`);
  };

  const executePermanentDeleteTrash = async (entries: Array<{ kind: 'notice' | 'resource' | 'hubItem' | 'page'; id: string }>) => {
    setConfirmBusy(true);
    try {
      let skippedSharedDrive = 0;
      for (const e of entries) {
        if (e.kind === 'notice') {
          const target = state.notices.find((n) => n.id === e.id);
          const driveIds = (target?.attachments || []).map((a) => a.driveFileId).filter((fid): fid is string => Boolean(fid));
          const safeDriveIds = driveIds.filter(
            (fid) => countActiveDriveReferences(fid, state.resources, hubItems, state.notices, { type: 'notice', id: e.id }) === 0
          );
          skippedSharedDrive += driveIds.length - safeDriveIds.length;
          setState((prev) => ({ ...prev, notices: prev.notices.filter((n) => n.id !== e.id) }));
          if (cloudSeededRef.current) await deleteNoticeDoc(e.id).catch(() => {});
          const token = getDriveAccessToken();
          if (token && safeDriveIds.length > 0) {
            await Promise.allSettled(safeDriveIds.map((fid) => deleteFileFromDrive(token, fid)));
          }
        } else if (e.kind === 'resource') {
          const target = state.resources.find((r) => r.id === e.id);
          const canDelDrive =
            target?.driveFileId &&
            countActiveDriveReferences(target.driveFileId, state.resources, hubItems, state.notices, { type: 'resource', id: e.id }) === 0;
          if (target?.driveFileId && !canDelDrive) skippedSharedDrive += 1;
          setState((prev) => ({ ...prev, resources: prev.resources.filter((r) => r.id !== e.id) }));
          if (cloudSeededRef.current) await deleteResourceDoc(e.id).catch(() => {});
          const token = getDriveAccessToken();
          if (token && target?.driveFileId && canDelDrive) {
            await deleteFileFromDrive(token, target.driveFileId).catch(() => {});
          }
        } else if (e.kind === 'hubItem') {
          const target = hubItems.find((it) => it.id === e.id);
          const canDelDrive =
            target?.driveFileId &&
            countActiveDriveReferences(target.driveFileId, state.resources, hubItems, state.notices, { type: 'hubItem', id: e.id }) === 0;
          if (target?.driveFileId && !canDelDrive) skippedSharedDrive += 1;
          setHubItems((prev) => prev.filter((x) => x.id !== e.id));
          if (cloudSeededRef.current) await deleteHubItemDoc(e.id).catch(() => {});
          const token = getDriveAccessToken();
          if (token && target?.driveFileId && canDelDrive) {
            await deleteFileFromDrive(token, target.driveFileId).catch(() => {});
          }
        } else if (e.kind === 'page') {
          setState((prev) => ({ ...prev, pages: prev.pages.filter((p) => p.id !== e.id) }));
          if (cloudSeededRef.current) await deletePageDoc(e.id).catch(() => {});
        }
      }
      logActivity('trash', 'Permanently deleted items', `${entries.length} item${entries.length === 1 ? '' : 's'}`);
      showToast(
        skippedSharedDrive > 0
          ? `Deleted ${entries.length} items (kept ${skippedSharedDrive} shared Drive file${skippedSharedDrive === 1 ? '' : 's'} still in use).`
          : `Permanently deleted ${entries.length} item${entries.length === 1 ? '' : 's'}.`
      );
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleDeleteSelectedTrashPermanently = (entries: Array<{ kind: 'notice' | 'resource' | 'hubItem' | 'page'; id: string }>) => {
    if (!requireAdmin() || entries.length === 0) return;
    setConfirmDialog({
      title: `Permanently Delete ${entries.length} Item${entries.length === 1 ? '' : 's'}?`,
      description: 'This cannot be undone. Drive files are deleted only if no active records still reference them.',
      confirmLabel: 'Delete Permanently',
      confirmTone: 'danger',
      onConfirm: async () => {
        await executePermanentDeleteTrash(entries);
        setConfirmDialog(null);
      },
    });
  };

  const handleEmptyTrash = () => {
    const entries: Array<{ kind: 'notice' | 'resource' | 'hubItem' | 'page'; id: string }> = [
      ...state.notices.filter((n) => n.deleted).map((n) => ({ kind: 'notice' as const, id: n.id })),
      ...state.resources.filter((r) => r.deleted).map((r) => ({ kind: 'resource' as const, id: r.id })),
      ...hubItems.filter((it) => it.deleted).map((it) => ({ kind: 'hubItem' as const, id: it.id })),
      ...(state.pages || []).filter((p) => !p.published).map((p) => ({ kind: 'page' as const, id: p.id })),
    ];
    handleDeleteSelectedTrashPermanently(entries);
  };

  // Auto-purge expired trash items once per Admin session
  useEffect(() => {
    if (!isRealAdmin || !cloudSeeded || autoPurgedRef.current) return;
    const days = state.settings.trashRetentionDays ?? 30;
    const cutoffMs = Date.now() - days * 86_400_000;
    const expired: Array<{ kind: 'notice' | 'resource' | 'hubItem' | 'page'; id: string }> = [];
    for (const n of state.notices) {
      if (n.deleted && n.deletedAt && new Date(n.deletedAt).getTime() < cutoffMs) {
        expired.push({ kind: 'notice', id: n.id });
      }
    }
    for (const r of state.resources) {
      if (r.deleted && r.deletedAt && new Date(r.deletedAt).getTime() < cutoffMs) {
        expired.push({ kind: 'resource', id: r.id });
      }
    }
    for (const it of hubItems) {
      if (it.deleted && it.deletedAt && new Date(it.deletedAt).getTime() < cutoffMs) {
        expired.push({ kind: 'hubItem', id: it.id });
      }
    }
    if (expired.length > 0) {
      autoPurgedRef.current = true;
      void executePermanentDeleteTrash(expired);
    }
  }, [isRealAdmin, cloudSeeded, state.settings.trashRetentionDays]);

  const toggleThemeMode = () => {
    const nextMode = themeMode === 'dark' ? 'light' : 'dark';
    handleUpdateSettings({ themeMode: nextMode });
    const styleLabel = UI_STYLE_OPTIONS.find((opt) => opt.id === uiStyle)?.shortLabel || 'Material 3';
    showToast(`Switched to ${nextMode === 'dark' ? 'AMOLED Dark' : 'Light'} ${styleLabel}.`);
  };

  return (
    <div className="relative min-h-screen text-[var(--hub-text)]">
      {/* Ambient Liquid Glass gradient mesh refracted behind docks and cards (hidden in pure AMOLED dark mode) */}
      {themeMode !== 'dark' && (
        <div className="liquid-mesh-bg" aria-hidden="true">
          <div className="liquid-orb liquid-orb-blue" />
          <div className="liquid-orb liquid-orb-mint" />
          <div className="liquid-orb liquid-orb-iris" />
          <div className="liquid-orb liquid-orb-amber" />
        </div>
      )}

      <div className="relative z-10 min-h-screen flex min-[821px]:gap-3 min-[821px]:p-2.5">
        {/* --- DESKTOP SIDEBAR (>820px) --- */}
        <aside className="hidden min-[821px]:flex flex-col w-[228px] shrink-0 glass-dock rounded-[14px] sticky top-2.5 h-[calc(100vh-20px)] z-30 overflow-hidden">
          {/* Brand Heading Logo */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="cursor-pointer flex items-center justify-center pt-4 pb-3 px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--hub-accent)]/40"
          >
            <BrandLockup logoUrl={state.settings.logoUrl} variant="sidebar" />
          </button>

          {/* Grouped nav items with gliding active capsule */}
          <nav ref={sideNavRef} aria-label="Main navigation" className="relative flex-1 flex flex-col px-2.5 mt-0.5 overflow-y-auto no-scrollbar">
            {/* Gliding active pill */}
            <span
              aria-hidden="true"
              className="hub-glide glass-active-pill absolute left-2.5 right-2.5 top-0 rounded-[10px] pointer-events-none z-0"
              style={{
                transform: `translateY(${sideBar.top}px)`,
                height: `${sideBar.height}px`,
                opacity: sideBar.visible ? 1 : 0,
              }}
            />

            <div className="relative z-10 flex flex-col gap-0.5">
              {NAV_GROUPS.map((grp) => {
                const groupItems = PRIMARY_NAV.filter((it) => it.group === grp.id);
                return (
                  <div key={grp.id} className={grp.label ? 'mt-2.5 pt-2 border-t border-[var(--hub-border-subtle)] flex flex-col gap-0.5' : 'flex flex-col gap-0.5'}>
                    {grp.label && (
                      <div className="px-3 pb-1 text-[0.625rem] font-bold uppercase tracking-[0.08em] text-[var(--hub-text-subtle)] select-none">
                        {grp.label}
                      </div>
                    )}
                    {groupItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          ref={(el) => {
                            sideBtnRefs.current[item.id] = el;
                          }}
                          onClick={(e) => {
                            triggerRipple(e);
                            navigate(item.id);
                          }}
                          aria-current={isActive ? 'page' : undefined}
                          className={`m3-ripple-host cursor-pointer flex items-center gap-2.5 px-3 py-1.5 rounded-[10px] text-[0.8438rem] transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hub-accent)]/40 ${
                            isActive
                              ? 'font-bold text-[var(--hub-accent)]'
                              : 'font-medium text-[var(--hub-text)]/82 hover:bg-[var(--hub-hover-tint)] hover:text-[var(--hub-text)]'
                          }`}
                        >
                          <Icon
                            className="w-[17px] h-[17px] shrink-0"
                            strokeWidth={isActive ? 2.3 : 1.85}
                            fill={isActive && item.id === 'home' ? 'currentColor' : 'none'}
                          />
                          <span className="truncate whitespace-nowrap">{item.label}</span>
                          {item.id === 'notices' && activeNotices.some((n) => n.expiresAt) && (
                            <span
                              className="ml-auto w-1.5 h-1.5 rounded-full bg-[var(--hub-amber)]"
                              aria-label="Has timed notice"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}

              {/* Custom Pages shown in Sidebar */}
              {(state.pages || [])
                .filter((p) => p.showInNav && (p.published || isRealAdmin))
                .slice()
                .sort((a, b) => a.order - b.order)
                .map((p) => {
                  const key = `page:${p.slug}`;
                  const isActive = activeTab === 'page' && selectedPageSlug === p.slug;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      ref={(el) => {
                        sideBtnRefs.current[key] = el;
                      }}
                      onClick={(e) => {
                        triggerRipple(e);
                        navigate('page', null, p.slug);
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className={`m3-ripple-host cursor-pointer flex items-center gap-3 px-3.5 py-2.5 rounded-[16px] text-[0.9063rem] transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hub-accent)]/40 ${
                        isActive
                          ? 'font-bold text-[var(--hub-accent)]'
                          : 'font-medium text-[var(--hub-text)]/80 hover:bg-[var(--hub-hover-tint)] hover:text-[var(--hub-text)]'
                      }`}
                    >
                      <PageNavIcon
                        iconKey={p.iconKey}
                        className="w-[19px] h-[19px] shrink-0"
                        strokeWidth={isActive ? 2.3 : 1.85}
                      />
                      <span className="truncate whitespace-nowrap">{p.title}</span>
                    </button>
                  );
                })}
            </div>

            {/* Bottom links */}
            <div className="relative z-10 mt-auto pt-3 pb-4 border-t border-[var(--hub-border)] flex flex-col gap-1">
              {isRealAdmin && (
                <div className="mb-1 pb-1.5 border-b border-[var(--hub-border-subtle)] flex flex-col gap-0.5">
                  <div className="px-3 pb-0.5 text-[0.625rem] font-bold uppercase tracking-[0.08em] text-[var(--hub-text-subtle)] select-none">
                    Admin Tools
                  </div>
                  {(
                    [
                      { id: 'storage' as const, label: 'Storage & Drive', icon: HardDrive, badge: storageAccounts.length > 0 ? storageAccounts.length : 0 },
                      { id: 'activity' as const, label: 'Activity Log', icon: Activity, badge: 0 },
                      { id: 'notifications' as const, label: 'Push Alerts', icon: Bell, badge: pushDeviceCount },
                      { id: 'trash' as const, label: 'Trash & Recovery', icon: Trash2, badge: totalTrashCount, danger: true },
                    ]
                  ).map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={(e) => {
                          triggerRipple(e);
                          navigate(item.id);
                        }}
                        aria-current={isActive ? 'page' : undefined}
                        className={`m3-ripple-host cursor-pointer flex items-center gap-2.5 px-3 py-1.5 rounded-[10px] text-[0.8125rem] transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hub-accent)]/40 ${
                          isActive
                            ? 'font-bold text-[var(--hub-accent)] bg-[var(--hub-accent-soft)]'
                            : 'font-medium text-[var(--hub-text)]/82 hover:bg-[var(--hub-hover-tint)] hover:text-[var(--hub-text)]'
                        }`}
                      >
                        <Icon
                          className={`w-[16px] h-[16px] shrink-0 ${item.danger ? 'text-[var(--hub-red)]' : ''}`}
                          strokeWidth={isActive ? 2.3 : 1.85}
                        />
                        <span className="truncate whitespace-nowrap">{item.label}</span>
                        {item.badge > 0 && (
                          <span
                            className={`ml-auto px-1.5 py-0.5 rounded-full text-[0.65rem] font-bold tabular-nums ${
                              item.danger
                                ? 'bg-[var(--hub-red-soft)] text-[var(--hub-red)]'
                                : 'bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)]'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
              {SECONDARY_NAV.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    ref={(el) => {
                      sideBtnRefs.current[item.id] = el;
                    }}
                    onClick={(e) => {
                      triggerRipple(e);
                      navigate(item.id);
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`m3-ripple-host cursor-pointer flex items-center gap-3 px-3.5 py-2.5 rounded-[16px] text-[0.9063rem] transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hub-accent)]/40 ${
                      isActive
                        ? 'font-bold text-[var(--hub-accent)]'
                        : 'font-medium text-[var(--hub-text)]/80 hover:bg-[var(--hub-hover-tint)] hover:text-[var(--hub-text)]'
                    }`}
                  >
                    <Icon className="w-[19px] h-[19px] shrink-0" strokeWidth={isActive ? 2.2 : 1.85} />
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </aside>

        {/* --- MAIN CONTENT COLUMN --- */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Sticky Top Bar (crisp, less roundish) */}
          <header className="sticky top-0 min-[821px]:top-2.5 z-20 px-2.5 pt-2 min-[821px]:p-0">
            <div className="glass-dock rounded-[10px] px-2.5 sm:px-3.5 h-[52px] flex items-center justify-between gap-1.5 sm:gap-2.5">
              {/* Mobile Logo */}
              <button
                type="button"
                onClick={() => navigate('home')}
                className="min-[821px]:hidden flex items-center shrink-0 cursor-pointer min-w-0"
              >
                <BrandLockup logoUrl={state.settings.logoUrl} variant="mobile" />
              </button>

              {/* Wide Search Bar (Desktop) */}
              <div ref={searchWrapRef} className="hidden min-[821px]:block relative flex-1 max-w-[580px]">
                <div className="relative flex items-center">
                  <Search className="w-4 h-4 text-[var(--hub-text-muted)] absolute left-3.5 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSearchFocused(true);
                    }}
                    aria-label="Search courses, notices, resources, tips, and links"
                    placeholder="Search anything... (courses, notices, links)"
                    className="glass-input w-full h-[36px] pl-10 pr-8 rounded-[10px] text-[0.8438rem]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setSearchQuery('')}
                      className="cursor-pointer absolute right-3 p-1 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-hover-tint)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Live cross-entity search dropdown */}
                {searchFocused && searchQuery.trim() && (
                  <div className="glass-popover absolute left-0 right-0 mt-2.5 rounded-[22px] max-h-[420px] overflow-y-auto p-2 z-40 hub-modal-anim">
                  {searchResults.total === 0 ? (
                    <p className="py-6 text-center text-[0.8438rem] text-[var(--hub-text-muted)]">
                      No matches found for "{searchQuery}".
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {searchResults.courses.length > 0 && (
                        <div>
                          <div className="px-3 py-1 text-[0.6875rem] font-bold uppercase tracking-wider text-[var(--hub-text-muted)]">
                            Courses
                          </div>
                          {searchResults.courses.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                setActiveTab('courses');
                                setSelectedCourseId(c.id);
                                setSearchFocused(false);
                              }}
                              className="cursor-pointer w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--hub-hover-tint)] flex items-center justify-between gap-2"
                            >
                              <span className="text-[0.875rem] font-semibold text-[var(--hub-text)] truncate">
                                {c.name}
                              </span>
                              <span className="text-[0.75rem] text-[var(--hub-text-muted)] tabular-nums shrink-0">
                                {c.code}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {searchResults.notices.length > 0 && (
                        <div>
                          <div className="px-3 py-1 text-[0.6875rem] font-bold uppercase tracking-wider text-[var(--hub-text-muted)]">
                            Notices
                          </div>
                          {searchResults.notices.slice(0, 4).map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                setDetailTarget({ type: 'notice', item: n });
                                setSearchFocused(false);
                              }}
                              className="cursor-pointer w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--hub-hover-tint)] flex items-center justify-between gap-2"
                            >
                              <span className="text-[0.875rem] font-semibold text-[var(--hub-text)] truncate">
                                {n.title}
                              </span>
                              <span className="text-[0.7188rem] text-[var(--hub-text-muted)] shrink-0">
                                {n.archived ? 'History' : n.badgeLabel}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {searchResults.resources.length > 0 && (
                        <div>
                          <div className="px-3 py-1 text-[0.6875rem] font-bold uppercase tracking-wider text-[var(--hub-text-muted)]">
                            Resources
                          </div>
                          {searchResults.resources.slice(0, 4).map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => {
                                setDetailTarget({ type: 'resource', item: r });
                                setSearchFocused(false);
                              }}
                              className="cursor-pointer w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--hub-hover-tint)] flex items-center justify-between gap-2"
                            >
                              <span className="text-[0.875rem] font-semibold text-[var(--hub-text)] truncate">
                                {r.title}
                              </span>
                              <span className="text-[0.7188rem] text-[var(--hub-text-muted)] shrink-0">
                                {r.fileType}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {searchResults.tips.length > 0 && (
                        <div>
                          <div className="px-3 py-1 text-[0.6875rem] font-bold uppercase tracking-wider text-[var(--hub-text-muted)]">
                            Tips & Guides
                          </div>
                          {searchResults.tips.slice(0, 3).map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setDetailTarget({ type: 'tip', item: t });
                                setSearchFocused(false);
                              }}
                              className="cursor-pointer w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--hub-hover-tint)] block"
                            >
                              <div className="text-[0.875rem] font-semibold text-[var(--hub-text)] truncate">
                                {t.title}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}

                      {searchResults.links.length > 0 && (
                        <div>
                          <div className="px-3 py-1 text-[0.6875rem] font-bold uppercase tracking-wider text-[var(--hub-text-muted)]">
                            Useful Links
                          </div>
                          {searchResults.links.slice(0, 4).map((l) => (
                            <a
                              key={l.id}
                              href={l.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setSearchFocused(false)}
                              className="w-full px-3 py-2 rounded-xl hover:bg-[var(--hub-hover-tint)] flex items-center justify-between gap-2"
                            >
                              <span className="text-[0.875rem] font-semibold text-[var(--hub-text)] truncate">
                                {l.name}
                              </span>
                              <ExternalLink className="w-3.5 h-3.5 text-[var(--hub-accent)] shrink-0" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Top Bar Controls */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {/* Mobile expandable search button */}
              <RippleButton
                aria-label="Toggle search"
                onClick={() => setMobileSearchOpen((o) => !o)}
                className="min-[821px]:hidden w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)]"
              >
                {mobileSearchOpen ? <X className="w-4 h-4 sm:w-4.5 sm:h-4.5" /> : <Search className="w-4 h-4 sm:w-4.5 sm:h-4.5" />}
              </RippleButton>

              {/* Current Semester Pill */}
              <RippleButton
                onClick={() => navigate('courses')}
                title="Switch semester"
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] font-semibold text-[var(--hub-text)] hover:border-[var(--hub-accent)]/40 hover:text-[var(--hub-accent)] transition-colors whitespace-nowrap shrink-0"
              >
                <Calendar className="w-3.5 h-3.5 text-[var(--hub-accent)]" />
                <span>{currentSemester?.name}</span>
              </RippleButton>

              {/* Light / Dark Mode Toggle */}
              <RippleButton
                aria-label={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                title={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                onClick={toggleThemeMode}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] hover:text-[var(--hub-accent)] hover:border-[var(--hub-accent)]/35 transition-colors shrink-0"
              >
                {themeMode === 'dark' ? (
                  <Sun className="w-[16px] h-[16px] sm:w-[18px] sm:h-[18px] text-[var(--hub-amber)]" strokeWidth={2.1} />
                ) : (
                  <Moon className="w-[16px] h-[16px] sm:w-[18px] sm:h-[18px]" strokeWidth={1.95} />
                )}
              </RippleButton>

              {/* UI & Text Size Quick Sliders ("Aa") */}
              <div ref={textSizeWrapRef} className="relative">
                <RippleButton
                  aria-label={`Display scale: UI ${uiScale}%, Text ${textScale}%`}
                  aria-expanded={textSizeMenuOpen}
                  title="UI & Text size sliders"
                  onClick={() => {
                    setTextSizeMenuOpen((o) => !o);
                    setAvatarMenuOpen(false);
                  }}
                  className={`h-8 sm:h-9 px-1.5 sm:px-2.5 rounded-full flex items-center justify-center gap-0.5 sm:gap-1 text-[0.8125rem] sm:text-[0.8438rem] font-bold tracking-tight transition-colors whitespace-nowrap shrink-0 border ${
                    textScale !== 100 || uiScale !== 100
                      ? 'bg-[var(--hub-accent-soft)] border-[var(--hub-accent)]/30 text-[var(--hub-accent)]'
                      : 'border-transparent text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)]'
                  }`}
                >
                  <span>Aa</span>
                  {textScale !== 100 && (
                    <span className="text-[0.6875rem] font-bold tabular-nums">
                      {textScale}%
                    </span>
                  )}
                </RippleButton>

                {textSizeMenuOpen && (
                  <div
                    role="dialog"
                    aria-label="UI and text size sliders"
                    className="glass-popover absolute right-0 mt-2.5 w-[310px] rounded-[22px] p-4 z-40 hub-modal-anim space-y-4"
                  >
                    {/* UI Scale Slider */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[0.8438rem] font-bold text-[var(--hub-text)]">UI Size</span>
                        <span className="text-[0.75rem] font-bold text-[var(--hub-accent)] tabular-nums">
                          {uiScale}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={70}
                        max={125}
                        step={5}
                        value={uiScale}
                        aria-label="UI scale slider"
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          handleUpdateSettings({ uiScale: next });
                        }}
                        className="w-full accent-[var(--hub-accent)] cursor-pointer"
                      />
                      <div className="flex justify-between text-[0.6875rem] text-[var(--hub-text-muted)] tabular-nums mt-0.5">
                        <span>70%</span>
                        <span>100%</span>
                        <span>125%</span>
                      </div>
                    </div>

                    {/* Text Size Slider */}
                    <div className="pt-2 border-t border-[var(--hub-border-subtle)]">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[0.8438rem] font-bold text-[var(--hub-text)]">Text Size</span>
                        <span className="text-[0.75rem] font-bold text-[var(--hub-accent)] tabular-nums">
                          {textScale}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={80}
                        max={140}
                        step={5}
                        value={textScale}
                        aria-label="Text size slider"
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          setTextScale(next);
                          handleUpdateSettings({ textScale: next });
                        }}
                        className="w-full accent-[var(--hub-accent)] cursor-pointer"
                      />
                      <div className="flex justify-between text-[0.6875rem] text-[var(--hub-text-muted)] tabular-nums mt-0.5">
                        <span>80%</span>
                        <span>100%</span>
                        <span>140%</span>
                      </div>
                    </div>

                    {/* Quick Text Presets */}
                    <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Text size presets">
                      {FONT_SIZE_PRESETS.map((preset) => {
                        const pct = Math.round(preset.scale * 100);
                        const isSelected = textScale === pct;
                        return (
                          <RippleButton
                            key={preset.id}
                            aria-pressed={isSelected}
                            onClick={() => {
                              setFontSizePreset(preset.id);
                              setTextScale(pct);
                              handleUpdateSettings({ textScale: pct });
                            }}
                            className={`px-2.5 py-1.5 rounded-xl text-[0.75rem] font-semibold flex items-center justify-between gap-1 transition-colors border whitespace-nowrap ${
                              isSelected
                                ? 'bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] border-[var(--hub-accent)]/40'
                                : 'bg-[var(--hub-surface-soft)] text-[var(--hub-text)] border-[var(--hub-border-subtle)] hover:bg-[var(--hub-hover-tint)]'
                            }`}
                          >
                            <span>{preset.label}</span>
                            <span className="text-[0.6875rem] opacity-75 tabular-nums">{pct}%</span>
                          </RippleButton>
                        );
                      })}
                    </div>

                    {(textScale !== 100 || uiScale !== 100) && (
                      <button
                        type="button"
                        onClick={() => {
                          setFontSizePreset('default');
                          setTextScale(100);
                          handleUpdateSettings({ uiScale: 100, textScale: 100 });
                          showToast('Reset UI & Text size to 100%.');
                        }}
                        className="cursor-pointer w-full py-1.5 rounded-xl text-[0.75rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-hover-tint)] hover:text-[var(--hub-text)] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset both to 100%</span>
                      </button>
                    )}
                    <p className="text-[0.6875rem] text-[var(--hub-text-muted)] text-center pt-1 border-t border-[var(--hub-border-subtle)]">
                      {isRealAdmin
                        ? 'Admin: saves globally for all users.'
                        : 'Saved in this browser only.'}
                    </p>
                  </div>
                )}
              </div>

              {/* Notification Bell with Unread / Pending Dot */}
              <RippleButton
                aria-label={
                  pendingReviewsCount > 0
                    ? `Notifications, ${pendingReviewsCount} pending review`
                    : 'Notifications'
                }
                onClick={() => setReviewOpen(true)}
                className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)] transition-colors shrink-0"
              >
                <Bell className="w-[18px] h-[18px] sm:w-[20px] sm:h-[20px]" strokeWidth={1.9} />
                {pendingReviewsCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[var(--hub-red)] ring-2 ring-[var(--hub-bg)]"
                  />
                )}
              </RippleButton>

              {/* Circular Avatar ("M") + Admin/Student Switch Menu */}
              <div ref={avatarWrapRef} className="relative shrink-0">
                <RippleButton
                  aria-label="Account and view mode menu"
                  aria-expanded={avatarMenuOpen}
                  onClick={() => {
                    setAvatarMenuOpen((o) => !o);
                    setTextSizeMenuOpen(false);
                  }}
                  style={{
                    backgroundColor: 'var(--hub-accent)',
                    boxShadow: '0 6px 16px -4px rgba(0, 122, 255, 0.45), inset 0 1px 0 rgba(255,255,255,0.45)',
                  }}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full text-white font-bold text-[0.8438rem] sm:text-[0.9063rem] flex items-center justify-center hover:brightness-105 transition"
                >
                  {state.settings.avatarInitial || 'M'}
                </RippleButton>

                {avatarMenuOpen && (
                  <div className="glass-popover absolute right-0 mt-2.5 w-[276px] rounded-[22px] p-2 z-40 hub-modal-anim">
                    <div className="px-3 py-2.5 border-b border-[var(--hub-border)]">
                      <div className="text-[0.875rem] font-bold text-[var(--hub-text)] truncate">
                        {isRealAdmin
                          ? previewAsStudent
                            ? 'Admin (Student Preview)'
                            : 'Admin Signed In'
                          : authUser
                            ? authUser.displayName || 'Student Account'
                            : 'Visitor Mode'}
                      </div>
                      <div className="text-[0.75rem] text-[var(--hub-text-muted)] truncate">
                        {authUser
                          ? authUser.email
                          : 'Sign in for live notices & Drive uploads'}
                      </div>
                    </div>

                    {/* Session-Only Text Size Strip inside Avatar Menu */}
                    <div className="px-2.5 py-2.5 border-b border-[var(--hub-border)]">
                      <div className="flex items-center justify-between mb-1.5 px-0.5">
                        <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
                          Text Size
                        </span>
                        <span className="text-[0.6875rem] text-[var(--hub-text-muted)] tabular-nums">
                          {activeFontPreset.label} · {activeFontPreset.percentLabel}
                        </span>
                      </div>
                      <div
                        className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border-subtle)]"
                        role="group"
                        aria-label="Text size presets in menu"
                      >
                        {FONT_SIZE_PRESETS.map((preset) => {
                          const isSelected = fontSizePreset === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              aria-label={`${preset.label} (${preset.percentLabel})`}
                              aria-pressed={isSelected}
                              onClick={() => {
                                setFontSizePreset(preset.id);
                                showToast(
                                  preset.id === 'default'
                                    ? 'Text size reset to Default (100%)'
                                    : `Text size: ${preset.label} (${preset.percentLabel}, session only)`
                                );
                              }}
                              className={`cursor-pointer py-1.5 rounded-lg text-[0.75rem] font-bold transition-all whitespace-nowrap ${
                                isSelected
                                  ? 'glass-active-pill text-[var(--hub-accent)]'
                                  : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                              }`}
                            >
                              {preset.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="py-1.5 flex flex-col gap-0.5">
                      <button
                        type="button"
                        onClick={toggleThemeMode}
                        className="cursor-pointer w-full text-left px-3 py-2.5 rounded-xl text-[0.8438rem] font-medium text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)] flex items-center justify-between gap-2.5"
                      >
                        <span className="flex items-center gap-2.5">
                          {themeMode === 'dark' ? (
                            <Sun className="w-4 h-4 text-[var(--hub-amber)]" />
                          ) : (
                            <Moon className="w-4 h-4 text-[var(--hub-accent)]" />
                          )}
                          <span>
                            {themeMode === 'dark' ? 'Light' : 'Dark'}{' '}
                            {UI_STYLE_OPTIONS.find((opt) => opt.id === uiStyle)?.shortLabel || 'Material 3'}
                          </span>
                        </span>
                      </button>

                      {!authUser ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAvatarMenuOpen(false);
                            void handleSignIn();
                          }}
                          className="cursor-pointer w-full text-left px-3 py-2.5 rounded-xl text-[0.8438rem] font-semibold text-[var(--hub-accent)] hover:bg-[var(--hub-hover-tint)] flex items-center gap-2.5"
                        >
                          <LogIn className="w-4 h-4" />
                          <span>Sign in with Google (Admin & Students)</span>
                        </button>
                      ) : (
                        <>
                          {isRealAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewAsStudent((p) => {
                                  const next = !p;
                                  showToast(
                                    next
                                      ? 'Previewing Student View (UI only).'
                                      : 'Back to Admin Edit View.'
                                  );
                                  return next;
                                });
                                setAvatarMenuOpen(false);
                              }}
                              className="cursor-pointer w-full text-left px-3 py-2.5 rounded-xl text-[0.8438rem] font-semibold text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)] flex items-center gap-2.5"
                            >
                              {previewAsStudent ? (
                                <ShieldCheck className="w-4 h-4 text-[var(--hub-accent)]" />
                              ) : (
                                <UserCheck className="w-4 h-4 text-[var(--hub-green)]" />
                              )}
                              <span>
                                {previewAsStudent ? 'Exit Student Preview' : 'Preview Student View'}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleSignOut()}
                            className="cursor-pointer w-full text-left px-3 py-2.5 rounded-xl text-[0.8438rem] font-medium text-[var(--hub-red)] hover:bg-[var(--hub-hover-tint)] flex items-center gap-2.5"
                          >
                            <LogOut className="w-4 h-4" />
                            <span>Sign Out</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setAvatarMenuOpen(false);
                          setReviewOpen(true);
                        }}
                        className="cursor-pointer w-full text-left px-3 py-2.5 rounded-xl text-[0.8438rem] font-medium text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)] flex items-center justify-between gap-2"
                      >
                        <span className="flex items-center gap-2.5">
                          <Bell className="w-4 h-4 text-[var(--hub-amber)]" />
                          <span>Review Queue</span>
                        </span>
                        {pendingReviewsCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[0.6875rem] font-bold bg-[var(--hub-red-soft)] text-[var(--hub-red)] tabular-nums">
                            {pendingReviewsCount}
                          </span>
                        )}
                      </button>

                      {isRealAdmin && (
                        <button
                          type="button"
                          onClick={openTrashbox}
                          className="cursor-pointer w-full text-left px-3 py-2.5 rounded-xl text-[0.8438rem] font-medium text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)] flex items-center justify-between gap-2"
                        >
                          <span className="flex items-center gap-2.5">
                            <Trash2 className="w-4 h-4 text-[var(--hub-red)]" />
                            <span>Admin Trashbox</span>
                          </span>
                          {totalTrashCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-[0.6875rem] font-bold bg-[var(--hub-red-soft)] text-[var(--hub-red)] tabular-nums">
                              {totalTrashCount}
                            </span>
                          )}
                        </button>
                      )}

                      <div className="min-[821px]:hidden py-1 my-1 border-y border-[var(--hub-border-subtle)] grid grid-cols-2 gap-1">
                        {PRIMARY_NAV.filter((it) => !it.showOnMobile).map((it) => {
                          const Icon = it.icon;
                          return (
                            <button
                              key={it.id}
                              type="button"
                              onClick={() => navigate(it.id)}
                              className={`cursor-pointer text-left px-2.5 py-2 rounded-[8px] text-[0.75rem] font-semibold flex items-center gap-2 ${
                                activeTab === it.id
                                  ? 'bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]'
                                  : 'text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)]'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{it.mobileLabel}</span>
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setAvatarMenuOpen(false);
                          openContribute('resource');
                        }}
                        className="cursor-pointer w-full text-left px-3 py-2.5 rounded-xl text-[0.8438rem] font-medium text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)] flex items-center gap-2.5"
                      >
                        <PlusCircle className="w-4 h-4 text-[var(--hub-accent)]" />
                        <span>Submit Contribution</span>
                      </button>
                    </div>

                    <div className="pt-1.5 border-t border-[var(--hub-border)] flex flex-col gap-0.5">
                      <button
                        type="button"
                        onClick={() => navigate('settings')}
                        className="cursor-pointer w-full text-left px-3 py-2 rounded-xl text-[0.8438rem] font-medium text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)] flex items-center gap-2.5"
                      >
                        <Settings className="w-4 h-4 text-[var(--hub-text-muted)]" />
                        <span>{isRealAdmin ? 'Admin Studio & Settings' : 'Settings & Appearance'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('about')}
                        className="cursor-pointer w-full text-left px-3 py-2 rounded-xl text-[0.8438rem] font-medium text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)] flex items-center gap-2.5"
                      >
                        <Info className="w-4 h-4 text-[var(--hub-text-muted)]" />
                        <span>About</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Mobile Expandable Search Panel */}
          {mobileSearchOpen && (
            <div className="min-[821px]:hidden mt-2 glass-dock rounded-[20px] p-2.5 hub-modal-anim">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--hub-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search courses, notices, links..."
                  className="glass-input w-full h-10 pl-10 pr-4 rounded-full text-[0.875rem]"
                />
              </div>
              {searchQuery.trim() && (
                <div className="mt-2 glass-popover rounded-2xl max-h-[260px] overflow-y-auto p-2 space-y-1">
                  {searchResults.total === 0 ? (
                    <p className="py-4 text-center text-[0.8125rem] text-[var(--hub-text-muted)]">
                      No matches found.
                    </p>
                  ) : (
                    <>
                      {searchResults.courses.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setActiveTab('courses');
                            setSelectedCourseId(c.id);
                            setMobileSearchOpen(false);
                          }}
                          className="cursor-pointer w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--hub-hover-tint)] text-[0.8438rem] font-semibold text-[var(--hub-text)]"
                        >
                          Course: {c.name}
                        </button>
                      ))}
                      {searchResults.notices.slice(0, 3).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setDetailTarget({ type: 'notice', item: n });
                            setMobileSearchOpen(false);
                          }}
                          className="cursor-pointer w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--hub-hover-tint)] text-[0.8438rem] font-semibold text-[var(--hub-text)]"
                        >
                          Notice: {n.title}
                        </button>
                      ))}
                      {searchResults.resources.slice(0, 3).map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setDetailTarget({ type: 'resource', item: r });
                            setMobileSearchOpen(false);
                          }}
                          className="cursor-pointer w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--hub-hover-tint)] text-[0.8438rem] font-semibold text-[var(--hub-text)]"
                        >
                          File: {r.title}
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </header>

        {/* Main Workspace Viewport */}
        <main className="flex-1 px-3 min-[821px]:px-1 pt-3.5 pb-28 min-[821px]:pb-10 max-w-[1440px] w-full mx-auto">
          {isRealAdmin && !cloudSeeded && !cloudLoading && (
            <div className="mb-3.5 hub-card rounded-[20px] px-4 py-3 flex flex-wrap items-center justify-between gap-3 border border-[var(--hub-accent)]/30 bg-[var(--hub-accent-soft)]">
              <div className="flex items-center gap-2.5 text-[0.8438rem] text-[var(--hub-text)]">
                <CloudUpload className="w-4.5 h-4.5 text-[var(--hub-accent)] shrink-0" />
                <span>
                  <strong>Cloud database ready:</strong> click once to upload your sample courses, notices, and links so every edit saves live.
                </span>
              </div>
              <RippleButton
                disabled={initializingCloud}
                onClick={() => void handleInitializeCloud()}
                className="px-4 py-1.5 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)] whitespace-nowrap disabled:opacity-60"
              >
                {initializingCloud ? 'Initializing...' : 'Initialize Cloud Database'}
              </RippleButton>
            </div>
          )}
          <Suspense
            fallback={
              <div className="glass-card p-8 text-center text-[0.8125rem] font-medium text-[var(--hub-text-muted)]">
                Loading section...
              </div>
            }
          >
          <div key={activeTab} className="hub-view-enter">
          {activeTab === 'home' && (
            <HomeView
              role={state.role}
              settings={state.settings}
              themeMode={themeMode}
              courses={currentSemesterCourses}
              activeNotices={activeNotices}
              resources={currentSemesterResources}
              hubItems={hubItems}
              customPages={state.pages}
              homeLinks={homeLinks}
              tipsCount={state.tips.length}
              linksCount={state.links.length}
              totalTrashCount={totalTrashCount}
              chatMessageCount={chatMessages.length}
              recentlyViewed={recentlyViewed}
              onClearRecentlyViewed={handleClearRecentlyViewed}
              onOpenRecentHash={(hash) => {
                window.location.hash = hash;
              }}
              onNavigate={navigate}
              onOpenNotice={(item) => {
                trackRecentItem({
                  id: `notice:${item.id}`,
                  kind: 'notice',
                  title: item.title,
                  subtitle: item.badgeLabel,
                  routeHash: `#/notice/${encodeURIComponent(item.id)}`,
                });
                setDetailTarget({ type: 'notice', item });
              }}
              onOpenTrashbox={openTrashbox}
              onAddLink={() => navigate('links')}
              pinnedFeatureIds={pinnedFeatureIds}
              onTogglePinFeature={handleTogglePinFeature}
            />
          )}

          {activeTab === 'chat' && (
            <GroupChatView
              messages={chatMessages}
              typingUsers={chatTyping}
              nowMs={nowMs}
              authUser={
                authUser
                  ? {
                      uid: authUser.uid,
                      email: authUser.email,
                      displayName: authUser.displayName,
                      emailVerified: authUser.emailVerified,
                    }
                  : null
              }
              isAdmin={isRealAdmin}
              onSignIn={handleSignIn}
              onSendMessage={handleSendChatMessage}
              onToggleReaction={handleToggleChatReaction}
              onTogglePin={handleToggleChatPin}
              onDeleteMessage={handleDeleteChatMessage}
              onDeleteAllMessages={handleDeleteAllChatMessages}
              onTypingPing={handleChatTypingPing}
              onTypingStop={handleChatTypingStop}
            />
          )}

          {activeTab === 'storage' && (
            <StorageDashboardView
              isAdmin={isRealAdmin}
              notices={state.notices}
              resources={state.resources}
              hubItems={hubItems}
              storageAccounts={storageAccounts}
              fallbackLimitMb={state.settings.storageLimitMb ?? 15360}
              onConnectAccount={handleConnectStorageAccount}
              onRefreshAccountQuota={handleRefreshStorageQuota}
              onSetDefaultAccount={handleSetDefaultStorageAccount}
              onToggleCategoryAssignment={handleToggleStorageCategory}
              onUpdateAccountFolder={handleUpdateStorageFolder}
              onDisconnectAccount={handleDisconnectStorageAccount}
            />
          )}

          {activeTab === 'activity' && (
            <ActivityLogView
              isAdmin={isRealAdmin}
              logs={activityLogs}
              onlineUsers={onlineUsers}
              nowMs={nowMs}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationsView
              isAdmin={isRealAdmin}
              subscribed={pushEnabled}
              permissionStatus={pushPermission}
              deviceCount={pushDeviceCount}
              notifications={pushNotifications}
              onToggleSubscribe={handleTogglePushSubscribe}
              onSendBroadcast={handleSendPushBroadcast}
              onDeleteNotification={handleDeletePushNotification}
              onOpenHash={(hash) => {
                window.location.hash = hash;
              }}
            />
          )}

          {activeTab === 'trash' && (
            <TrashView
              isAdmin={isRealAdmin}
              notices={state.notices}
              resources={state.resources}
              hubItems={hubItems}
              pages={state.pages || []}
              retentionDays={state.settings.trashRetentionDays ?? 30}
              storageLimitMb={state.settings.storageLimitMb ?? 15360}
              onRestoreSelected={handleRestoreSelectedTrash}
              onDeleteSelectedPermanently={handleDeleteSelectedTrashPermanently}
              onEmptyTrash={handleEmptyTrash}
              onUpdateRetentionDays={(days) =>
                handleUpdateSettings({ trashRetentionDays: days }, true)
              }
            />
          )}

          {activeTab === 'notes' && (
            <CourseNotesView
              role={state.role}
              isRealAdmin={isRealAdmin}
              authUser={
                authUser
                  ? {
                      uid: authUser.uid,
                      email: authUser.email,
                      displayName: authUser.displayName,
                    }
                  : null
              }
              themeMode={themeMode}
              courses={currentSemesterCourses}
              items={hubItems}
              currentSemesterId={state.currentSemesterId}
              driveConnected={driveConnected}
              maxDriveFileMb={state.settings.maxDriveFileMb ?? DEFAULT_MAX_DRIVE_FILE_MB}
              studentUploadEndpoint={state.settings.studentUploadEndpoint || ''}
              onSignIn={handleSignIn}
              onConnectDrive={handleConnectDrive}
              onUploadDriveFile={handleUploadDriveAttachment}
              onCreateItem={async (item) => {
                await handleCreateHubItem(item);
              }}
              onDeleteItem={handleDeleteHubItem}
              onPreviewFile={setPreviewFile}
              onSwitchTab={(t) => navigate(t)}
              onDownloadItem={handleDownloadHubItem}
              onAddGlobalCourse={canEditTabs ? handleAddGlobalCourse : undefined}
              onDeleteCourse={isRealAdmin ? handleDeleteCourse : undefined}
              onReorderCourses={canEditTabs ? handleReorderCourses : undefined}
              customTabs={state.settings.customTabs?.noteCategories}
              onUpdateCustomTabs={canEditTabs ? (tabs) => handleUpdateCustomTabs('noteCategories', tabs) : undefined}
              folders={state.settings.customTabs?.folders_notes}
              onUpdateFolders={(tabs) => handleUpdateCustomTabs('folders_notes', tabs)}
              onUpdateItem={handleUpdateHubItem}
              onToast={showToast}
            />
          )}

          {activeTab === 'questions' && (
            <QuestionBankView
              role={state.role}
              isRealAdmin={isRealAdmin}
              authUser={
                authUser
                  ? {
                      uid: authUser.uid,
                      email: authUser.email,
                      displayName: authUser.displayName,
                    }
                  : null
              }
              themeMode={themeMode}
              courses={currentSemesterCourses}
              items={hubItems}
              currentSemesterId={state.currentSemesterId}
              driveConnected={driveConnected}
              maxDriveFileMb={state.settings.maxDriveFileMb ?? DEFAULT_MAX_DRIVE_FILE_MB}
              studentUploadEndpoint={state.settings.studentUploadEndpoint || ''}
              onSignIn={handleSignIn}
              onConnectDrive={handleConnectDrive}
              onUploadDriveFile={handleUploadDriveAttachment}
              onCreateItem={async (item) => {
                await handleCreateHubItem(item);
              }}
              onDeleteItem={handleDeleteHubItem}
              onPreviewFile={setPreviewFile}
              onSwitchTab={(t) => navigate(t)}
              onDownloadItem={handleDownloadHubItem}
              onAddGlobalCourse={canEditTabs ? handleAddGlobalCourse : undefined}
              onDeleteCourse={isRealAdmin ? handleDeleteCourse : undefined}
              onReorderCourses={canEditTabs ? handleReorderCourses : undefined}
              customTabs={state.settings.customTabs?.questionCategories}
              onUpdateCustomTabs={canEditTabs ? (tabs) => handleUpdateCustomTabs('questionCategories', tabs) : undefined}
              folders={state.settings.customTabs?.folders_questions}
              onUpdateFolders={(tabs) => handleUpdateCustomTabs('folders_questions', tabs)}
              onUpdateItem={handleUpdateHubItem}
              onToast={showToast}
            />
          )}

          {activeTab === 'recordings' && (
            <RecordingsView
              role={state.role}
              isRealAdmin={isRealAdmin}
              authUser={
                authUser
                  ? {
                      uid: authUser.uid,
                      email: authUser.email,
                      displayName: authUser.displayName,
                    }
                  : null
              }
              themeMode={themeMode}
              courses={currentSemesterCourses}
              items={hubItems}
              currentSemesterId={state.currentSemesterId}
              onCreateItem={async (item) => {
                await handleCreateHubItem(item);
              }}
              onDeleteItem={handleDeleteHubItem}
              onAddGlobalCourse={canEditTabs ? handleAddGlobalCourse : undefined}
              onDeleteCourse={isRealAdmin ? handleDeleteCourse : undefined}
              onReorderCourses={canEditTabs ? handleReorderCourses : undefined}
              customTabs={state.settings.customTabs?.recordingCategories}
              onUpdateCustomTabs={canEditTabs ? (tabs) => handleUpdateCustomTabs('recordingCategories', tabs) : undefined}
              folders={state.settings.customTabs?.folders_recordings}
              onUpdateFolders={(tabs) => handleUpdateCustomTabs('folders_recordings', tabs)}
              onUpdateItem={handleUpdateHubItem}
              onToast={showToast}
            />
          )}

          {activeTab === 'docbox' && (
            <DocBoxView
              role={state.role}
              isRealAdmin={isRealAdmin}
              authUser={
                authUser
                  ? {
                      uid: authUser.uid,
                      email: authUser.email,
                      displayName: authUser.displayName,
                    }
                  : null
              }
              items={hubItems}
              currentSemesterId={state.currentSemesterId}
              driveConnected={driveConnected}
              maxDriveFileMb={state.settings.maxDriveFileMb ?? DEFAULT_MAX_DRIVE_FILE_MB}
              studentUploadEndpoint={state.settings.studentUploadEndpoint || ''}
              onSignIn={handleSignIn}
              onConnectDrive={handleConnectDrive}
              onUploadDriveFile={handleUploadDriveAttachment}
              onCreateItem={handleCreateHubItem}
              onDeleteItem={handleDeleteHubItem}
              onDownloadItem={handleDownloadHubItem}
              onPreviewFile={setPreviewFile}
              folders={state.settings.customTabs?.folders_docbox}
              onUpdateFolders={(tabs) => handleUpdateCustomTabs('folders_docbox', tabs)}
              onUpdateItem={handleUpdateHubItem}
              onToast={showToast}
            />
          )}

          {activeTab === 'photos' && (
            <EventPhotosView
              role={state.role}
              isRealAdmin={isRealAdmin}
              authUser={
                authUser
                  ? {
                      uid: authUser.uid,
                      email: authUser.email,
                      displayName: authUser.displayName,
                    }
                  : null
              }
              items={hubItems}
              currentSemesterId={state.currentSemesterId}
              driveConnected={driveConnected}
              maxDriveFileMb={state.settings.maxDriveFileMb ?? DEFAULT_MAX_DRIVE_FILE_MB}
              onSignIn={handleSignIn}
              onConnectDrive={handleConnectDrive}
              onUploadDriveFile={handleUploadDriveAttachment}
              onCreateItem={handleCreateHubItem}
              onDeleteItem={handleDeleteHubItem}
              onDownloadItem={handleDownloadHubItem}
              folders={state.settings.customTabs?.folders_photos}
              onUpdateFolders={(tabs) => handleUpdateCustomTabs('folders_photos', tabs)}
              onUpdateItem={handleUpdateHubItem}
              onToast={showToast}
            />
          )}

          {activeTab === 'teachers' && (
            <TeachersView
              role={state.role}
              themeMode={themeMode}
              authUser={
                authUser
                  ? {
                      uid: authUser.uid,
                      email: authUser.email,
                      displayName: authUser.displayName,
                    }
                  : null
              }
              currentSemesterId={state.currentSemesterId}
              courses={state.courses}
              items={hubItems}
              onCreateItem={async (item) => {
                await handleCreateHubItem(item);
              }}
              onUpdateItem={handleUpdateHubItem}
              onDeleteItem={handleDeleteHubItem}
              onSignIn={handleSignIn}
              onToast={showToast}
            />
          )}

          {activeTab === 'tools' && <ToolsView />}

          {activeTab === 'courses' && (
            <CoursesView
              role={state.role}
              themeMode={themeMode}
              semesters={state.semesters}
              currentSemesterId={state.currentSemesterId}
              courses={state.courses}
              notices={nonDeletedNotices}
              resources={nonDeletedResources}
              tips={state.tips}
              links={state.links}
              teachers={hubItems.filter((i) => !i.deleted && i.kind === 'teacher')}
              nowMs={nowMs}
              selectedCourseId={selectedCourseId}
              onSelectCourse={handleSelectCourse}
              driveConnected={driveConnected}
              maxDriveFileMb={state.settings.maxDriveFileMb ?? DEFAULT_MAX_DRIVE_FILE_MB}
              allowStudentContributions={state.settings.allowStudentContributions !== false}
              onConnectDrive={handleConnectDrive}
              onUploadDriveFile={handleUploadDriveFile}
              onSwitchSemester={(id) => {
                setState((prev) => ({ ...prev, currentSemesterId: id }));
                handleSelectCourse(null);
              }}
              onCreateSemester={handleCreateSemester}
              onCreateCourse={handleCreateCourse}
              onDeleteCourse={isRealAdmin ? handleDeleteCourse : undefined}
              onDeleteSemester={isRealAdmin ? handleDeleteSemester : undefined}
              onReorderSemesters={handleReorderSemesters}
              onToggleArchiveSemester={isRealAdmin ? handleToggleArchiveSemester : undefined}
              onReorderCourses={canEditTabs ? handleReorderCourses : undefined}
              onAddGlobalCourse={canEditTabs ? handleAddGlobalCourse : undefined}
              customResourceTabs={state.settings.customTabs?.courseResourceTabs}
              onUpdateCustomResourceTabs={canEditTabs ? (tabs) => handleUpdateCustomTabs('courseResourceTabs', tabs) : undefined}
              folders={state.settings.customTabs?.folders_courses}
              onUpdateFolders={(tabs) => handleUpdateCustomTabs('folders_courses', tabs)}
              onUpdateResource={handleUpdateResource}
              onAddResource={handleAddResource}
              onOpenNotice={(item) => setDetailTarget({ type: 'notice', item })}
              onOpenResource={(item) => setDetailTarget({ type: 'resource', item })}
              onPreviewFile={setPreviewFile}
              onOpenTip={(item) => setDetailTarget({ type: 'tip', item })}
              onOpenTeachers={() => navigate('teachers')}
              onOpenContribute={openContribute}
              onDownloadResource={handleDownloadResource}
              onToast={showToast}
            />
          )}

          {activeTab === 'notices' && (
            <NoticesView
              role={state.role}
              isRealAdmin={isRealAdmin}
              authUser={
                authUser
                  ? {
                      uid: authUser.uid,
                      email: authUser.email,
                      displayName: authUser.displayName,
                    }
                  : null
              }
              themeMode={themeMode}
              courses={state.courses}
              notices={state.notices}
              nowMs={nowMs}
              currentSemesterId={state.currentSemesterId}
              allowStudentDirectNotices={state.settings.allowStudentDirectNotices !== false}
              defaultNoticeView={state.settings.defaultNoticeView || 'list'}
              showCourseCodeOnNotices={Boolean(state.settings.showCourseCodeOnNotices)}
              driveConnected={driveConnected}
              maxDriveFileMb={state.settings.maxDriveFileMb ?? DEFAULT_MAX_DRIVE_FILE_MB}
              studentUploadEndpoint={state.settings.studentUploadEndpoint || ''}
              initialTab={noticesInitialTab}
              customCategoryTabs={state.settings.customTabs?.noticeCategories}
              customTopTabs={state.settings.customTabs?.noticeTop}
              onUpdateCustomCategoryTabs={canEditTabs ? (tabs) => handleUpdateCustomTabs('noticeCategories', tabs) : undefined}
              onUpdateCustomTopTabs={canEditTabs ? (tabs) => handleUpdateCustomTabs('noticeTop', tabs) : undefined}
              onAddGlobalCourse={canEditTabs ? handleAddGlobalCourse : undefined}
              onToggleNoticeComplete={handleToggleNoticeComplete}
              onSignIn={handleSignIn}
              onConnectDrive={handleConnectDrive}
              onUploadDriveFile={handleUploadDriveAttachment}
              onOpenNotice={(item) => setDetailTarget({ type: 'notice', item })}
              onCreateNotice={handleCreateNotice}
              onUpdateNotice={handleUpdateNotice}
              onTogglePinNotice={handleTogglePinNotice}
              onArchiveNotice={handleArchiveNotice}
              onRestoreNotice={handleRestoreNotice}
              onSoftDeleteNotice={handleSoftDeleteNotice}
              onRestoreTrashedNotice={handleRestoreTrashedNotice}
              onDeleteNoticePermanently={handleDeleteNoticePermanently}
              trashedResources={trashedResources}
              onRestoreTrashedResource={handleRestoreTrashedResource}
              onDeleteResourcePermanently={handleDeleteResource}
              onPreviewFile={setPreviewFile}
              onToast={showToast}
            />
          )}

          {activeTab === 'files' && (
            <FrequentFilesView
              role={state.role}
              isRealAdmin={isRealAdmin}
              authUser={
                authUser
                  ? {
                      uid: authUser.uid,
                      email: authUser.email,
                      displayName: authUser.displayName,
                    }
                  : null
              }
              themeMode={themeMode}
              courses={state.courses}
              resources={nonDeletedResources}
              currentSemesterId={state.currentSemesterId}
              driveConnected={driveConnected}
              maxDriveFileMb={state.settings.maxDriveFileMb ?? DEFAULT_MAX_DRIVE_FILE_MB}
              studentUploadEndpoint={state.settings.studentUploadEndpoint || ''}
              onSignIn={handleSignIn}
              onConnectDrive={handleConnectDrive}
              onUploadDriveFile={handleUploadDriveAttachment}
              onCreateResource={handleAddResource}
              onToggleFrequent={handleToggleFrequentResource}
              onOpenResource={(item) => setDetailTarget({ type: 'resource', item })}
              onSoftDeleteResource={handleSoftDeleteResource}
              onOpenContribute={openContribute}
              onPreviewFile={setPreviewFile}
              onDownloadResource={handleDownloadResource}
              folders={state.settings.customTabs?.folders_files}
              onUpdateFolders={(tabs) => handleUpdateCustomTabs('folders_files', tabs)}
              onUpdateResource={handleUpdateResource}
              onToast={showToast}
            />
          )}

          {activeTab === 'share' && (
            <QuickShareView
              role={state.role}
              isRealAdmin={isRealAdmin}
              authUser={
                authUser
                  ? {
                      uid: authUser.uid,
                      email: authUser.email,
                      displayName: authUser.displayName,
                    }
                  : null
              }
              themeMode={themeMode}
              courses={state.courses}
              resources={nonDeletedResources}
              currentSemesterId={state.currentSemesterId}
              driveConnected={driveConnected}
              maxDriveFileMb={state.settings.maxDriveFileMb ?? DEFAULT_MAX_DRIVE_FILE_MB}
              studentUploadEndpoint={state.settings.studentUploadEndpoint || ''}
              onSignIn={handleSignIn}
              onConnectDrive={handleConnectDrive}
              onUploadDriveFile={handleUploadDriveAttachment}
              onCreateResource={handleAddResource}
              onSubmitForApproval={(payload) =>
                handleSubmitContribution({
                  ...payload,
                  description: payload.summary,
                })
              }
              onOpenResource={(item) => setDetailTarget({ type: 'resource', item })}
              onSoftDeleteResource={handleSoftDeleteResource}
              onPreviewFile={setPreviewFile}
              onDownloadResource={handleDownloadResource}
              folders={state.settings.customTabs?.folders_share}
              onUpdateFolders={(tabs) => handleUpdateCustomTabs('folders_share', tabs)}
              onUpdateResource={handleUpdateResource}
              onToast={showToast}
            />
          )}

          {activeTab === 'notice' && (
            <NoticePageView
              notice={
                selectedNoticeId
                  ? state.notices.find((n) => n.id === selectedNoticeId && (!n.deleted || isRealAdmin)) || null
                  : null
              }
              role={state.role}
              authUser={
                authUser
                  ? {
                      uid: authUser.uid,
                      email: authUser.email,
                      displayName: authUser.displayName,
                    }
                  : null
              }
              courses={state.courses}
              showCourseCodeOnNotices={Boolean(state.settings.showCourseCodeOnNotices)}
              themeMode={themeMode}
              comments={state.comments}
              nowMs={nowMs}
              allowStudentComments={state.settings.allowStudentComments !== false}
              onBack={() => navigate('notices')}
              onAddComment={handleAddComment}
              onDeleteComment={handleDeleteComment}
              onUpdateNotice={handleUpdateNotice}
              onTogglePinNotice={handleTogglePinNotice}
              onArchiveNotice={handleArchiveNotice}
              onRestoreNotice={handleRestoreNotice}
              onRestoreTrashedNotice={handleRestoreTrashedNotice}
              onSoftDeleteNotice={handleSoftDeleteNotice}
              onDeleteNoticePermanently={handleDeleteNoticePermanently}
              onPreviewFile={setPreviewFile}
              onDownloadAttachment={handleDownloadNoticeAttachment}
              onToast={showToast}
            />
          )}

          {activeTab === 'tips' && (
            <TipsView
              role={state.role}
              themeMode={themeMode}
              courses={state.courses}
              tips={state.tips}
              currentSemesterId={state.currentSemesterId}
              allowStudentContributions={state.settings.allowStudentContributions !== false}
              onOpenTip={(item) => setDetailTarget({ type: 'tip', item })}
              onCreateTip={handleCreateTip}
              onOpenContribute={openContribute}
            />
          )}

          {activeTab === 'links' && (
            <LinksView
              role={state.role}
              themeMode={themeMode}
              links={state.links}
              allowStudentContributions={state.settings.allowStudentContributions !== false}
              onAddLink={handleAddLink}
              onDeleteLink={handleDeleteLink}
              onOpenContribute={openContribute}
            />
          )}

          {activeTab === 'page' && (() => {
            const activePage = (state.pages || []).find(
              (p) => p.slug === selectedPageSlug && (p.published || isRealAdmin)
            );
            if (!activePage) {
              return (
                <div className="hub-card rounded-[26px] p-10 text-center max-w-xl mx-auto">
                  <h1 className="text-[1.25rem] font-bold text-[var(--hub-text)]">Page not found</h1>
                  <p className="text-[0.875rem] text-[var(--hub-text-muted)] mt-1">
                    This page may have been removed or is currently a draft.
                  </p>
                  <RippleButton
                    onClick={() => navigate('home')}
                    className="mt-4 px-5 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8438rem] font-semibold"
                  >
                    Back to Home
                  </RippleButton>
                </div>
              );
            }
            return (
              <CustomPageView
                page={activePage}
                comments={state.comments.filter(
                  (c) => c.targetType === 'page' && c.targetId === activePage.id
                )}
                themeMode={themeMode}
                isAdmin={effectiveRole === 'admin'}
                allowStudentComments={state.settings.allowStudentComments !== false}
                driveConnected={driveConnected}
                maxDriveFileMb={state.settings.maxDriveFileMb ?? DEFAULT_MAX_DRIVE_FILE_MB}
                defaultAuthorName={authUser?.displayName || ''}
                onAddComment={handleAddComment}
                onDeleteComment={handleDeleteComment}
                onUpdatePage={handleUpsertPage}
                onDeletePage={handleDeletePage}
                onUploadDriveFile={handleUploadDriveAttachment}
                onDeleteAttachment={handleDeletePageAttachment}
                onConnectDrive={handleConnectDrive}
                onOpenAdminPages={() => navigate('settings')}
                onToast={showToast}
              />
            );
          })()}

          {activeTab === 'about' && <AboutView state={state} />}

          {activeTab === 'settings' && (
            <SettingsView
              state={state}
              themeMode={rawThemeMode}
              effectiveThemeMode={themeMode}
              authUser={
                authUser
                  ? {
                      uid: authUser.uid,
                      email: authUser.email,
                      displayName: authUser.displayName,
                    }
                  : null
              }
              isRealAdmin={isRealAdmin}
              driveConnected={driveConnected}
              hasLocalPrefOverrides={hasLocalPrefOverrides}
              cloudSeeded={cloudSeeded}
              cloudLoading={cloudLoading}
              storageAccountCount={storageAccounts.length}
              pushEnabled={pushEnabled}
              onSignIn={() => void handleSignIn()}
              onSignOut={() => void handleSignOut()}
              onConnectDrive={handleConnectDrive}
              onInitializeCloud={handleInitializeCloud}
              onUpdateSettings={handleUpdateSettings}
              onResetPersonalPrefs={handleResetPersonalPrefs}
              onUpsertPage={handleUpsertPage}
              onDeletePage={handleDeletePage}
              onOpenPage={(slug) => navigate('page', null, slug)}
              onImportState={(next) => {
                if (!requireAdmin() || !authUser) return;
                const checked = expireDueNotices(next.notices, Date.now());
                const cleaned = { ...next, notices: checked.notices, pages: next.pages || [] };
                setState(cleaned);
                void seedCloudFromState(cleaned, authUser.uid)
                  .then(() => {
                    cloudSeededRef.current = true;
                    setCloudSeeded(true);
                    showToast('Backup imported and saved to cloud database.');
                  })
                  .catch((err) => formatWriteErr('Backup import failed.', err));
              }}
              onResetAll={() => {
                if (!requireAdmin() || !authUser) return;
                const seed = createSeedState();
                setState(seed);
                handleSelectCourse(null);
                void seedCloudFromState(seed, authUser.uid)
                  .then(() => {
                    cloudSeededRef.current = true;
                    setCloudSeeded(true);
                    showToast('Sample data restored to cloud database.');
                  })
                  .catch((err) => formatWriteErr('Could not restore sample data.', err));
              }}
              onToast={showToast}
              trashCount={totalTrashCount}
              onOpenTrashbox={openTrashbox}
              onOpenStorage={() => navigate('storage')}
              onOpenActivity={() => navigate('activity')}
              onOpenNotifications={() => navigate('notifications')}
            />
          )}
          </div>
          </Suspense>
          {state.settings.footerText && (
            <footer className="mt-8 pt-4 border-t border-[var(--hub-border-subtle)] text-center text-[0.75rem] text-[var(--hub-text-subtle)]">
              {state.settings.footerText}
            </footer>
          )}
        </main>
        </div>
      </div>

      {/* --- MOBILE FLOATING 5-TAB DOCK (<= 820px) --- */}
      <nav
        ref={mobNavRef}
        aria-label="Mobile navigation"
        className="min-[821px]:hidden fixed bottom-2.5 inset-x-2.5 z-30 glass-dock rounded-[14px] h-[56px] grid grid-cols-5 px-1 items-center"
      >
        {/* Gliding active capsule */}
        <span
          aria-hidden="true"
          className="hub-glide glass-active-pill absolute top-1 bottom-1 left-0 rounded-[10px] pointer-events-none z-0"
          style={{
            transform: `translateX(${mobBar.left}px)`,
            width: `${mobBar.width}px`,
            opacity: mobBar.visible ? 1 : 0,
          }}
        />
        {PRIMARY_NAV.filter((item) => Boolean(item.showOnMobile)).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              ref={(el) => {
                mobBtnRefs.current[item.id] = el;
              }}
              onClick={(e) => {
                triggerRipple(e);
                navigate(item.id);
              }}
              aria-current={active ? 'page' : undefined}
              className={`m3-ripple-host relative z-10 h-full cursor-pointer flex flex-col items-center justify-center gap-0.5 text-[0.6875rem] rounded-[22px] transition-colors ${
                active ? 'font-bold text-[var(--hub-accent)]' : 'font-medium text-[var(--hub-text-muted)]'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.3 : 1.85} />
              <span className="truncate">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* --- MODALS & BOTTOM SHEETS --- */}
      <DetailModal
        target={detailTarget}
        onClose={() => setDetailTarget(null)}
        role={state.role}
        authUser={
          authUser
            ? {
                uid: authUser.uid,
                email: authUser.email,
                displayName: authUser.displayName,
              }
            : null
        }
        courses={state.courses}
        showCourseCodeOnNotices={Boolean(state.settings.showCourseCodeOnNotices)}
        themeMode={themeMode}
        comments={state.comments}
        nowMs={nowMs}
        allowStudentComments={state.settings.allowStudentComments !== false}
        onAddComment={handleAddComment}
        onDeleteComment={handleDeleteComment}
        onSubmitEditRequest={handleSubmitEditRequest}
        onUpdateNotice={handleUpdateNotice}
        onArchiveNotice={handleArchiveNotice}
        onRestoreNotice={handleRestoreNotice}
        onRestoreTrashedNotice={handleRestoreTrashedNotice}
        onTogglePinNotice={handleTogglePinNotice}
        onSoftDeleteNotice={handleSoftDeleteNotice}
        onDeleteNoticePermanently={handleDeleteNoticePermanently}
        onOpenNoticeAsPage={handleOpenNoticeAsPage}
        onPreviewFile={setPreviewFile}
        onRestoreTrashedResource={handleRestoreTrashedResource}
        onSoftDeleteResource={handleSoftDeleteResource}
        onDeleteResource={handleDeleteResource}
        onDeleteTip={handleDeleteTip}
        onToast={showToast}
      />

      <FilePreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
        onToast={showToast}
      />

      <ReviewQueueModal
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        role={state.role}
        reviews={state.reviews}
        onApprove={(id) => {
          if (!requireAdmin()) return;
          const next = applyApprovedReview(state, id);
          setState(next);
          const rv = state.reviews.find((r) => r.id === id);
          void (async () => {
            try {
              await updateReviewStatusDoc(id, 'approved');
              if (rv) {
                if (rv.kind === 'contribution') {
                  if (rv.entityType === 'notice' && next.notices[0]) await upsertNoticeDoc(next.notices[0]);
                  if (rv.entityType === 'link' && next.links[0]) await upsertLinkDoc(next.links[0]);
                  if (rv.entityType === 'resource' && next.resources[0]) await upsertResourceDoc(next.resources[0]);
                  if (rv.entityType === 'tip' && next.tips[0]) await upsertTipDoc(next.tips[0]);
                  if (rv.entityType === 'page') {
                    const createdPage = next.pages.find(
                      (p) => !state.pages.some((old) => old.id === p.id)
                    );
                    if (createdPage) await upsertPageDoc(createdPage);
                  }
                } else if (rv.targetId) {
                  const n = next.notices.find((x) => x.id === rv.targetId);
                  if (n) await upsertNoticeDoc(n);
                  const r = next.resources.find((x) => x.id === rv.targetId);
                  if (r) await upsertResourceDoc(r);
                  const t = next.tips.find((x) => x.id === rv.targetId);
                  if (t) await upsertTipDoc(t);
                  const p = next.pages.find((x) => x.id === rv.targetId);
                  if (p) await upsertPageDoc(p);
                }
              }
            } catch (err) {
              formatWriteErr('Could not approve item in cloud.', err);
            }
          })();
          showToast('Approved and published live.');
        }}
        onDecline={(id) => {
          if (!requireAdmin()) return;
          setState((prev) => declineReview(prev, id));
          void updateReviewStatusDoc(id, 'declined').catch((err) =>
            formatWriteErr('Could not decline item.', err)
          );
          showToast('Item declined.');
        }}
        onDelete={(id) => {
          if (!requireAdmin()) return;
          setState((prev) => ({
            ...prev,
            reviews: prev.reviews.filter((r) => r.id !== id),
            unreadNotificationIds: prev.unreadNotificationIds.filter((x) => x !== id),
          }));
          void deleteReviewDoc(id).catch((err) =>
            formatWriteErr('Could not remove review record.', err)
          );
          showToast('Removed from approval history.');
        }}
        onSwitchToAdmin={() => {
          if (isRealAdmin) {
            setPreviewAsStudent(false);
            showToast('Switched back to Admin view.');
          } else {
            void handleSignIn();
          }
        }}
      />

      <ContributeModal
        open={contributeOpen}
        onClose={() => setContributeOpen(false)}
        courses={state.courses}
        defaultType={contributeDefaultType}
        defaultCourseId={contributeCourseId}
        isAdmin={effectiveRole === 'admin'}
        authUser={
          authUser
            ? {
                uid: authUser.uid,
                email: authUser.email,
                displayName: authUser.displayName,
              }
            : null
        }
        allowStudentDirectNotices={state.settings.allowStudentDirectNotices !== false}
        driveConnected={driveConnected}
        maxDriveFileMb={state.settings.maxDriveFileMb ?? DEFAULT_MAX_DRIVE_FILE_MB}
        studentUploadEndpoint={state.settings.studentUploadEndpoint || ''}
        onSignIn={handleSignIn}
        onUploadDriveFile={handleUploadDriveFile}
        onSubmit={handleSubmitContribution}
      />

      <ConfirmDialog
        dialog={confirmDialog}
        busy={confirmBusy}
        onClose={() => {
          setConfirmDialog(null);
          if (dupResolveRef.current) {
            const fn = dupResolveRef.current;
            dupResolveRef.current = null;
            fn(false);
          }
        }}
      />

      {/* Frosted Glass Snackbar Toast */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="glass-popover fixed bottom-[92px] min-[821px]:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full text-[var(--hub-text)] text-[0.8438rem] font-semibold whitespace-nowrap max-w-[92vw] truncate hub-modal-anim"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
